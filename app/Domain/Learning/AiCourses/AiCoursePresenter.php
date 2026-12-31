<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\AI\Services\GenerationUsage;
use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\Learning\Versions\CourseEdits;
use App\Domain\Learning\Versions\CourseUpdatePresenter;
use App\Domain\Learning\Versions\CourseVersions;
use App\Models\AiCourseDraft;
use App\Models\AiCourseJob;
use App\Models\AiCourseLesson;
use App\Models\AiCourseRelease;
use App\Models\AiCourseSettings;
use App\Models\LearningCourse;
use App\Support\Admin\StaffAccess;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Emits the exact TypeScript shapes in resources/js/types/ai-courses.ts (camelCase keys). */
final class AiCoursePresenter
{
    public function __construct(private readonly CourseAnalyticsQuery $analytics) {}

    /** @return array<string, int> */
    public function settings(): array
    {
        $settings = AiCourseSettings::current();

        return ['maxLessons' => $settings->max_lessons, 'maxTokens' => $settings->max_tokens, 'retries' => $settings->retries, 'maxReleases' => AiCourseOptions::MAX_RELEASES];
    }

    /** @return array<string, mixed> */
    public function summary(AiCourseDraft $draft): array
    {
        $lessons = $draft->lessons()->get(['id', 'reviewed_at']);
        $job = CourseGenerationService::latestJob($draft);
        $latestRelease = $draft->releases()->orderByDesc('revision')->value('id');
        $hasRelease = $latestRelease !== null;
        $course = $hasRelease && $draft->learning_course_id ? LearningCourse::withTrashed()->find($draft->learning_course_id) : null;

        return [
            'id' => $draft->id, 'title' => $draft->title, 'stage' => $draft->stage, 'stageLabel' => AiCourseOptions::stageLabel($draft->stage),
            'tier' => $draft->tier, 'lessonCount' => $lessons->count(), 'reviewedCount' => $lessons->whereNotNull('reviewed_at')->count(),
            'step' => $draft->step ?: 1, 'hasRelease' => $hasRelease, 'rollup' => $course ? $this->analytics->rollup($course) : null,
            // The Course library course made from this draft; deleting it is not possible while people are enrolled.
            'courseId' => $course && ! $course->trashed() ? $course->id : null,
            'historyHref' => $course && ! $course->trashed() ? route('admin.learning-courses.history', $course->id, false) : null,
            'enrolledCount' => $course && ! $course->trashed() ? DB::table('learning_demo_course_enrollments')->where('course_slug', $course->slug)->count() : 0,
            'latestJobIssue' => $job !== null && $job->status !== 'completed' && ! in_array($job->status, ['queued', 'running'], true),
            'updatedAt' => $draft->updated_at?->toIso8601String() ?? '',
            'canEdit' => CourseAccess::canEdit(request()->user(), $draft),
            'analyticsHref' => $hasRelease ? route('admin.ai-courses.analytics', ['course' => 'release:'.$latestRelease], false) : null,
        ];
    }

    /** @return array<string, mixed> */
    public function draft(AiCourseDraft $draft, Collection $lessons): array
    {
        $job = CourseGenerationService::latestJob($draft);
        $qa = is_array($draft->qa) ? $draft->qa : null;
        $current = CourseStructureCheck::current($draft, $lessons);
        $blockers = CourseReviewWorkflow::submitBlockers($draft, $lessons, $current);
        $brief = $draft->brief ?? [];

        return [
            ...$this->summary($draft),
            'topic' => $draft->topic, 'level' => $draft->level, 'audience' => $draft->audience, 'blurb' => $draft->blurb,
            'brief' => [
                'language' => $brief['language'] ?? 'English', 'mode' => $brief['mode'] ?? 'ai', 'goals' => $brief['goals'] ?? [],
                'minutes' => (int) ($brief['minutes'] ?? 7), 'count' => (int) ($brief['count'] ?? 0),
                'prerequisites' => $brief['prerequisites'] ?? '', 'context' => $brief['context'] ?? '', 'tone' => $brief['tone'] ?? AiCourseOptions::TONES[0],
                'references' => $brief['references'] ?? [], 'constraints' => $brief['constraints'] ?? '', 'visual' => $brief['visual'] ?? AiCourseOptions::VISUALS[0],
                'tags' => CourseDetails::tags($brief['tags'] ?? []),
            ],
            'sources' => CourseSources::present($draft, $lessons),
            'details' => $this->details($draft, $lessons),
            'lessons' => $lessons->map(fn (AiCourseLesson $lesson): array => $this->lesson($lesson))->values()->all(),
            'qa' => $qa ? ['passing' => (bool) ($qa['passing'] ?? false), 'current' => $current, 'issues' => $qa['issues'] ?? [], 'checkedAt' => (string) ($qa['checked_at'] ?? '')] : null,
            'cover' => $this->cover($draft, $lessons),
            'pictureSet' => ['waiting' => CourseImageStyle::waiting($draft)],
            'latestJob' => $job ? $this->job($job) : null,
            'aiUsage' => CourseAiUsage::forDraft($draft),
            'briefComplete' => CourseBriefService::complete($draft),
            'canSubmit' => in_array($draft->stage, ['draft', 'outline', 'lessons'], true) && $blockers === [],
            'canApprove' => CourseReviewWorkflow::canApprove($draft, $lessons, $current && ($qa['passing'] ?? false) === true),
            'submitBlockers' => $blockers,
            // Catalogue category used on publish; null when the free-text topic is not an active course category and none was chosen.
            'category' => CoursePublisher::category($draft),
            'update' => $this->update($draft, $job),
            'categoriesHref' => route('admin.master-data.index', ['category' => 'course_category'], false),
        ];
    }

    /** The live course behind this draft and what would change for its learners. Null before the first publish. */
    private function update(AiCourseDraft $draft, ?AiCourseJob $job): ?array
    {
        $course = $draft->learning_course_id ? LearningCourse::query()->find($draft->learning_course_id) : null;
        if ($course === null || ! $draft->releases()->exists()) return null;
        $candidate = app(CoursePublisher::class)->candidate($draft, $course);

        return [
            ...CourseUpdatePresenter::plan($course, CourseVersions::state($course), $candidate['state'], request()->user()),
            'live' => (bool) $course->is_published, 'learners' => CourseVersions::learners($course), 'libraryKept' => $candidate['kept'], 'libraryConflicts' => $candidate['conflicts'],
            'libraryPending' => CourseEdits::pending($course) !== null, 'working' => $job !== null && in_array($job->status, ['queued', 'running'], true),
            'historyHref' => route('admin.learning-courses.history', $course->id, false), 'libraryHref' => route('admin.learning-courses.edit', $course->id, false),
        ];
    }

    /** Course page text for the course library, with what is still blank. @return array<string, mixed> */
    private function details(AiCourseDraft $draft, Collection $lessons): array
    {
        $saved = CourseDetails::stored($draft);

        return [
            'overview' => $saved['overview'], 'note' => $saved['note'], 'faq' => $saved['faq'],
            'modules' => array_map(fn (string $module): array => ['module' => $module, 'summary' => $saved['modules'][$module] ?? ''], CourseDetails::modules($lessons)),
            'missing' => CourseDetails::missing($draft, $lessons),
        ];
    }

    /** @return array<string, mixed> */
    private function cover(AiCourseDraft $draft, Collection $lessons): array
    {
        $state = CourseCoverWorkflow::state($draft);
        $version = $state === 'ready' ? CourseCoverAsset::version($draft) : null;
        $user = request()->user();
        $enabled = (bool) AiCourseSettings::current()->cover_enabled;

        return [
            'status' => $state,
            'enabled' => $enabled,
            'required' => CourseCoverWorkflow::required($draft),
            'version' => $version,
            'prompt' => (string) ($draft->brief['cover_prompt'] ?? ''),
            'versions' => CourseCoverHistory::present($draft),
            'canDecide' => StaffAccess::allows($user, 'courses.create') && CourseAccess::canEdit($user, $draft),
            'approved' => $state === 'ready' && CourseCoverHistory::current($draft)?->approved_at !== null,
            'removeUrl' => route('admin.ai-courses.cover.remove', $draft->id, false),
            'canRemove' => CourseAccess::canEdit($user, $draft) && (CourseCoverWorkflow::required($draft) || $draft->cover_image_path !== null)
                && in_array($draft->stage, LessonPictures::OPEN_STAGES, true) && ! in_array($state, ['queued', 'running', 'unknown'], true),
            'previewUrl' => $version === null ? null : route('admin.ai-courses.cover.preview', ['draft' => $draft->id, 'v' => $version], false),
            'generateUrl' => route('admin.ai-courses.cover.generate', $draft->id, false),
            'canGenerate' => $enabled && StaffAccess::allows($user, 'courses.create') && CourseAccess::canEdit($user, $draft)
                && in_array($draft->stage, LessonPictures::OPEN_STAGES, true) && CourseStage::progress($draft, $lessons, 3)['maxStep'] >= 3,
            'setupHref' => $user && StaffAccess::allows($user, 'courses.manage') && StaffAccess::allows($user, 'ai_workspace.manage')
                && app(AiAdminAccess::class)->allows($user, 'ai.manage_features') ? route('admin.ai.course-assistant-settings.index', [], false).'#course-cover' : null,
            'usage' => \Illuminate\Support\Facades\DB::table('ai_requests')->where('subject_type', 'course_image')->where('subject_id', $draft->id)
                ->orderByDesc('id')->limit(20)->get(['id', 'status', 'input_tokens', 'output_tokens', 'cost_usd', 'created_at'])
                ->map(fn (object $row): array => ['id' => (int) $row->id, 'completed' => $row->status === 'completed',
                    'inputTokens' => (int) $row->input_tokens, 'outputTokens' => (int) $row->output_tokens, 'cost' => (float) $row->cost_usd,
                    'at' => \Illuminate\Support\Carbon::parse($row->created_at)->toIso8601String()])->all(),
            'spend' => GenerationUsage::forSubjects(['course_image'], [$draft->id])[$draft->id] ?? null,
            'error' => match ($state) {
                'stale' => 'The cover no longer matches this course or its saved file is missing. Generate a fresh cover.',
                'unknown' => 'The provider outcome is unconfirmed. Check the AI request before requesting another image.',
                'failed' => self::coverFailure((string) $draft->cover_error_code),
                default => null,
            },
        ];
    }

    /** Provider error bodies and saved credentials must never become screen props. */
    private static function coverFailure(string $code): string
    {
        if (str_contains($code, 'BUDGET') || str_contains($code, 'QUOTA') || str_contains($code, 'COST')) {
            return 'The image budget or provider quota was reached. Check the limits in Course AI Setup.';
        }
        if (str_contains($code, 'MODEL') || str_contains($code, 'CREDENTIAL') || str_contains($code, 'CONFIGURED') || str_contains($code, 'DISABLED')) {
            return 'Check the selected image model, connection and enable switch in Course AI Setup.';
        }

        return 'Cover generation did not finish. Check Course AI Setup before trying again.';
    }

    /** @return array<string, mixed> */
    public function lesson(AiCourseLesson $lesson): array
    {
        $content = $lesson->content;

        return [
            'id' => $lesson->id, 'position' => $lesson->position, 'title' => $lesson->title, 'module' => $lesson->module,
            'outcome' => $lesson->outcome, 'minutes' => $lesson->minutes, 'seed' => $lesson->seed === 'ai' ? 'ai' : 'manual',
            'content' => $content === null ? null : [
                'module' => (string) ($content['module'] ?? $lesson->module),
                'blocks' => array_values(array_map(fn (array $block): array => ['title' => (string) ($block['title'] ?? ''), 'text' => (string) ($block['text'] ?? '')], $content['blocks'] ?? [])),
                'takeaways' => array_values($content['takeaways'] ?? []),
                'prompt' => (string) ($content['prompt'] ?? ''),
                'cue' => ['front' => (string) ($content['cue']['front'] ?? ''), 'back' => (string) ($content['cue']['back'] ?? '')],
                'quiz' => ['q' => (string) ($content['quiz']['q'] ?? ''), 'options' => array_values(array_pad(array_slice($content['quiz']['options'] ?? [], 0, 3), 3, '')),
                    'correct' => (int) ($content['quiz']['correct'] ?? 0), 'why' => (string) ($content['quiz']['why'] ?? '')],
                ...self::richContent($content),
                'readingHeading' => (string) ($content['reading_heading'] ?? ''), 'example' => (string) ($content['example'] ?? ''),
                'whenToApply' => (string) ($content['when_to_apply'] ?? ''),
            ],
            'pictures' => LessonPictures::forLesson($lesson), 'visuals' => LessonVisuals::forLesson($lesson), 'visualsBlocker' => LessonVisuals::blocker($lesson),
            'starter' => $lesson->starter !== null, 'reviewed' => $lesson->reviewed_at !== null,
        ];
    }

    /**
     * Knowledge checks, glossary, scenario and FAQ in camelCase. Drafts saved before these existed get []/null.
     *
     * @param  array<string, mixed>  $content
     * @return array<string, mixed>
     */
    public static function richContent(array $content): array
    {
        $pairs = fn (mixed $rows, string $a, string $b): array => array_values(array_map(fn (mixed $row): array => [$a => (string) ($row[$a] ?? ''), $b => (string) ($row[$b] ?? '')], array_filter(is_array($rows) ? $rows : [], 'is_array')));
        $scenario = $content['scenario'] ?? null;

        return [
            'knowledgeChecks' => array_map(fn (array $check): array => [
                'kind' => $check['kind'], 'difficulty' => $check['difficulty'], 'questionType' => $check['question_type'], 'prompt' => $check['prompt'],
                'scenarioText' => $check['scenario_text'], 'options' => $check['options'], 'correctOption' => $check['correct_option'], 'explanation' => $check['explanation'],
                ...(isset($check['option_explanations']) ? ['optionExplanations' => $check['option_explanations']] : []),
                ...(isset($check['revisit_section_order']) ? ['revisitSectionOrder' => $check['revisit_section_order']] : []),
            ], CourseKnowledgeChecks::stored($content)),
            'glossary' => $pairs($content['glossary'] ?? [], 'term', 'meaning'),
            'scenario' => is_array($scenario) ? ['question' => (string) ($scenario['question'] ?? ''), 'answer' => (string) ($scenario['answer'] ?? '')] : null,
            'faq' => $pairs($content['faq'] ?? [], 'question', 'answer'),
        ];
    }

    /** @return array<string, mixed> */
    public function job(AiCourseJob $job): array
    {
        $lessonTitle = $job->lesson_id ? AiCourseLesson::query()->whereKey($job->lesson_id)->value('title') : null;

        return [
            'id' => $job->id, 'label' => 'AC-'.$job->id, 'step' => $job->step, 'lessonId' => $job->lesson_id,
            // The lesson being generated now; a queued single-lesson job already names its lesson.
            'currentLessonId' => in_array($job->status, ['queued', 'running'], true) ? ($job->current_lesson_id ?? $job->lesson_id) : null,
            'name' => $lessonTitle ?? match ($job->step) { 'outline' => 'Outline', 'details' => 'Course page details', default => 'Lesson drafts' },
            'status' => $job->status, 'statusLabel' => AiCourseJob::STATUSES[$job->status] ?? $job->status,
            'attempts' => $job->attempts, 'estimateTokens' => $job->estimate_tokens, 'actualTokens' => $job->actual_tokens,
            'usage' => GenerationUsage::forSubjects(['ai_course_job'], [$job->id])[$job->id] ?? null,
            'canRetry' => CourseGenerationService::canRetry($job), 'createdAt' => $job->created_at?->toIso8601String() ?? '',
            'reason' => self::jobReason($job),
            'progress' => self::progress($job),
            'setupHref' => $job->status === 'provider_paused' ? CourseAiSettings::SETUP_HREF : null,
        ];
    }

    /**
     * Real progress of a queued or running job: finished steps out of all steps. `elapsed` is how long the current
     * step has been running, so the screen can move the bar gently between two finished steps.
     *
     * @return array{done: int, total: int, elapsed: int, current: string|null}|null
     */
    public static function progress(AiCourseJob $job): ?array
    {
        if (! in_array($job->status, ['queued', 'running'], true)) {
            return null;
        }
        $done = 0;
        $total = 1;
        $current = null;
        if ($job->step === 'lessons') {
            $current = ($id = $job->current_lesson_id ?? $job->lesson_id) ? AiCourseLesson::query()->whereKey($id)->value('title') : null;
            if ($job->lesson_id === null) {
                $lessons = AiCourseLesson::query()->where('draft_id', $job->draft_id)->where('seed', 'ai')->get(['id', 'content']);
                $done = $lessons->whereNotNull('content')->count();
                $total = max(1, $lessons->count());
            }
        }

        return ['done' => min($done, $total), 'total' => $total, 'elapsed' => $job->status === 'running' ? (int) max(0, $job->updated_at?->diffInSeconds(now()) ?? 0) : 0, 'current' => $current];
    }

    /** Why a finished job did not complete, in admin wording; null while it is queued, running or completed. */
    public static function jobReason(AiCourseJob $job): ?string
    {
        if (in_array($job->status, ['queued', 'running', 'completed'], true)) {
            return null;
        }

        return match ($job->error_code) {
            'PROVIDER_RATE_LIMITED', 'MODERATION_RATE_LIMITED' => 'Generation is paused by an AI request or token limit. Wait for the cooldown before generating again. Saved lessons are kept.',
            'PROVIDER_QUOTA_EXHAUSTED' => 'The provider credits or spending quota are exhausted. Check the provider limits before generating again. Saved lessons are kept.',
            default => CourseAiSettings::message((string) ($job->error_code ?: ($job->status === 'timed_out' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_UNAVAILABLE'))),
        };
    }

    /** @return array<string, mixed> */
    public function release(AiCourseRelease $release): array
    {
        $course = $release->learning_course_id ? LearningCourse::query()->find($release->learning_course_id, ['id', 'slug', 'is_published']) : null;

        return [
            'id' => $release->id, 'draftId' => $release->draft_id, 'revision' => $release->revision, 'title' => $release->title,
            'tier' => $release->tier, 'level' => $release->level, 'lessonCount' => $release->lesson_count,
            'archived' => $release->archived_at !== null, 'publishedAt' => $release->created_at?->toIso8601String() ?? '',
            'publishedBy' => $release->published_by ? DB::table('users')->where('id', $release->published_by)->value('name') : null,
            'learnerHref' => $release->archived_at === null && $course?->is_published ? route('learning.courses.show', $course->slug, false) : null,
            'analyticsHref' => route('admin.ai-courses.analytics', ['course' => 'release:'.$release->id], false),
        ];
    }

    /**
     * AI connection for both course features: the configuration and connection test on Courses → AI settings.
     *
     * @return array{status: string, setupHref: string, message: string|null}
     */
    public function connection(): array
    {
        $connection = app(CourseAiSettings::class)->connection();

        return ['status' => $connection['status'], 'setupHref' => CourseAiSettings::SETUP_HREF, 'message' => $connection['message']];
    }
}
