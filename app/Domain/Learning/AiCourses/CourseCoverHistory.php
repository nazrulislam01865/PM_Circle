<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseCoverImage;
use App\Models\AiCourseDraft;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/** Every cover made for a draft: which one is in use, a person's approval of it, and going back to an earlier one. */
final class CourseCoverHistory
{
    /** The workspace keeps working before the migration that keeps cover versions has run. */
    public static function available(): bool
    {
        return Schema::hasTable('ai_course_cover_images');
    }

    public static function path(int $draftId, string $attempt): string
    {
        return "course-covers/drafts/{$draftId}/{$attempt}.webp";
    }

    /** The attempt behind the cover in use, or null without one. */
    public static function key(AiCourseDraft $draft): ?string
    {
        return CourseCoverWorkflow::ownsPath($draft, $draft->cover_image_path) ? pathinfo((string) $draft->cover_image_path, PATHINFO_FILENAME) : null;
    }

    public static function current(AiCourseDraft $draft): ?AiCourseCoverImage
    {
        $key = self::key($draft);

        return $key !== null && self::available() ? AiCourseCoverImage::query()->where('draft_id', $draft->id)->where('attempt', $key)->first() : null;
    }

    /** @return list<array<string, mixed>> newest first */
    public static function present(AiCourseDraft $draft): array
    {
        if (! self::available()) return [];
        $current = CourseCoverWorkflow::state($draft) === 'ready' ? self::key($draft) : null;
        $rows = AiCourseCoverImage::query()->where('draft_id', $draft->id)->whereNotNull('ready_at')->orderBy('id')->get()
            ->filter(fn (AiCourseCoverImage $row): bool => Storage::disk('local')->exists(self::path($draft->id, $row->attempt)))->values();

        return $rows->map(fn (AiCourseCoverImage $row, int $index): array => [
            'id' => $row->attempt, 'number' => $index + 1, 'current' => $row->attempt === $current, 'at' => $row->ready_at->toIso8601String(),
            'description' => (string) $row->prompt, 'change' => $row->change_request,
            'url' => route('admin.ai-courses.cover.version', ['draft' => $draft->id, 'attempt' => $row->attempt], false),
        ])->reverse()->values()->all();
    }

    /** The approved cover sets the look of the lesson pictures, so approving it starts the ones that were waiting. */
    public function approve(AiCourseDraft $draft, User $user, string $attempt): void
    {
        $locked = $this->change($draft, $user, function (AiCourseDraft $locked) use ($user, $attempt): void {
            if (CourseCoverWorkflow::state($locked) !== 'ready' || self::key($locked) !== $attempt || ! ($row = self::current($locked))) {
                throw ValidationException::withMessages(['cover' => 'The cover changed. Refresh the page and check it again.']);
            }
            $row->forceFill(['approved_at' => $row->approved_at ?? now(), 'approved_by' => $row->approved_by ?? $user->id])->save();
        });
        LessonPictures::automaticAll($locked);
    }

    public function restore(AiCourseDraft $draft, User $user, string $attempt): void
    {
        $this->change($draft, $user, function (AiCourseDraft $locked) use ($attempt): void {
            $row = AiCourseCoverImage::query()->where('draft_id', $locked->id)->where('attempt', $attempt)->whereNotNull('ready_at')->first();
            $path = self::path($locked->id, $attempt);
            if (! $row || ! CourseCoverWorkflow::ownsPath($locked, $path) || ! Storage::disk('local')->exists($path)) {
                throw ValidationException::withMessages(['cover' => 'This version is no longer available.']);
            }
            CourseStage::edited($locked, 'lessons');
            // Choosing it by hand accepts it for the course as it is now.
            $locked->forceFill(['brief' => [...($locked->brief ?? []), 'cover_prompt' => (string) $row->prompt]]);
            $locked->forceFill(['cover_required' => true, 'cover_image_path' => $path, 'cover_attempt' => $attempt, 'cover_status' => 'ready',
                'cover_error_code' => null, 'cover_request_id' => $row->request_id, 'cover_source_hash' => CourseCoverWorkflow::fingerprint($locked)])->save();
        });
    }

    private function change(AiCourseDraft $draft, User $user, callable $apply): AiCourseDraft
    {
        abort_unless(CourseAccess::canEdit($user, $draft), 403);
        if (! self::available()) {
            throw ValidationException::withMessages(['cover' => 'Run the latest database update before changing cover versions.']);
        }

        return DB::transaction(function () use ($draft, $apply): AiCourseDraft {
            $locked = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            if (! in_array($locked->stage, LessonPictures::OPEN_STAGES, true)) {
                throw ValidationException::withMessages(['cover' => 'Reopen this course for review before changing its cover.']);
            }
            if (in_array(CourseCoverWorkflow::state($locked), ['queued', 'running', 'unknown'], true)) {
                throw ValidationException::withMessages(['cover' => 'Wait for the current cover request to finish.']);
            }
            $apply($locked);

            return $locked;
        }, 3);
    }
}
