<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\Learning\AiCourses\Jobs\GenerateCourseCover;
use App\Models\AiCourseCoverImage;
use App\Models\AiCourseDraft;
use App\Models\AiCourseSettings;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

final class CourseCoverWorkflow
{
    public static function fingerprint(AiCourseDraft $draft): string
    {
        return hash('sha256', CourseCoverPrompt::encode(CourseCoverPrompt::facts($draft)));
    }

    public static function required(AiCourseDraft $draft): bool
    {
        return (bool) $draft->cover_required;
    }

    public static function ownsPath(AiCourseDraft $draft, ?string $path): bool
    {
        return is_string($path) && preg_match('~^course-covers/drafts/'.(int) $draft->id.'/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.webp$~D', $path) === 1;
    }

    public static function state(AiCourseDraft $draft): string
    {
        $state = (string) ($draft->cover_status ?: 'missing');
        if ($state === 'unknown' && $draft->cover_request_id && DB::table('ai_requests')->where('id', $draft->cover_request_id)
            ->whereNotIn('status', ['running', 'provider_status_unknown'])->exists()) return 'failed';
        if ($state !== 'ready') return $state;
        return self::ownsPath($draft, $draft->cover_image_path) && Storage::disk('local')->exists($draft->cover_image_path)
            && hash_equals((string) $draft->cover_source_hash, self::fingerprint($draft)) ? 'ready' : 'stale';
    }

    /** Only when the author asked for it, and only once, when authoring actually produced a new plan. Never retries failed or uncertain paid work. */
    public static function automatic(AiCourseDraft $draft): void
    {
        if (! ($draft->brief['cover_auto'] ?? false) || ! AiCourseSettings::current()->cover_enabled) return;
        // Text generation is already committed. A concurrent edit/discard cannot fail that job.
        try {
            app(self::class)->admit($draft, false, true);
        } catch (ValidationException|\Illuminate\Database\Eloquent\ModelNotFoundException) {
            return;
        }
    }

    public function queue(AiCourseDraft $draft, User $actor, bool $regenerate = false, ?string $expectedVersion = null, ?string $direction = null, ?string $change = null): void
    {
        abort_unless(CourseAccess::canEdit($actor, $draft), 403);
        $this->admit($draft, $regenerate, false, $expectedVersion, $direction, trim((string) $change) !== '' ? trim((string) $change) : null);
    }

    /** Continue without a cover: the course can be approved and published, and a cover can still be made later. */
    public function remove(AiCourseDraft $draft, User $actor): void
    {
        abort_unless(CourseAccess::canEdit($actor, $draft), 403);
        DB::transaction(function () use ($draft): void {
            $locked = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            if (in_array($locked->stage, ['approved', 'published', 'archived'], true)) {
                throw ValidationException::withMessages(['cover' => 'Reopen this course for review before changing its cover.']);
            }
            $state = self::state($locked);
            if (in_array($state, ['queued', 'running', 'unknown'], true)) {
                throw ValidationException::withMessages(['cover' => $state === 'unknown'
                    ? 'The provider outcome is uncertain. Reconcile the previous request first.' : 'Wait for the current cover request to finish.']);
            }
            $locked->forceFill(['cover_required' => false, 'cover_status' => 'missing', 'cover_image_path' => null, 'cover_source_hash' => null,
                'cover_error_code' => null, 'cover_request_id' => null, 'cover_attempt' => null,
                'brief' => [...($locked->brief ?? []), 'cover_auto' => false]])->save();
        }, 3);
    }

    private function admit(AiCourseDraft $draft, bool $regenerate, bool $automatic, ?string $expectedVersion = null, ?string $direction = null, ?string $change = null): void
    {
        DB::transaction(function () use ($draft, $regenerate, $automatic, $expectedVersion, $direction, $change): void {
            $locked = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            $state = self::state($locked);
            if ($automatic && ($state !== 'missing' || in_array($locked->stage, ['approved', 'published', 'archived'], true))) return;
            if (in_array($locked->stage, ['approved', 'published', 'archived'], true)) {
                throw ValidationException::withMessages(['cover' => 'Reopen this course for review before changing its cover.']);
            }
            if (in_array($state, ['queued', 'running'], true) || ($state === 'ready' && ! $regenerate)) return;
            if ($state === 'ready' && $regenerate && ! hash_equals(CourseCoverAsset::version($locked), (string) $expectedVersion)) {
                throw ValidationException::withMessages(['cover' => 'The cover changed. Refresh before regenerating.']);
            }
            if ($state === 'unknown') {
                throw ValidationException::withMessages(['cover' => 'The provider outcome is uncertain. Reconcile the previous request before retrying.']);
            }
            $progress = CourseStage::progress($locked, through: 3);
            if ($progress['maxStep'] < 3) {
                if ($automatic) return;
                throw ValidationException::withMessages(['cover' => $progress['reason']]);
            }
            if (! AiCourseSettings::current()->cover_enabled) {
                throw ValidationException::withMessages(['cover' => 'Enable and configure course cover generation in Course AI setup first.']);
            }
            if ($change !== null && ($state !== 'ready' || ! CourseCoverHistory::available())) {
                throw ValidationException::withMessages(['cover' => $state !== 'ready' ? 'There is no current cover to edit. Generate one first.' : 'Run the latest database update before editing a cover.']);
            }
            if ($direction !== null && $change === null) {
                $locked->forceFill(['brief' => [...($locked->brief ?? []), 'cover_prompt' => trim($direction)]]);
            }
            $attempt = (string) Str::uuid();
            if (CourseCoverHistory::available()) {
                AiCourseCoverImage::query()->create(['draft_id' => $locked->id, 'attempt' => $attempt, 'prompt' => $locked->brief['cover_prompt'] ?? null,
                    'change_request' => $change, 'source_attempt' => $change !== null ? CourseCoverHistory::key($locked) : null]);
            }
            $locked->forceFill(['cover_required' => true, 'cover_status' => 'queued', 'cover_source_hash' => self::fingerprint($locked),
                'cover_error_code' => null, 'cover_request_id' => null, 'cover_attempt' => $attempt])->save();
            DB::afterCommit(function () use ($locked, $attempt): void {
                try {
                    GenerateCourseCover::dispatch($locked->id, $attempt)->onQueue((string) config('pm-ai.editorial_queue', 'ai-editorial'));
                } catch (Throwable $error) {
                    report($error);
                    AiCourseDraft::query()->whereKey($locked->id)->where('cover_attempt', $attempt)->where('cover_status', 'queued')
                        ->update(['cover_status' => 'failed', 'cover_error_code' => 'IMAGE_QUEUE_UNAVAILABLE']);
                }
            });
        }, 3);
    }
}
