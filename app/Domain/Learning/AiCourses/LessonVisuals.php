<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use App\Models\AiCourseLessonPicture;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

/**
 * The tables, charts, processes, statistics and pictures AI put into a lesson, and the person's decision on each one.
 * A visual is recognised by its own text, so one that is changed later has to be approved again.
 */
final class LessonVisuals
{
    private const TOKEN = '~\[image=([^\],\n]+),(\d{1,3}),([^\]\n]*)\]~';

    /** The workspace keeps working before the migration that records approvals has run. */
    public static function available(): bool
    {
        return Schema::hasColumn('ai_course_lessons', 'approved_visuals');
    }

    /** @return list<array{id: string, kind: string, source: string, section: string, target: string|null}> */
    public static function find(?array $content): array
    {
        $found = [];
        foreach ($content['blocks'] ?? [] as $block) {
            foreach (self::split((string) ($block['text'] ?? '')) as [$kind, $source]) {
                if ($kind === 'text') {
                    preg_match_all(self::TOKEN, $source, $images, PREG_SET_ORDER);
                    foreach ($images as $image) {
                        $found[] = self::entry('image', $image[0], $block, basename($image[1]));
                    }
                } else {
                    $found[] = self::entry($kind, $source, $block, $kind === 'picture' ? trim(mb_substr($source, 10)) : null);
                }
            }
        }

        return array_values(array_column($found, null, 'id'));
    }

    private static function entry(string $kind, string $source, array $block, ?string $target): array
    {
        return ['id' => self::id($kind, $target ?? $source), 'kind' => $kind, 'source' => $source, 'section' => (string) ($block['title'] ?? ''), 'target' => $target];
    }

    private static function id(string $kind, string $value): string
    {
        return substr(hash('sha256', $kind."\n".$value), 0, 24);
    }

    /** Text and figures of one block, in order, one entry per line or table. @return list<array{0: string, 1: string}> */
    private static function split(string $text): array
    {
        $lines = explode("\n", str_replace("\r\n", "\n", $text));
        $parts = [];
        for ($i = 0; $i < count($lines); $i++) {
            if (preg_match('/^\|.*\|\s*$/u', $lines[$i]) && preg_match('/^\|(?:\s*:?-{2,}:?\s*\|)+\s*$/', $lines[$i + 1] ?? '')) {
                $rows = [];
                for (; $i < count($lines) && preg_match('/^\|.*\|\s*$/u', $lines[$i]); $i++) {
                    $rows[] = rtrim($lines[$i]);
                }
                $i--;
                $parts[] = ['table', implode("\n", $rows)];
            } elseif (preg_match('/^\[(chart|flow|stat|picture)\] .+$/u', $lines[$i], $match)) {
                $parts[] = [$match[1], rtrim($lines[$i])];
            } else {
                $parts[] = ['text', $lines[$i]];
            }
        }

        return $parts;
    }

    /** What the workspace shows. A suggestion that has no picture yet cannot be approved and never reaches learners. */
    public static function forLesson(AiCourseLesson $lesson): array
    {
        $approved = self::available() ? ($lesson->approved_visuals ?? []) : [];

        return array_map(fn (array $visual): array => [...$visual, 'approved' => $lesson->reviewed_at !== null || isset($approved[$visual['id']])], self::find($lesson->content));
    }

    /** Why this lesson cannot be marked reviewed yet, or null. */
    public static function blocker(AiCourseLesson $lesson): ?string
    {
        if (! self::available()) {
            return null;
        }
        if (LessonPictures::pending((int) $lesson->draft_id, $lesson->id)) {
            return 'Wait until the pictures in this lesson are ready, then approve or remove them.';
        }
        $open = count(array_filter(self::forLesson($lesson), fn (array $visual): bool => $visual['kind'] !== 'picture' && ! $visual['approved']));

        return $open > 0 ? 'Approve or remove every visual in this lesson before marking it reviewed.' : null;
    }

    /** @param list<string> $ids */
    public function decide(AiCourseDraft $draft, AiCourseLesson $lesson, User $user, string $action, array $ids): void
    {
        $fail = fn (string $message) => throw ValidationException::withMessages(['visual' => $message]);
        if (! self::available()) {
            $fail('Run the latest database update before reviewing lesson visuals.');
        }
        DB::transaction(function () use ($draft, $lesson, $user, $action, $ids, $fail): void {
            $draft = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            if (! in_array($draft->stage, LessonPictures::OPEN_STAGES, true)) {
                $fail('Reopen this course for review before changing its visuals.');
            }
            $lesson = AiCourseLesson::query()->whereKey($lesson->id)->lockForUpdate()->firstOrFail();
            $visuals = array_column(self::find($lesson->content), null, 'id');
            if (array_diff($ids, array_keys($visuals)) !== []) {
                $fail('This visual changed since the page was opened. Refresh the page and check it again.');
            }
            if ($action === 'approve') {
                if (array_filter($ids, fn (string $id): bool => $visuals[$id]['kind'] === 'picture')) {
                    $fail('Generate this picture before approving it.');
                }
                // Decisions about visuals that are no longer in the lesson are dropped here.
                $lesson->forceFill(['approved_visuals' => [...array_intersect_key($lesson->approved_visuals ?? [], $visuals),
                    ...array_fill_keys($ids, ['by' => $user->id, 'at' => now()->toIso8601String()])]])->save();

                return;
            }
            $content = $lesson->content;
            $back = $action === 'reject' ? self::suggestions($lesson, array_intersect_key($visuals, array_flip($ids))) : [];
            foreach ($content['blocks'] as $index => $block) {
                $text = self::without((string) $block['text'], $ids, $back);
                if ($text === '' && trim((string) $block['text']) !== '') {
                    $fail('This visual is the only content of its section. Edit or remove that section in the lesson instead.');
                }
                $content['blocks'][$index]['text'] = $text;
            }
            self::save($draft, $lesson, $content);
            // A picture that is still waiting to be made is not paid for any more.
            if (LessonPictures::available()) {
                AiCourseLessonPicture::query()->where('lesson_id', $lesson->id)->where('status', 'queued')
                    ->whereIn('target', array_filter(array_map(fn (string $id): ?string => $visuals[$id]['target'], $ids)))
                    ->update(['status' => 'failed', 'error_code' => 'LESSON_CHANGED']);
            }
        }, 3);
    }

    /**
     * A rejected AI picture leaves its suggestion behind: learners never see that, and the author can make it again or
     * go back to an earlier version in the same place.
     *
     * @return array<string, string> suggestion line by visual id
     */
    private static function suggestions(AiCourseLesson $lesson, array $visuals): array
    {
        if (! LessonPictures::available() || ! Schema::hasColumn('ai_course_lesson_pictures', 'slot')) {
            return [];
        }
        $rows = AiCourseLessonPicture::query()->where('lesson_id', $lesson->id)->whereNotNull('slot')->orderBy('id')->get();
        $lines = [];
        foreach ($visuals as $id => $visual) {
            $row = $visual['kind'] === 'image' ? $rows->firstWhere('filename', $visual['target']) : null;
            if ($row !== null) {
                $first = $rows->firstWhere('slot', $row->slot);
                $lines[$id] = '[picture] '.(preg_match('/^'.LessonPictures::FILENAME.'$/D', $first->target) ? $first->description : $first->target);
            }
        }

        return $lines;
    }

    /**
     * @param  list<string>  $ids
     * @param  array<string, string>  $back  what takes the place of a visual, by its id
     */
    private static function without(string $text, array $ids, array $back = []): string
    {
        $changed = false;
        $keep = [];
        foreach (self::split($text) as [$kind, $source]) {
            if ($kind === 'text') {
                $next = preg_replace_callback(self::TOKEN, function (array $image) use ($ids, $back): string {
                    $id = self::id('image', basename($image[1]));

                    return ! in_array($id, $ids, true) ? $image[0] : (isset($back[$id]) ? "\n\n{$back[$id]}\n\n" : '');
                }, $source) ?? $source;
                $changed = $changed || $next !== $source;
                $keep[] = $next;
            } elseif (in_array(self::id($kind, $kind === 'picture' ? trim(mb_substr($source, 10)) : $source), $ids, true)) {
                $changed = true;
            } else {
                $keep[] = $source;
            }
        }

        return $changed ? trim(preg_replace('/\n{3,}/', "\n\n", implode("\n", $keep)) ?? $text) : $text;
    }

    /**
     * Save lesson text after a decision about a visual. The lesson needs its review again, but a course that had
     * passed its structure test is tested again here, so its reviewer can carry on in the same place.
     */
    public static function save(AiCourseDraft $draft, AiCourseLesson $lesson, array $content): void
    {
        $valid = CourseStructureCheck::valid($draft);
        $lesson->forceFill(['content' => $content, 'reviewed_at' => null, 'reviewed_by' => null])->save();
        if (! $valid || ! app(CourseStructureCheck::class)->run($draft)['passing']) {
            CourseStage::move($draft, 'lessons');
        } elseif (in_array($draft->stage, ['approved', 'published'], true)) {
            CourseStage::move($draft, 'in_review');
        }
    }
}
