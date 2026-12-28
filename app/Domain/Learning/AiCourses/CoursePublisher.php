<?php

namespace App\Domain\Learning\AiCourses;

use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseAuthoring;
use App\Services\Learning\CourseSlugAllocator;
use App\Services\Learning\CourseWorkbookMapper;
use App\Support\Admin\CourseMasterData;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Publishes an approved draft to the learner catalogue. Blocked unless PMWAYPOINT_AI_COURSES_PUBLISH
 * is on (Free-launch rule: only tested, approved, non-AI courses). A republish updates the same
 * learning_courses row so enrolled learners keep the course.
 */
final class CoursePublisher
{
    public const DISABLED = 'Publishing AI-generated courses is switched off for the Free launch. Only tested, approved, non-AI courses can be published until PMWAYPOINT_AI_COURSES_PUBLISH is turned on.';

    public function __construct(private readonly CourseAuthoring $authoring, private readonly CourseSlugAllocator $slugs) {}

    public const CATEGORY_ERROR = 'Choose a catalogue category before publishing. The course topic is not one of the active course categories.';

    /**
     * The catalogue category this draft would publish under: the one chosen at publish time (kept in the brief),
     * otherwise the topic when it is itself an active course category, otherwise null.
     */
    public static function category(AiCourseDraft $draft): ?string
    {
        $active = CourseMasterData::values()['course_category'];
        foreach ([$draft->brief['category'] ?? null, $draft->topic] as $candidate) {
            if (is_string($candidate) && in_array($candidate, $active, true)) {
                return $candidate;
            }
        }

        return null;
    }

    /** @param  string|null  $category  catalogue category chosen on Publish & Versions; the free-text topic stays the AI brief topic */
    public function publish(AiCourseDraft $draft, User $user, ?string $category = null): AiCourseRelease
    {
        if (! CourseAccess::publishEnabled()) {
            throw ValidationException::withMessages(['publish' => self::DISABLED]);
        }

        // This invocation owns its new immutable public file. Never replace/delete a previous release's cover.
        $newPath = CourseCoverAsset::RELEASE_DIRECTORY.Str::uuid().'.webp';
        $didWrite = false;
        try {
            return DB::transaction(function () use ($draft, $user, $category, $newPath, &$didWrite): AiCourseRelease {
                return $this->publishLocked($draft, $user, $category, $newPath, $didWrite);
            }, 3);
        } catch (\Throwable $error) {
            if ($didWrite) {
                // A lost database acknowledgement can leave the commit outcome uncertain.
                // Prefer an orphan over deleting a cover still attached to a real release.
                try {
                    if (! LearningCourse::withTrashed()->where('cover_path', $newPath)->exists()) {
                        Storage::disk('public')->delete($newPath);
                    }
                } catch (\Throwable $cleanupError) {
                    report($cleanupError);
                }
            }

            throw $error;
        }
    }

    private function publishLocked(AiCourseDraft $draft, User $user, ?string $category, string $newPath, bool &$didWrite): AiCourseRelease
    {
        $draft = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
        $lessons = $draft->lessons()->lockForUpdate()->get();
        if ($draft->stage !== 'approved' || $lessons->isEmpty() || $lessons->contains(fn (AiCourseLesson $lesson): bool => $lesson->reviewed_at === null)) {
            throw ValidationException::withMessages(['publish' => 'Only an approved course with every lesson reviewed can be published.']);
        }
        if (CourseStage::progress($draft, $lessons)['maxStep'] < 5) {
            throw ValidationException::withMessages(['publish' => 'This approval is no longer current. Reopen the draft, run the structure test and approve the current lessons before publishing.']);
        }
        if ($draft->releases()->count() >= AiCourseOptions::MAX_RELEASES) {
            throw ValidationException::withMessages(['publish' => 'Release storage for this course is full.']);
        }
        $choices = CourseMasterData::values();
        $access = AiCourseOptions::TIER_ACCESS[$draft->tier] ?? null;
        $category = $category !== null && trim($category) !== '' ? trim($category) : self::category($draft);
        if ($category === null || ! in_array($category, $choices['course_category'], true)) {
            throw ValidationException::withMessages(['publish' => self::CATEGORY_ERROR]);
        }
        if (! in_array($access, array_intersect($choices['course_access'], ['free', 'paid', 'pro']), true)) {
            throw ValidationException::withMessages(['publish' => "The {$draft->tier} access plan is not an active course membership option."]);
        }
        $course = $draft->learning_course_id ? LearningCourse::withTrashed()->whereKey($draft->learning_course_id)->lockForUpdate()->first() : null;
        if ($course?->trashed()) {
            throw ValidationException::withMessages(['publish' => 'The course published from this draft was deleted from the course library. Restore it or start a new draft.']);
        }
        $data = $this->courseData($draft, array_values($lessons->all()), $access, $category);
        $validator = Validator::make($data, SaveLearningCourseRequest::courseRules($course, $choices));
        SaveLearningCourseRequest::validateRelationships($validator, $data);
        if ($validator->fails()) {
            throw ValidationException::withMessages(['publish' => 'This course cannot be published yet: '.$validator->errors()->first()]);
        }
        $validated = $validator->validated();
        // Keep the authoring lesson UIDs as the course lesson UIDs, on the first publish and on every republish.
        [$data, $attachments] = $this->authoring->prepare($validated, [...(is_array($existing = $course?->getAttribute('lessons')) ? $existing : []), ...$validated['lessons']]);
        $coverBytes = null;
        $approvedCover = $draft->qa['approved_cover_version'] ?? null;
        if (CourseCoverWorkflow::required($draft) || $approvedCover !== null || $draft->cover_image_path !== null) {
            if (CourseCoverWorkflow::state($draft) !== 'ready' || ($coverBytes = CourseCoverAsset::bytes($draft)) === null) {
                throw ValidationException::withMessages(['publish' => CourseCoverAsset::NOT_READY]);
            }
            if (! is_string($approvedCover) || ! hash_equals($approvedCover, CourseCoverAsset::version($draft))
                || ! hash_equals((string) ($draft->qa['approved_cover_digest'] ?? ''), hash('sha256', $coverBytes))) {
                throw ValidationException::withMessages(['publish' => 'The course cover has changed since approval. Reopen the course and review its current cover.']);
            }
            $data['cover_path'] = $newPath;
        }
        if ($course === null) {
            // Long titles keep a readable link: cut at a word, leaving room for a "-2" style suffix.
            $base = Str::slug($draft->title);
            if (strlen($base) > 90) {
                $base = rtrim(substr($base, 0, (int) (strrpos(substr($base, 0, 91), '-') ?: 90)), '-');
            }
            $slug = $base !== '' && strlen($base) <= 100 ? $this->slugs->available([$base])[$base] : null;
            if ($slug === null) {
                throw ValidationException::withMessages(['publish' => 'A course with this link already exists. Change the course title before publishing.']);
            }
            $course = LearningCourse::query()->create([...$data, 'slug' => $slug, 'created_by' => $draft->created_by ?? $user->id]);
        } else {
            $course->update([...$data, 'archived_at' => null]);
        }
        // A republish replaces this draft's knowledge checks. Earlier rows are unpublished, not deleted, so learner answers keep their question.
        DB::table('learning_course_questions')->where('course_id', $course->id)->whereIn('lesson_uid', array_column($attachments, 'uid'))
            ->where('is_published', true)->update(['is_published' => false, 'updated_at' => now()]);
        $this->authoring->attach($course, $attachments);
        $revision = (int) $draft->releases()->max('revision') + 1;
        $draft->releases()->whereNull('archived_at')->update(['archived_at' => now(), 'archived_by' => $user->id, 'updated_at' => now()]);
        $release = AiCourseRelease::query()->create([
            'draft_id' => $draft->id, 'revision' => $revision, 'learning_course_id' => $course->id,
            'title' => $draft->title, 'tier' => $draft->tier, 'level' => $draft->level, 'lesson_count' => $lessons->count(),
            'snapshot' => [
                'topic' => $draft->topic, 'category' => $category, 'audience' => $draft->audience, 'blurb' => $draft->blurb, 'brief' => $draft->brief,
                'lessons' => $lessons->map(fn (AiCourseLesson $lesson): array => [
                    'uid' => $lesson->uid, 'title' => $lesson->title, 'module' => $lesson->module, 'outcome' => $lesson->outcome,
                    'minutes' => $lesson->minutes, 'content' => $lesson->content,
                ])->values()->all(),
                'fingerprint' => CourseStructureCheck::fingerprint($draft, $lessons),
                // The learner lesson shape of this version, used for per-version lesson analytics.
                'course_lessons' => $data['lessons'],
                'cover_path' => str_starts_with((string) $course->cover_path, CourseCoverAsset::RELEASE_DIRECTORY) ? $course->cover_path : null,
            ],
            'published_by' => $user->id,
        ]);
        // Remember the category so a republish uses it without asking again.
        $draft->forceFill(['brief' => [...($draft->brief ?? []), 'category' => $category], 'stage' => 'published', 'learning_course_id' => $course->id, 'published_release_id' => $release->id])->save();
        DB::table('activity_audit_events')->insert([
            'actor_id' => $user->id, 'member_id' => $user->id, 'event' => 'ai_course_published', 'subject_id' => $release->id, 'occurred_at' => now(),
        ]);

        // Do not place the private draft on the public disk until every release and authoring check passed.
        if ($coverBytes !== null) {
            $didWrite = true;
            if (! Storage::disk('public')->put($newPath, $coverBytes)) {
                throw ValidationException::withMessages(['publish' => 'Could not save the course cover. The course was not published.']);
            }
        }

        return $release;
    }

    /** Remove a release from the catalogue. Existing enrolments, progress and learner records are kept. */
    public function archive(AiCourseRelease $release, User $user): void
    {
        DB::transaction(function () use ($release, $user): void {
            LearningCourse::withTrashed()->whereKey($release->learning_course_id)->lockForUpdate()->first(['id']);
            $release = AiCourseRelease::query()->whereKey($release->id)->lockForUpdate()->firstOrFail();
            if ($release->archived_at !== null) {
                throw ValidationException::withMessages(['release' => 'This version is already archived.']);
            }
            $release->forceFill(['archived_at' => now(), 'archived_by' => $user->id])->save();
            // The course row is shared by every release of a draft: take it out of the catalogue only when no live release remains.
            $live = AiCourseRelease::query()->where('learning_course_id', $release->learning_course_id)->whereNull('archived_at')->exists();
            if ($release->learning_course_id && ! $live) {
                LearningCourse::query()->whereKey($release->learning_course_id)->update(['archived_at' => now(), 'is_published' => false, 'updated_at' => now()]);
            }
            DB::table('activity_audit_events')->insert([
                'actor_id' => $user->id, 'member_id' => $user->id, 'event' => 'ai_course_archived', 'subject_id' => $release->id, 'occurred_at' => now(),
            ]);
        }, 3);
    }

    /**
     * Map the draft to the learner course shape accepted by the course editor (SaveLearningCourseRequest::courseRules).
     *
     * @param  list<AiCourseLesson>  $lessons
     * @return array<string, mixed>
     */
    private function courseData(AiCourseDraft $draft, array $lessons, string $access, string $category): array
    {
        $brief = $draft->brief ?? [];
        $outline = [];
        foreach ($lessons as $lesson) {
            $module = self::fit($lesson->module, 200);
            $outline[$module] ??= ['title' => $module, 'topics' => []];
            $outline[$module]['topics'][] = self::fit($lesson->title, 200);
        }
        $objectives = array_map(fn (string $goal): string => self::fit($goal, 300), array_slice($brief['goals'] ?? [], 0, 30));
        if ($objectives === []) {
            $objectives = array_values(array_filter(array_map(fn (AiCourseLesson $lesson): string => self::fit($lesson->outcome, 300), array_slice($lessons, 0, 3))));
        }

        return [
            // The AI brief has no length limit; the Course library does, so long text is shortened here. The draft keeps the full text.
            'title' => self::fit($draft->title, 180),
            'summary' => self::fit($draft->blurb, 5000),
            'overview' => self::fit($draft->blurb."\n\nWho this course is for: ".$draft->audience, 10000),
            'category' => $category,
            'level' => AiCourseOptions::LEVEL_MAP[$draft->level] ?? $draft->level,
            'minutes' => max(1, array_sum(array_map(fn (AiCourseLesson $lesson): int => $lesson->minutes, $lessons))),
            'access_tier' => $access,
            'is_published' => true,
            'certificate_enabled' => false,
            'presentation' => [
                'type' => 'Professional development', 'tags' => [], 'faq' => [], 'practice_examples' => [],
                'provider_name' => 'PMwaypoint by ITQAN', 'provider_description' => 'Project management learning and exam preparation resources.',
                'audience' => self::fit($draft->audience, 10000), 'language' => $brief['language'] ?? 'English',
            ],
            'objectives' => $objectives,
            'outline' => array_values($outline),
            'lessons' => array_map(function (AiCourseLesson $lesson): array {
                $content = $lesson->content ?? [];
                $sections = array_map(fn (array $block): array => ['heading' => $block['title'], 'body' => $block['text']], $content['blocks'] ?? []);
                $quiz = $content['quiz'] ?? ['q' => '', 'options' => [], 'correct' => 0, 'why' => ''];
                $letters = ['A', 'B', 'C'];
                $lettered = [];
                foreach (array_values($quiz['options']) as $index => $option) {
                    $lettered[] = ($letters[$index] ?? '?').'. '.$option;
                }
                $options = implode("\n", $lettered);

                $quizCard = ['question' => trim($quiz['q']."\n\n".$options), 'answer' => trim(($letters[$quiz['correct']] ?? 'A').'. '.($quiz['options'][$quiz['correct']] ?? '')."\n\n".$quiz['why'])];
                $scenario = is_array($content['scenario'] ?? null) && trim((string) ($content['scenario']['question'] ?? '')) !== '' && trim((string) ($content['scenario']['answer'] ?? '')) !== ''
                    ? ['question' => (string) $content['scenario']['question'], 'answer' => (string) $content['scenario']['answer']] : null;
                $pairs = fn (string $key, string $a, string $b): array => array_values(array_map(fn (array $row): array => [$a => (string) ($row[$a] ?? ''), $b => (string) ($row[$b] ?? '')], array_filter(is_array($content[$key] ?? null) ? $content[$key] : [], 'is_array')));

                return [
                    'uid' => $lesson->uid,
                    'section_title' => self::fit($lesson->module, 200),
                    'topic_title' => self::fit($lesson->title, 200),
                    'title' => self::fit($lesson->title, 200),
                    'lesson_type' => 'reading',
                    'learning_outcome' => self::fit($lesson->outcome, 10000),
                    'read_minutes' => $lesson->minutes,
                    'reading_sections' => $sections,
                    'body' => CourseWorkbookMapper::readingBody($sections),
                    'takeaway' => implode("\n", $content['takeaways'] ?? []),
                    'application' => $content['prompt'] ?? '',
                    // The three-option lesson quiz stays with the lesson as a second recall card: the question bank needs four options.
                    'cue_cards' => [['question' => $content['cue']['front'] ?? '', 'answer' => $content['cue']['back'] ?? ''], $quizCard],
                    // Drafts saved before practice scenarios existed keep the quiz as their practice scenario.
                    'practice_scenario' => $scenario ?? $quizCard,
                    'glossary' => $pairs('glossary', 'term', 'meaning'),
                    'faq' => $pairs('faq', 'question', 'answer'),
                    // Written to learning_course_questions with this lesson's uid by CourseAuthoring.
                    'knowledge_checks' => array_map(fn (array $check): array => CourseKnowledgeChecks::bankShape($check), CourseKnowledgeChecks::stored($content)),
                ];
            }, $lessons),
        ];
    }

    /** Shorten text to a Course library field limit at a word boundary, marking the cut with an ellipsis. */
    private static function fit(string $text, int $limit): string
    {
        $text = trim($text);
        if (mb_strlen($text) <= $limit) {
            return $text;
        }
        $cut = mb_substr($text, 0, $limit - 1);
        $space = mb_strrpos($cut, ' ');

        return rtrim($space !== false && $space > $limit * 0.8 ? mb_substr($cut, 0, $space) : $cut).'…';
    }
}
