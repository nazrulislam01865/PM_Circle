<?php

namespace App\Domain\Learning\Versions;

use App\Models\LearningCourse;
use App\Models\LearningCourseVersion;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\LessonInteractions;
use Illuminate\Support\Facades\DB;

/**
 * Keeps what learners did when a course changes. Finished lessons stay finished, and notes move to the new text of the
 * same lesson. A highlight moves when its words are still there; otherwise it stays with the earlier text, which the
 * learner can still open. Nothing a learner wrote is deleted.
 */
final class LearnerRecords
{
    public function __construct(private readonly CourseLessonProgress $progress) {}

    public function carry(int $courseId, array $before, array $after): void
    {
        $old = $this->progress->keyed($before);
        $new = $this->progress->keyed($after);
        foreach (CourseChanges::pairs($old, $new) as $index => $from) {
            if ($from === null || $old[$from]['key'] === $new[$index]['key']) {
                if ($from !== null) $this->references($courseId, $old[$from], $new[$index]);

                continue;
            }
            $this->references($courseId, $old[$from], $new[$index]);
            $this->progressRows($courseId, $old[$from]['key'], $new[$index]['key']);
            $this->cues($courseId, $old[$from]['key'], $new[$index]);
            $this->checks($courseId, $old[$from]['key'], $new[$index]['key']);
            $this->annotations($courseId, $old[$from]['key'], $new[$index]);
        }
    }

    /** The current lesson a stale page belongs to, so a note written during an update is still saved. */
    public static function currentKey(LearningCourse $course, string $staleKey, array $lessons): ?string
    {
        $entry = self::archived($course->id, [$staleKey])[$staleKey] ?? null;
        foreach ($entry && $entry['uid'] ? $lessons : [] as $lesson) {
            if (($lesson['uid'] ?? null) === $entry['uid']) return $lesson['key'];
        }

        return null;
    }

    /**
     * Name the lessons behind keys that are no longer in the course.
     *
     * @param  list<string>  $keys
     * @return array<string, array{uid: string|null, title: string, version: int, versionId: int, until: string|null}>
     */
    public static function archived(int $courseId, array $keys): array
    {
        if ($keys === [] || ! CourseVersions::available()) return [];
        $found = [];
        $newer = null;
        $versions = LearningCourseVersion::query()->where('course_id', $courseId)->orderByDesc('version')->get(['id', 'version', 'lesson_keys', 'published_at']);
        foreach ($versions as $version) {
            foreach ($version->lesson_keys as $entry) {
                if (in_array($entry['key'], $keys, true) && ! isset($found[$entry['key']])) {
                    $found[$entry['key']] = ['uid' => $entry['uid'], 'title' => $entry['title'], 'version' => $version->version, 'versionId' => $version->id, 'until' => $newer?->published_at?->toIso8601String()];
                }
            }
            $newer = $version;
        }

        return $found;
    }

    /** The earlier text of one lesson, for the learner who worked on it. @return array<string, mixed>|null */
    public function earlierLesson(int $courseId, string $key): ?array
    {
        $entry = self::archived($courseId, [$key])[$key] ?? null;
        $lessons = $entry ? LearningCourseVersion::query()->whereKey($entry['versionId'])->value('snapshot') : null;
        $lessons = is_string($lessons) ? json_decode($lessons, true) : $lessons;

        return $entry ? collect($this->progress->keyed($lessons['lessons'] ?? []))->firstWhere('key', $key) : null;
    }

    private function progressRows(int $courseId, string $from, string $to): void
    {
        $table = 'learning_course_lesson_progress';
        DB::table($table)->where('course_id', $courseId)->where('lesson_key', $from)->orderBy('id')->chunkById(500, function ($rows) use ($table, $courseId, $to): void {
            $existing = DB::table($table)->where('course_id', $courseId)->where('lesson_key', $to)->whereIn('user_id', $rows->pluck('user_id'))->get()->keyBy('user_id');
            $insert = [];
            $moved = [];
            foreach ($rows as $row) {
                $current = $existing->get($row->user_id);
                $notes = trim((string) $row->notes) !== '' ? $row->notes : null;
                if ($current === null) {
                    $insert[] = ['user_id' => $row->user_id, 'course_id' => $courseId, 'lesson_key' => $to, 'notes' => $notes, 'completed_at' => $row->completed_at, 'created_at' => $row->created_at, 'updated_at' => $row->updated_at];
                    $moved[] = $row->id;

                    continue;
                }
                $merged = trim((string) $current->notes);
                if ($notes !== null && ! str_contains($merged, trim($notes))) $merged = trim($merged."\n\n".$notes);
                // Two notes that are too long together stay apart: the older one is shown with the earlier lesson text.
                if (mb_strlen($merged) <= 10000) $moved[] = $row->id;
                else $merged = (string) $current->notes;
                DB::table($table)->where('id', $current->id)->update(['notes' => $merged !== '' ? $merged : null, 'completed_at' => $current->completed_at ?? $row->completed_at]);
            }
            if ($insert !== []) DB::table($table)->insert($insert);
            // The old row keeps its completion for the statistics of that version; its note now lives with the lesson.
            if ($moved !== []) DB::table($table)->whereIn('id', $moved)->update(['notes' => null]);
        });
    }

    private function cues(int $courseId, string $from, array $lesson): void
    {
        $this->move('learning_lesson_cues', $courseId, $from, $lesson['key'], 'card_key', array_column(app(LessonInteractions::class)->cards($lesson), 'key'));
    }

    private function checks(int $courseId, string $from, string $to): void
    {
        $this->move('learning_lesson_checks', $courseId, $from, $to, 'question_id', DB::table('learning_course_questions')->where('course_id', $courseId)->where('is_published', true)->pluck('id')->all());
    }

    /** Move rows whose card or question still exists, unless the learner already has one there. */
    private function move(string $table, int $courseId, string $from, string $to, string $column, array $values): void
    {
        foreach (array_chunk($values, 200) as $chunk) {
            DB::table($table)->where('course_id', $courseId)->where('lesson_key', $from)->whereIn($column, $chunk)
                ->whereNotExists(fn ($query) => $query->selectRaw('1')->from($table.' as there')->whereColumn('there.user_id', $table.'.user_id')
                    ->whereColumn('there.course_id', $table.'.course_id')->whereColumn('there.'.$column, $table.'.'.$column)->where('there.lesson_key', $to))
                ->update(['lesson_key' => $to]);
        }
    }

    private function annotations(int $courseId, string $from, array $lesson): void
    {
        $body = (string) $lesson['body'];
        DB::table('learning_lesson_annotations')->where('course_id', $courseId)->where('lesson_key', $from)->orderBy('id')->chunkById(500, function ($rows) use ($body, $lesson): void {
            foreach ($rows as $row) {
                $offset = $row->start_offset;
                if ($row->kind !== 'discussion') {
                    $offset = self::nearest($body, (string) $row->quote, (int) $row->start_offset);
                    if ($offset === null) continue;
                } elseif (DB::table('learning_lesson_annotations')->where('user_id', $row->user_id)->where('course_id', $row->course_id)->where('lesson_key', $lesson['key'])->where('comment_id', $row->comment_id)->whereNotNull('comment_id')->exists()) {
                    continue;
                }
                DB::table('learning_lesson_annotations')->where('id', $row->id)->update(['lesson_key' => $lesson['key'], 'start_offset' => $offset]);
            }
        });
    }

    /** Where the marked words stand in the new text, closest to their old place, or null when they are gone. */
    private static function nearest(string $text, string $quote, int $near): ?int
    {
        if ($quote === '') return null;
        $best = null;
        for ($at = mb_strpos($text, $quote); $at !== false; $at = mb_strpos($text, $quote, $at + 1)) {
            if ($best !== null && abs($at - $near) >= abs($best - $near)) break;
            $best = $at;
        }

        return $best;
    }

    /** A lesson that gets its permanent id keeps its discussion and recommendations. */
    private function references(int $courseId, array $old, array $new): void
    {
        [$from, $to] = [LessonInteractions::reference($old), LessonInteractions::reference($new)];
        if ($from === $to) return;
        foreach (['learning_lesson_comments', 'learning_lesson_recommendations', 'learning_lesson_reviews'] as $table) {
            if (DB::table($table)->where('course_id', $courseId)->where('lesson_ref', $to)->exists()) continue;
            DB::table($table)->where('course_id', $courseId)->where('lesson_ref', $from)->update(['lesson_ref' => $to]);
        }
    }
}
