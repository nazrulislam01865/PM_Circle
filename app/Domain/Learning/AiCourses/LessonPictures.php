<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\AI\Services\GenerationUsage;
use App\Domain\Learning\AiCourses\Jobs\GenerateLessonPicture;
use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use App\Models\AiCourseLessonPicture;
use App\Models\AiCourseSettings;
use App\Models\User;
use App\Services\Learning\CourseEditorDraftMedia;
use App\Support\ApplicationPath;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/** Pictures inside the lessons of one AI course draft: suggestions, paid requests, private files and publishing. */
final class LessonPictures
{
    public const FILENAME = '[A-Za-z0-9]{40}\.(?:jpg|jpeg|png|webp)';

    public const OPEN_STAGES = ['draft', 'outline', 'lessons', 'in_review', 'approved', 'published'];

    /** The workspace keeps working before the migration that records picture requests has run. */
    public static function available(): bool
    {
        return Schema::hasTable('ai_course_lesson_pictures');
    }

    public static function directory(int $draftId): string
    {
        return "learning/ai-course-media/{$draftId}";
    }

    public static function url(int $draftId, string $filename): string
    {
        return ApplicationPath::canonical(route('admin.ai-courses.media.show', ['draft' => $draftId, 'filename' => $filename], false));
    }

    /** What the workspace shows for one lesson: open suggestions first come, then the generated pictures still in use. */
    public static function forLesson(AiCourseLesson $lesson): array
    {
        $text = implode("\n", array_column($lesson->content['blocks'] ?? [], 'text'));
        preg_match_all(CourseRichFigures::PICTURE, $text, $found);
        $rows = self::available() ? AiCourseLessonPicture::query()->where('lesson_id', $lesson->id)->orderByDesc('id')->limit(200)->get() : new Collection;
        $style = $rows->isEmpty() ? null : self::styleKey($lesson);
        $usage = GenerationUsage::forRequests($rows->pluck('request_id'));
        $out = [];
        foreach (array_unique($found[1]) as $target) {
            $out[] = self::entry($lesson, $target, $target, null, $rows->firstWhere('target', $target), $usage, $rows, $style);
        }
        foreach ($rows->where('status', 'ready') as $row) {
            if ($row->filename !== null && str_contains($text, $row->filename)) {
                $out[] = self::entry($lesson, $row->filename, $row->description, $row, $rows->firstWhere('target', $row->filename) ?? $row, $usage, $rows, $style);
            }
        }

        return $out;
    }

    private static function entry(AiCourseLesson $lesson, string $target, string $description, ?AiCourseLessonPicture $saved, ?AiCourseLessonPicture $last, array $usage, Collection $rows, ?string $style): array
    {
        $status = $last === null ? 'suggested' : self::state($last);
        $versions = self::versions($rows, $saved ?? $last);
        // A made picture whose place shows the suggestion again was taken out by a person.
        if ($saved === null && $status === 'ready') {
            $status = 'rejected';
            $description = $versions !== [] ? $versions[0]->description : $description;
        }
        $number = count($versions);

        return [
            'target' => $target, 'description' => $last !== null && ! in_array($status, ['ready', 'rejected'], true) ? $last->description : $description, 'status' => $status,
            'versions' => array_map(function (AiCourseLessonPicture $row) use ($lesson, $saved, &$number): array {
                return ['id' => (string) $row->filename, 'number' => $number--, 'current' => $saved !== null && $row->filename === $saved->filename, 'at' => (string) $row->created_at?->toIso8601String(),
                    'description' => $row->description, 'change' => $row->change_request, 'url' => self::url((int) $lesson->draft_id, (string) $row->filename)];
            }, $versions),
            // Only the cover decides this: a picture made before it, or from an earlier cover, looks like a different set.
            'matchesCover' => $saved === null || $style === null || $saved->style_key === $style,
            'previewUrl' => $saved ? self::url((int) $lesson->draft_id, (string) $saved->filename) : null,
            // The request being made now, otherwise the one behind the picture on screen.
            'usage' => $usage[in_array($status, ['queued', 'running'], true) ? $last->request_id : ($saved->request_id ?? $last?->request_id)] ?? null,
            'error' => match ($status) {
                'failed' => self::failure((string) $last->error_code),
                'unknown' => 'The image provider did not confirm the result. Check the AI request before asking for another picture.',
                default => null,
            },
        ];
    }

    /** @return list<AiCourseLessonPicture> every finished version of the same picture, newest first */
    private static function versions(Collection $rows, ?AiCourseLessonPicture $row): array
    {
        return $row?->slot === null ? [] : $rows->filter(fn (AiCourseLessonPicture $item): bool => $item->slot === $row->slot && $item->status === 'ready' && $item->filename !== null)->values()->all();
    }

    private static function styleKey(AiCourseLesson $lesson): ?string
    {
        $draft = $lesson->relationLoaded('draft') ? $lesson->draft : AiCourseDraft::query()->find($lesson->draft_id);

        return $draft ? CourseCoverHistory::key($draft) : null;
    }

    private static function failure(string $code): string
    {
        if (str_contains($code, 'BUDGET') || str_contains($code, 'QUOTA') || str_contains($code, 'COST')) return 'The image budget or provider quota was reached. Check the limits in Course AI Setup.';
        if (str_contains($code, 'MODEL') || str_contains($code, 'CREDENTIAL') || str_contains($code, 'CONFIGURED') || str_contains($code, 'DISABLED')) return 'Check the selected image model, connection and enable switch in Course AI Setup.';
        if ($code === 'LESSON_CHANGED') return 'The lesson text changed while the picture was being made, so it was not added.';

        return 'The picture was not made. You can try again.';
    }

    private static function state(AiCourseLessonPicture $row): string
    {
        return $row->status === 'unknown' && $row->request_id && DB::table('ai_requests')->where('id', $row->request_id)
            ->whereNotIn('status', ['running', 'provider_status_unknown'])->exists() ? 'failed' : $row->status;
    }

    /** A picture of this course, or of one lesson, is still being made. */
    public static function pending(int $draftId, ?int $lessonId = null): bool
    {
        return self::available() && AiCourseLessonPicture::query()->where('draft_id', $draftId)->when($lessonId, fn ($query) => $query->where('lesson_id', $lessonId))
            ->whereIn('status', ['queued', 'running'])->exists();
    }

    /** Makes the pictures AI chose, whenever image generation is set up. A failure here never affects the finished lesson. */
    public static function automatic(AiCourseDraft $draft, AiCourseLesson $lesson): void
    {
        if (! self::available() || ! AiCourseSettings::current()->cover_enabled || CourseImageStyle::waiting($draft->refresh()) !== null) return;
        try {
            foreach (self::forLesson($lesson->refresh()) as $picture) {
                if ($picture['status'] === 'suggested') app(self::class)->admit($draft, $lesson, $picture['target'], $picture['target']);
            }
        } catch (Throwable $error) {
            report($error);
        }
    }

    public static function automaticAll(AiCourseDraft $draft): void
    {
        foreach ($draft->lessons()->whereNotNull('content')->get() as $lesson) {
            self::automatic($draft, $lesson);
        }
    }

    public function queue(AiCourseDraft $draft, AiCourseLesson $lesson, User $actor, string $target, string $description, string $change = ''): void
    {
        abort_unless(CourseAccess::canEdit($actor, $draft), 403);
        $this->admit($draft, $lesson, $target, $description, $change);
    }

    /** Request every picture that has not been made yet, or every one that does not follow the cover in use. @return int how many */
    public function queueAll(AiCourseDraft $draft, User $actor, bool $match): int
    {
        abort_unless(CourseAccess::canEdit($actor, $draft), 403);
        if (! $match && CourseImageStyle::waiting($draft) !== null) {
            // Remembered, so lessons drafted later do not wait for a cover either.
            DB::transaction(function () use ($draft): void {
                $locked = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
                $locked->forceFill(['brief' => [...($locked->brief ?? []), 'pictures_without_cover' => true]])->save();
            }, 3);
        }
        $count = 0;
        foreach ($draft->lessons()->whereNotNull('content')->get() as $lesson) {
            foreach (self::forLesson($lesson) as $picture) {
                if ($match ? $picture['matchesCover'] || in_array($picture['status'], ['queued', 'running', 'unknown'], true) : $picture['status'] !== 'suggested') continue;
                $this->admit($draft, $lesson, $picture['target'], $picture['description']);
                $count++;
            }
        }

        return $count;
    }

    /** Put an earlier version of a picture back. Costs nothing. */
    public function restore(AiCourseDraft $draft, AiCourseLesson $lesson, User $actor, string $target, string $filename): void
    {
        abort_unless(CourseAccess::canEdit($actor, $draft), 403);
        $fail = fn (string $message) => throw ValidationException::withMessages(['picture' => $message]);
        DB::transaction(function () use ($draft, $lesson, $target, $filename, $fail): void {
            if (! in_array(AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->value('stage'), self::OPEN_STAGES, true)) $fail('Reopen this course for review before changing its pictures.');
            $locked = AiCourseLesson::query()->whereKey($lesson->id)->lockForUpdate()->firstOrFail();
            $current = collect(self::forLesson($locked))->firstWhere('target', $target);
            if ($current === null) $fail('This picture is no longer in the lesson. Refresh the page.');
            if (in_array($current['status'], ['queued', 'running'], true)) $fail('Wait for the new picture to finish first.');
            if ($filename === $target) return;
            if (! collect($current['versions'])->contains('id', $filename) || CourseImageStyle::picture((int) $draft->id, $filename) === null) $fail('This version is no longer available.');
            $row = AiCourseLessonPicture::query()->where('lesson_id', $locked->id)->where('filename', $filename)->firstOrFail();
            if (! self::place($row->replicate()->forceFill(['target' => $target]), $filename)) $fail('This picture is no longer in the lesson. Refresh the page.');
        }, 3);
    }

    private function admit(AiCourseDraft $draft, AiCourseLesson $lesson, string $target, string $description, string $change = ''): void
    {
        $fail = fn (string $message) => throw ValidationException::withMessages(['picture' => $message]);
        if (! self::available()) $fail('Run the latest database update before generating lesson pictures.');
        if (! AiCourseSettings::current()->cover_enabled) $fail('Set up and enable image generation in Course AI settings first.');
        $description = Str::squish($description);
        $change = Str::squish($change);
        DB::transaction(function () use ($draft, $lesson, $target, $description, $change, $fail): void {
            $owner = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            if (! in_array($owner->stage, self::OPEN_STAGES, true)) $fail('Reopen this course for review before changing its pictures.');
            $locked = AiCourseLesson::query()->whereKey($lesson->id)->lockForUpdate()->firstOrFail();
            $current = collect(self::forLesson($locked))->firstWhere('target', $target);
            if ($current === null) $fail('This picture is no longer in the lesson. Refresh the page.');
            if (in_array($current['status'], ['queued', 'running'], true)) return;
            if ($current['status'] === 'unknown') $fail((string) $current['error']);
            if (in_array(CourseCoverWorkflow::state($owner), ['queued', 'running'], true)) $fail('Wait for the course cover to finish, so this picture can match it.');
            if ($change !== '' && $current['previewUrl'] === null) $fail('Generate this picture before editing it.');
            $versioned = Schema::hasColumn('ai_course_lesson_pictures', 'slot');
            if ($change !== '' && ! $versioned) $fail('Run the latest database update before editing a picture.');
            $history = $versioned ? AiCourseLessonPicture::query()->where('lesson_id', $locked->id)->whereNotNull('slot') : null;
            $slot = $history ? ((clone $history)->where('filename', $target)->value('slot') ?? (clone $history)->where('target', $target)->latest('id')->value('slot')) : null;
            $row = AiCourseLessonPicture::query()->create(['draft_id' => $draft->id, 'lesson_id' => $locked->id, 'attempt' => (string) Str::uuid(),
                'target' => $target, 'description' => $description !== '' && $change === '' ? $description : $current['description'], 'status' => 'queued',
                ...($versioned ? ['slot' => $slot ?? (string) Str::uuid(), 'change_request' => $change !== '' ? $change : null] : [])]);
            DB::afterCommit(function () use ($row): void {
                try {
                    GenerateLessonPicture::dispatch($row->id)->onQueue((string) config('pm-ai.editorial_queue', 'ai-editorial'));
                } catch (Throwable $error) {
                    report($error);
                    AiCourseLessonPicture::query()->whereKey($row->id)->where('status', 'queued')->update(['status' => 'failed', 'error_code' => 'IMAGE_QUEUE_UNAVAILABLE']);
                }
            });
        }, 3);
    }

    /** Put the finished picture where its suggestion (or the picture it replaces) stands. */
    public static function place(AiCourseLessonPicture $row, string $filename): bool
    {
        $draft = AiCourseDraft::query()->whereKey($row->draft_id)->lockForUpdate()->first();
        $lesson = AiCourseLesson::query()->whereKey($row->lesson_id)->lockForUpdate()->first();
        if (! $draft || ! $lesson || $lesson->content === null || ! in_array($draft->stage, self::OPEN_STAGES, true)) return false;
        $url = self::url($draft->id, $filename);
        $token = '[image='.$url.',100,'.rawurlencode(mb_substr($row->description, 0, 200)).']';
        $content = $lesson->content;
        foreach ($content['blocks'] ?? [] as $index => $block) {
            $text = preg_match('/^'.self::FILENAME.'$/D', $row->target)
                ? preg_replace_callback('~\[image=[^\]\n]*/'.preg_quote($row->target, '~').',(\d{1,3}),[^\]\n]*\]~', fn (array $match): string => str_replace(',100,', ','.$match[1].',', $token), $block['text'], 1, $count)
                : preg_replace_callback('/^\[picture\] '.preg_quote($row->target, '/').'$/mu', fn (): string => $token, $block['text'], 1, $count);
            if ($count === 1 && is_string($text)) {
                $content['blocks'][$index]['text'] = $text;
                LessonVisuals::save($draft, $lesson, $content);

                return true;
            }
        }

        return false;
    }

    /** Copy the pictures of a draft into the published course and point its lessons at the copies. */
    public static function publish(array $lessons, AiCourseDraft $draft, int $courseId, int $userId): array
    {
        $disk = Storage::disk('local');
        $pattern = '~\[image=/admin/learning/(?:ai-courses/'.$draft->id.'/media|editor-media/draft/lesson)/('.self::FILENAME.'),~';
        $replace = fn (string $text): string => preg_replace_callback($pattern, function (array $match) use ($disk, $draft, $courseId, $userId): string {
            $sources = [self::directory($draft->id).'/'.$match[1],
                // Pictures inserted before drafts had their own folder are in the folder of whoever added them.
                ...array_map(fn (int $id): string => CourseEditorDraftMedia::directory($id, 'lesson').'/'.$match[1], array_unique([$userId, (int) $draft->created_by]))];
            $source = collect($sources)->first(fn (string $path): bool => $disk->exists($path));
            $target = "learning/editor-media/{$courseId}/lesson/{$match[1]}";
            if ($source === null || (! $disk->exists($target) && ! $disk->copy($source, $target))) {
                throw ValidationException::withMessages(['publish' => 'A picture in one of the lessons is missing. Open that lesson, insert the picture again and publish once more.']);
            }

            return "[image=/learning/editor-media/{$courseId}/lesson/{$match[1]},";
        }, $text) ?? $text;
        foreach ($lessons as $index => $lesson) {
            foreach ($lesson['reading_sections'] ?? [] as $row => $section) {
                $lessons[$index]['reading_sections'][$row]['body'] = $replace($section['body']);
            }
            $lessons[$index]['body'] = $replace($lesson['body']);
        }

        return $lessons;
    }
}
