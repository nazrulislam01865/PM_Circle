<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Learning\AiCourses\Jobs\DraftCourseLessons;
use App\Domain\Learning\AiCourses\Jobs\GenerateCourseOutline;
use App\Models\AiCourseDraft;
use App\Models\AiCourseJob;
use App\Models\AiCourseLesson;
use App\Models\AiCourseSettings;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Generation jobs (prototype run()). Checks run in the prototype order: brief complete → step
 * preconditions → retry rule → create/reuse job (attempts++) → provider paused → blocked by
 * limits → dispatch. Saved lesson content is never overwritten.
 */
final class CourseGenerationService
{
    /** Codes that mean the provider is not connected or switched off at run time. */
    private const PAUSED_CODES = ['FEATURE_DISABLED', 'MODEL_NOT_ALLOWLISTED', 'MODEL_PRICE_NOT_CONFIGURED', 'PROVIDER_NOT_CONFIGURED', 'PROMPT_NOT_PUBLISHED', 'INVALID_FEATURE_CONFIGURATION', 'AI_DISABLED', 'MODEL_NOT_CONFIGURED'];

    /** The provider answered, but not in the course format: the same lesson is asked for once more. */
    private const FORMAT_CODES = ['INVALID_AI_RESPONSE'];

    private const FORMAT_RETRIES = 1;

    /** Minutes without progress after which a queued or running job is treated as stalled. */
    public const STALE_MINUTES = 5;

    /** Tokens for the course page text: description, tags, Q&A, module summaries and note. */
    public const DETAILS_ESTIMATE = 1200;

    public function __construct(private readonly CourseAi $ai, private readonly CourseBriefService $briefs, private readonly CourseSources $sources) {}

    public static function outlineEstimate(int $count): int
    {
        return self::DETAILS_ESTIMATE + 300 + 55 * $count;
    }

    public static function draftEstimate(int $pending): int
    {
        return 900 * $pending;
    }

    /** @return Collection<int, AiCourseLesson> lessons the generator may draft (seeded, no content yet) */
    public static function pending(AiCourseDraft $draft, ?int $lessonId = null): Collection
    {
        return $draft->lessons()->where('seed', 'ai')->whereNull('content')->when($lessonId !== null, fn ($query) => $query->whereKey($lessonId))->get();
    }

    public static function latestJob(AiCourseDraft $draft): ?AiCourseJob
    {
        return $draft->jobs()->orderByDesc('id')->first();
    }

    public static function canRetry(?AiCourseJob $job): bool
    {
        return $job !== null && $job->status === 'timed_out' && $job->attempts <= AiCourseSettings::current()->retries;
    }

    public function queue(AiCourseDraft $draft, string $step, User $user, bool $retry = false, ?int $lessonId = null): AiCourseJob
    {
        $job = DB::transaction(function () use ($draft, $step, $user, $retry, $lessonId): AiCourseJob {
            $draft = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            $settings = AiCourseSettings::current();
            if (! CourseBriefService::complete($draft)) {
                throw ValidationException::withMessages(['draft' => 'Save a complete course brief first.']);
            }
            $prior = self::latestJob($draft);
            if ($prior && in_array($prior->status, ['queued', 'running'], true)) {
                throw ValidationException::withMessages(['draft' => 'A generation job is already running for this draft.']);
            }
            if ($step === 'outline' && $draft->lessons()->exists()) {
                throw ValidationException::withMessages(['draft' => 'This draft already has lessons. Edit the lesson plan instead.']);
            }
            if ($retry && (! $prior || $prior->step !== $step || $prior->status !== 'timed_out' || $prior->attempts > $settings->retries)) {
                throw ValidationException::withMessages(['draft' => 'Only the latest timed-out job can be retried, within the retry limit.']);
            }
            if ($step === 'details') {
                if (! in_array($draft->stage, ['draft', 'outline', 'lessons'], true)) {
                    throw ValidationException::withMessages(['draft' => 'Reopen this course before generating its course page details.']);
                }
                if (! $draft->lessons()->exists() || CourseDetails::missing($draft, $draft->lessons()->get()) === []) {
                    throw ValidationException::withMessages(['draft' => 'There are no missing course page details to generate.']);
                }
            }
            $target = $retry ? $prior->lesson_id : $lessonId;
            $pending = $step === 'lessons' ? self::pending($draft, $target) : collect();
            if ($step === 'lessons' && $pending->isEmpty()) {
                throw ValidationException::withMessages(['draft' => 'There are no missing lesson drafts to generate.']);
            }
            CourseStage::requireStep($draft, $step === 'outline' ? 2 : 3);
            $lessonStep = $step === 'lessons';
            $count = $step === 'outline' ? max(1, (int) ($draft->brief['count'] ?? 1)) : $draft->lessons()->count();
            $units = $lessonStep ? self::draftEstimate($pending->count()) : self::outlineEstimate($count);
            $job = $retry ? $prior : new AiCourseJob(['draft_id' => $draft->id, 'step' => $step, 'lesson_id' => $target, 'created_by' => $user->id, 'attempts' => 0]);
            $job->fill(['attempts' => $job->attempts + 1, 'estimate_tokens' => $units, 'status' => 'queued', 'error_code' => null, 'started_at' => null, 'finished_at' => null]);
            $code = $lessonStep ? AiFeatureCatalog::COURSE_LESSON : AiFeatureCatalog::COURSE_OUTLINE;
            if ($paused = CourseAi::paused($code)) {
                $job->fill(['status' => 'provider_paused', 'error_code' => $paused, 'finished_at' => now()]);
            } elseif ($count > $settings->max_lessons || $units > $settings->max_tokens) {
                $job->fill(['status' => 'blocked_by_limits', 'error_code' => 'LIMIT_EXCEEDED', 'finished_at' => now()]);
            }
            $job->save();
            $draft->forceFill(['step' => $step === 'outline' ? 2 : 3])->save();

            return $job;
        }, 3);
        if ($job->status === 'queued') {
            $job->step === 'outline' ? GenerateCourseOutline::dispatch($job->id)->afterCommit() : DraftCourseLessons::dispatch($job->id)->afterCommit();
        }

        return $job->refresh();
    }

    /** Claim a queued job for this worker. Returns null when another worker owns it or it is no longer queued. */
    private function claim(int $jobId): ?AiCourseJob
    {
        return DB::transaction(function () use ($jobId): ?AiCourseJob {
            $job = AiCourseJob::query()->whereKey($jobId)->lockForUpdate()->first();
            if (! $job || $job->status !== 'queued' || ! $job->draft || $job->draft->trashed()) {
                return null;
            }
            $job->forceFill(['status' => 'running', 'started_at' => now()])->save();

            return $job;
        }, 3);
    }

    public function runOutline(int $jobId, bool $sourced = false): void
    {
        $job = $sourced ? $this->resume($jobId, 'outline') : $this->claim($jobId);
        if (! $job) {
            return;
        }
        $draft = $job->draft;
        if ($draft->lessons()->exists()) {
            $this->finish($job, 'failed', 'OUTLINE_EXISTS');

            return;
        }
        // The search gets a queue run of its own, so one run never makes two long provider calls.
        if (! $sourced && CourseSources::needed($draft)) {
            $this->sources->find($draft, $job->id);
            GenerateCourseOutline::dispatch($job->id, true);

            return;
        }
        $brief = $draft->brief ?? [];
        $count = max(1, (int) ($brief['count'] ?? 1));
        try {
            $answer = $this->ai->call(AiFeatureCatalog::COURSE_OUTLINE, ['course' => $this->courseContext($draft), 'requested_lessons' => $count, 'target_minutes' => (int) ($brief['minutes'] ?? 7)], $job->id);
        } catch (AiFailure $failure) {
            $this->fail($job, $failure);

            return;
        }
        DB::transaction(function () use ($job, $draft, $answer, $count, $brief): void {
            $draft = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            // Never replace an outline an administrator created while the job was running.
            if ($draft->lessons()->exists()) {
                $this->finish($job, 'failed', 'OUTLINE_EXISTS', $answer);

                return;
            }
            $language = (string) ($brief['language'] ?? 'English');
            foreach (array_slice($answer['result']['lessons'], 0, $count) as $index => $row) {
                $this->briefs->addLesson($draft, [
                    'title' => trim($row['title']), 'module' => trim($row['module']) ?: AiCourseOptions::defaultModule($language),
                    'outcome' => trim($row['outcome']), 'minutes' => min(120, max(1, (int) $row['minutes'])), 'seed' => 'ai',
                ], $index + 1);
            }
            if (isset($answer['result']['overview'])) {
                CourseDetails::fill($draft, $answer['result']);
            }
            CourseStage::move($draft, 'outline');
            $this->finish($job, 'completed', null, $answer);
        }, 3);
    }

    /**
     * Drafts ONE pending lesson per queue run, then queues the next run for the same job. Each run
     * makes at most one provider call, so a long course never exceeds the queue job timeout, and the
     * job record keeps the combined attempt, token and status totals for the banner.
     *
     * One lesson that cannot be drafted no longer stops the whole course: an answer that was received
     * but not in the course format is asked for once more, and after that (or after an ambiguous
     * timeout, which is never replayed) the lesson is skipped and the remaining lessons continue. The
     * job then finishes with that failure, and the skipped lessons keep their "Draft this lesson" action.
     *
     * @param  list<int>  $skipped
     * @param  array{status: string, code: string}|null  $outcome
     */
    public function runLessons(int $jobId, bool $continuation = false, int $retry = 0, array $skipped = [], ?array $outcome = null): void
    {
        $job = $continuation ? $this->resume($jobId) : $this->claim($jobId);
        if (! $job) {
            return;
        }
        $draft = $job->draft;
        if ($job->step === 'details') {
            $failure = $this->runDetails($job, $draft);
            $failure === null ? $this->finish($job, 'completed') : $this->finish($job, self::failureStatus($failure), mb_substr($failure->safeCode, 0, 64));

            return;
        }
        // A lesson plan written by the author has no outline job, and an earlier search may have failed.
        if (! $continuation && CourseSources::needed($draft)) {
            $this->sources->find($draft, $job->id);
            DraftCourseLessons::dispatch($job->id, true);

            return;
        }
        $lesson = self::pending($draft, $job->lesson_id)->reject(fn (AiCourseLesson $lesson): bool => in_array($lesson->id, $skipped, true))->first();
        if (! $lesson) {
            // Every lesson is written: complete the course page. The lessons are saved either way, and the
            // Course page details card offers the missing fields again if this one call did not work.
            if ($continuation && $outcome === null && self::needsDetails($draft)) {
                AiCourseJob::query()->whereKey($job->id)->update(['current_lesson_id' => null, 'updated_at' => now()]);
                $this->runDetails($job, $draft);
            }
            $outcome === null ? $this->finish($job, 'completed') : $this->finish($job, $outcome['status'], $outcome['code']);

            return;
        }
        // Heartbeat: shows which lesson is generating and keeps the job from being treated as stalled.
        AiCourseJob::query()->whereKey($job->id)->update(['current_lesson_id' => $lesson->id, 'updated_at' => now()]);
        try {
            $answer = $this->ai->call(AiFeatureCatalog::COURSE_LESSON, [
                'course' => $this->courseContext($draft),
                'lesson' => ['title' => $lesson->title, 'module' => $lesson->module, 'outcome' => $lesson->outcome, 'minutes' => $lesson->minutes],
                'knowledge_check_rules' => CourseKnowledgeChecks::modelRules(),
            ], $job->id);
        } catch (AiFailure $failure) {
            $this->recordFailure($job, $failure);
            $status = self::failureStatus($failure);
            $code = mb_substr($failure->safeCode, 0, 64);
            if (in_array($code, self::FORMAT_CODES, true) && $retry < self::FORMAT_RETRIES) {
                DraftCourseLessons::dispatch($job->id, true, $retry + 1, $skipped, $outcome);

                return;
            }
            // A provider that is paused or out of budget fails every lesson, so stop. So does a single-lesson job.
            if ($job->lesson_id !== null || $status === 'provider_paused' || ! self::lessonOnly($failure)) {
                $this->finish($job, $status, $code);

                return;
            }
            $skipped[] = $lesson->id;
            // A timeout wins over a format failure, so the banner offers "Retry same job".
            $worst = $outcome !== null && $outcome['status'] === 'timed_out' ? $outcome : ['status' => $status, 'code' => $code];
            DraftCourseLessons::dispatch($job->id, true, 0, $skipped, $worst);

            return;
        }
        $this->record($job, $answer);
        $brief = $draft->brief ?? [];
        $drafted = DB::transaction(function () use ($draft, $lesson, $answer, $brief): bool {
            $locked = AiCourseLesson::query()->whereKey($lesson->id)->lockForUpdate()->first();
            // Saved edits are never overwritten: a lesson that gained content meanwhile is skipped.
            if (! $locked || $locked->content !== null) {
                return false;
            }
            $result = $answer['result'];
            $sources = array_column(CourseDetails::citations($brief['references'] ?? []), 'source_locator');
            // Statistics are kept only when the number is in what the author wrote.
            $facts = implode("\n", \Illuminate\Support\Arr::flatten([$draft->topic, $draft->blurb, $brief['context'] ?? '', $brief['constraints'] ?? '', $brief['goals'] ?? [], $brief['references'] ?? []]));
            $locked->forceFill([
                'content' => [
                    'module' => $locked->module,
                    'blocks' => CourseRichFigures::limitPictures(array_map(fn (array $block): array => ['title' => CourseRichText::plain($block['title'], 100),
                        'text' => CourseRichText::format($block['text'], 5000, $sources, $facts)], $result['blocks'])),
                    'takeaways' => array_values(array_map(fn (string $item): string => CourseRichText::plain($item, 800), $result['takeaways'])),
                    'prompt' => CourseRichText::simple($result['prompt'], 1600),
                    'cue' => ['front' => mb_substr(trim($result['cue']['front']), 0, 240), 'back' => mb_substr(trim($result['cue']['back']), 0, 400)],
                    'quiz' => ['q' => mb_substr(trim($result['quiz']['q']), 0, 350), 'options' => array_map(fn (string $option): string => mb_substr(trim($option), 0, 300), $result['quiz']['options']),
                        'correct' => (int) $result['quiz']['correct'], 'why' => mb_substr(trim($result['quiz']['why']), 0, 900)],
                    ...self::richContent($result),
                    // Schema version 3: the remaining course library lesson fields.
                    ...(isset($result['example']) ? [
                        'reading_heading' => CourseRichText::plain((string) $result['reading_heading'], 200),
                        'example' => CourseRichText::simple((string) $result['example'], 2600),
                        'when_to_apply' => CourseRichText::simple((string) $result['when_to_apply'], 1600),
                        'references' => array_values(array_unique(array_filter($result['reference_numbers'], fn (int $number): bool => $number >= 1 && $number <= count($brief['references'] ?? [])))),
                    ] : []),
                ],
                'starter' => null, 'reviewed_at' => null, 'reviewed_by' => null,
            ])->save();

            return true;
        }, 3);
        if ($drafted) {
            CourseStage::move($draft->refresh(), 'lessons');
            LessonPictures::automatic($draft, $lesson);
        }
        $remaining = self::pending($draft)->reject(fn (AiCourseLesson $lesson): bool => in_array($lesson->id, $skipped, true));
        if (($job->lesson_id === null && $remaining->isNotEmpty()) || ($outcome === null && self::needsDetails($draft))) {
            DraftCourseLessons::dispatch($job->id, true, 0, $skipped, $outcome);

            return;
        }
        $outcome === null ? $this->finish($job, 'completed') : $this->finish($job, $outcome['status'], $outcome['code']);
    }

    /** The finished lessons still lack course page text that the active prompt can write. */
    private static function needsDetails(AiCourseDraft $draft): bool
    {
        $lessons = $draft->lessons()->get();

        return $lessons->isNotEmpty() && $lessons->every(fn (AiCourseLesson $lesson): bool => $lesson->content !== null)
            && CourseDetails::missing($draft->refresh(), $lessons) !== [] && self::detailsPrompt();
    }

    private static function detailsPrompt(): bool
    {
        return DB::table('ai_features as f')->join('ai_prompt_versions as p', fn ($join) => $join->on('p.feature_code', '=', 'f.code')->on('p.version', '=', 'f.prompt_version'))
            ->where('f.code', AiFeatureCatalog::COURSE_OUTLINE)->whereNotNull('p.published_at')->get(['p.schema_version'])
            ->contains(fn (object $row): bool => (int) $row->schema_version >= 2);
    }

    /** One call that writes the blank course page fields from the saved lesson plan. Returns the failure, if any. */
    private function runDetails(AiCourseJob $job, AiCourseDraft $draft): ?AiFailure
    {
        if (! self::detailsPrompt()) {
            return new AiFailure('PROMPT_NOT_PUBLISHED', 503);
        }
        $lessons = $draft->lessons()->get();
        try {
            $answer = $this->ai->call(AiFeatureCatalog::COURSE_OUTLINE, [
                'course' => $this->courseContext($draft), 'requested_lessons' => min(20, $lessons->count()), 'target_minutes' => (int) ($draft->brief['minutes'] ?? 7),
                'approved_lessons' => $lessons->map(fn (AiCourseLesson $lesson): array => ['title' => $lesson->title, 'module' => $lesson->module,
                    'outcome' => $lesson->outcome, 'minutes' => $lesson->minutes, 'key_points' => array_slice($lesson->content['takeaways'] ?? [], 0, 4)])->all(),
            ], $job->id);
        } catch (AiFailure $failure) {
            $this->recordFailure($job, $failure);

            return $failure;
        }
        $this->record($job, $answer);
        DB::transaction(function () use ($draft, $answer): void {
            $locked = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->first();
            // A course sent to review meanwhile keeps exactly what its reviewer sees.
            if ($locked && in_array($locked->stage, ['draft', 'outline', 'lessons'], true)) {
                CourseDetails::fill($locked, $answer['result']);
            }
        }, 3);

        return null;
    }

    /** Failures that belong to one lesson's answer, so the other lessons can still be drafted. */
    private static function lessonOnly(AiFailure $failure): bool
    {
        return in_array($failure->safeCode, self::FORMAT_CODES, true) || self::failureStatus($failure) === 'timed_out';
    }

    /**
     * Jobs left queued or running with no progress for STALE_MINUTES (the queue worker stopped or
     * crashed) become timed out, so the banner stops showing Running and offers "Retry same job".
     * A late worker run finds the job no longer queued/running and does nothing.
     */
    public static function expireStale(AiCourseDraft $draft): void
    {
        AiCourseJob::query()->where('draft_id', $draft->id)->whereIn('status', ['queued', 'running'])
            ->where('updated_at', '<', now()->subMinutes(self::STALE_MINUTES))
            ->update(['status' => 'timed_out', 'error_code' => 'JOB_STALLED', 'current_lesson_id' => null, 'finished_at' => now(), 'updated_at' => now()]);
    }

    /**
     * Knowledge checks (already validated against the course question bank rules), glossary, scenario and FAQ
     * in the stored lesson shape. A schema version 1 answer has none of these.
     *
     * @param  array<string, mixed>  $result
     * @return array{knowledge_checks: list<array<string, mixed>>, glossary: list<array<string, string>>, scenario: array{question: string, answer: string}|null, faq: list<array<string, string>>}
     */
    public static function richContent(array $result): array
    {
        $pairs = fn (mixed $rows, string $a, string $b, int $max, int $maxA, int $maxB): array => array_values(array_filter(array_map(
            fn (mixed $row): array => [$a => mb_substr(trim((string) ($row[$a] ?? '')), 0, $maxA), $b => mb_substr(trim((string) ($row[$b] ?? '')), 0, $maxB)],
            array_slice(is_array($rows) ? array_values(array_filter($rows, 'is_array')) : [], 0, $max),
        ), fn (array $row): bool => $row[$a] !== '' && $row[$b] !== ''));
        $scenario = is_array($result['scenario'] ?? null) ? ['question' => mb_substr(trim((string) ($result['scenario']['question'] ?? '')), 0, 6000), 'answer' => mb_substr(trim((string) ($result['scenario']['answer'] ?? '')), 0, 6000)] : null;

        return [
            'knowledge_checks' => array_map(fn (array $check): array => CourseKnowledgeChecks::normalize($check), array_values(array_filter($result['knowledge_checks'] ?? [], 'is_array'))),
            'glossary' => $pairs($result['glossary'] ?? [], 'term', 'meaning', 8, 200, 2000),
            'scenario' => $scenario !== null && $scenario['question'] !== '' && $scenario['answer'] !== '' ? $scenario : null,
            'faq' => $pairs($result['faq'] ?? [], 'question', 'answer', 5, 2000, 2000),
        ];
    }

    /** Continue a running lesson job. Returns null when the job was stopped, finished or its draft discarded. */
    private function resume(int $jobId, string $step = 'lessons'): ?AiCourseJob
    {
        $job = AiCourseJob::query()->whereKey($jobId)->first();
        if (! $job || $job->status !== 'running' || $job->step !== $step || ! $job->draft || $job->draft->trashed()) {
            return null;
        }
        $job->forceFill(['updated_at' => now()])->save();

        return $job;
    }

    /** @param  array{tokens: int, request_id: int}  $answer */
    private function record(AiCourseJob $job, array $answer): void
    {
        AiCourseJob::query()->whereKey($job->id)->increment('actual_tokens', max(0, $answer['tokens']), ['ai_request_id' => $answer['request_id'], 'updated_at' => now()]);
    }

    /** @param  array{tokens: int, request_id: int}|null  $answer */
    private function finish(AiCourseJob $job, string $status, ?string $code = null, ?array $answer = null): void
    {
        if ($answer !== null) {
            $this->record($job, $answer);
        }
        AiCourseJob::query()->whereKey($job->id)->update(['status' => $status, 'error_code' => $code, 'current_lesson_id' => null, 'finished_at' => now(), 'updated_at' => now()]);
        // Cover work is independent of the text job. A manual lesson plan may have no outline job.
        if ($status === 'completed') {
            DB::afterCommit(function () use ($job): void {
                if ($draft = AiCourseDraft::query()->find($job->draft_id)) CourseCoverWorkflow::automatic($draft);
            });
        }
    }

    private function fail(AiCourseJob $job, AiFailure $failure): void
    {
        $this->recordFailure($job, $failure);
        $this->finish($job, self::failureStatus($failure), mb_substr($failure->safeCode, 0, 64));
    }

    /** Record the real tokens the provider reported, even for a failed attempt. */
    private function recordFailure(AiCourseJob $job, AiFailure $failure): void
    {
        $requestId = $failure->details['request_id'] ?? null;
        if ($requestId !== null) {
            $tokens = (int) DB::table('ai_requests')->where('id', $requestId)->selectRaw('COALESCE(input_tokens, 0) + COALESCE(output_tokens, 0) AS total')->value('total');
            $this->record($job, ['tokens' => $tokens, 'request_id' => (int) $requestId]);
        }
    }

    private static function failureStatus(AiFailure $failure): string
    {
        $timeout = $failure->retrySafe || ($failure->details['cause'] ?? null) === 'CONNECTION_TIMEOUT_OR_TRANSPORT';

        return in_array($failure->safeCode, self::PAUSED_CODES, true) ? 'provider_paused' : ($timeout ? 'timed_out' : 'failed');
    }

    /**
     * Brief data sent to the model. Reviewer state and identities are never included.
     *
     * @return array<string, mixed>
     */
    /** @return array<string, mixed> */
    private function courseContext(AiCourseDraft $draft): array
    {
        $brief = $draft->brief ?? [];

        return [
            'title' => $draft->title, 'topic' => $draft->topic, 'audience' => $draft->audience, 'level' => $draft->level,
            'description' => $draft->blurb, 'language' => $brief['language'] ?? 'English', 'learning_outcomes' => $brief['goals'] ?? [],
            'prerequisites' => $brief['prerequisites'] ?? '', 'work_context' => $brief['context'] ?? '', 'teaching_style' => $brief['tone'] ?? '',
            'visual_direction' => $brief['visual'] ?? '', 'reference_notes' => $brief['references'] ?? [],
            ...(($findings = CourseSources::findings($draft)) ? ['source_findings' => $findings] : []), 'suggested_tags' => $brief['tags'] ?? [], 'must_cover_or_avoid' => $brief['constraints'] ?? '',
        ];
    }

    /** Called by the queue when a job crashed outside the service's own handling. */
    public static function interrupted(int $jobId): void
    {
        AiCourseJob::query()->whereKey($jobId)->whereIn('status', ['queued', 'running'])
            ->update(['status' => 'failed', 'error_code' => 'JOB_INTERRUPTED', 'current_lesson_id' => null, 'finished_at' => now(), 'updated_at' => now()]);
    }
}
