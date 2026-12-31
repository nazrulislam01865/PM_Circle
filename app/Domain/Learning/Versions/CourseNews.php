<?php

namespace App\Domain\Learning\Versions;

use App\Models\LearningCourse;
use App\Models\LearningCourseVersion;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\LessonInteractions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** What an enrolled learner sees about updates: New and Updated badges and one "What's new" note. */
final class CourseNews
{
    public const DAYS = 30;

    /** Section badges stay this long after the lesson was first opened, so a page reload does not hide them. */
    private const SECTION_HOURS = 24;

    /**
     * Badges per course for one learner, without lesson text.
     *
     * @param  Collection<int, LearningCourse>  $courses  with id, slug and lessons
     * @return array<int, array{badges: array<string, array{kind: string, seen: bool, newSections: list<string>, updatedSections: list<string>}>, latest: array{version: int, at: string, note: string|null, newLessons: int, updatedLessons: int, removedLessons: int}|null}>
     */
    public static function forCourses(User $user, Collection $courses): array
    {
        if (! CourseVersions::available() || $courses->isEmpty()) return [];
        $joined = DB::table('learning_demo_course_enrollments')->where('user_id', $user->id)->whereIn('course_slug', $courses->pluck('slug'))->pluck('created_at', 'course_slug');
        $versions = LearningCourseVersion::query()->whereIn('course_id', $courses->pluck('id'))->where('published_at', '>=', now()->subDays(self::DAYS))->whereNotNull('changes')
            ->orderBy('version')->get(['id', 'course_id', 'version', 'changes', 'note', 'published_at'])->groupBy('course_id');
        if ($versions->isEmpty()) return [];
        $seen = DB::table('learning_course_lesson_views')->where('user_id', $user->id)->whereIn('course_id', $versions->keys())->get(['course_id', 'lesson_ref', 'version', 'seen_at'])->groupBy('course_id');
        $news = [];
        foreach ($courses as $course) {
            $since = $joined->get($course->slug) ? Carbon::parse($joined->get($course->slug)) : null;
            $rows = $since ? ($versions->get($course->id) ?? collect())->filter(fn (LearningCourseVersion $version): bool => $version->published_at->gt($since)) : collect();
            if ($rows->isEmpty()) continue;
            $views = ($seen->get($course->id) ?? collect())->keyBy('lesson_ref');
            $current = array_flip(array_filter(array_column($course->lessons ?? [], 'uid')));
            $badges = [];
            foreach ($rows as $version) {
                foreach ($version->changes['lessons'] ?? [] as $lesson) {
                    $uid = $lesson['uid'] ?? null;
                    if (! $uid || ! isset($current[$uid]) || ! in_array($lesson['kind'], ['new', 'updated'], true)) continue;
                    $view = $views->get(self::ref($uid));
                    $opened = $view && (int) $view->version >= $version->version;
                    if ($opened && Carbon::parse($view->seen_at)->lt(now()->subHours(self::SECTION_HOURS))) continue;
                    $previous = $badges[$uid] ?? null;
                    $kind = $lesson['kind'] === 'new' || ($previous && $previous['kind'] === 'new' && ! $previous['seen']) ? 'new' : 'updated';
                    $badges[$uid] = ['kind' => $kind, 'seen' => (bool) $opened,
                        // Every section of a new lesson is new, so only the lesson says it.
                        'newSections' => $kind === 'new' ? [] : array_values(array_unique([...($previous['newSections'] ?? []), ...$lesson['newSections']])),
                        'updatedSections' => $kind === 'new' ? [] : array_values(array_unique([...($previous['updatedSections'] ?? []), ...$lesson['updatedSections']]))];
                }
            }
            $open = array_filter($badges, fn (array $badge): bool => ! $badge['seen']);
            $last = $rows->last(fn (LearningCourseVersion $version): bool => $version->note !== null || ($version->changes['counts']['new'] ?? 0) + ($version->changes['counts']['updated'] ?? 0) + ($version->changes['counts']['removed'] ?? 0) > 0);
            $removed = $last ? (int) ($last->changes['counts']['removed'] ?? 0) : 0;
            $news[$course->id] = ['badges' => $badges, 'latest' => $last === null ? null : [
                'version' => $last->version, 'at' => $last->published_at->toIso8601String(), 'note' => $last->note,
                'newLessons' => count(array_filter($open, fn (array $badge): bool => $badge['kind'] === 'new')),
                'updatedLessons' => count(array_filter($open, fn (array $badge): bool => $badge['kind'] === 'updated')), 'removedLessons' => $removed,
            ]];
        }

        return $news;
    }

    /** @return array{badges: array<string, array<string, mixed>>, latest: array<string, mixed>|null} */
    public static function forCourse(User $user, LearningCourse $course): array
    {
        return self::forCourses($user, collect([$course]))[$course->id] ?? ['badges' => [], 'latest' => null];
    }

    /**
     * Why the percentage under a learner's progress bar went down: lessons added after they had started, or finished
     * lessons that left the course. It stays until they have finished the course again.
     *
     * @param  Collection<int, LearningCourse>  $courses  with id, slug and lessons
     * @param  Collection<int, Collection<int, object>>  $records  progress rows by course id
     * @return array<int, array{added: int, addedAt: string|null, removed: int, finished: int}>
     */
    public static function progressReasons(User $user, Collection $courses, Collection $records): array
    {
        if (! CourseVersions::available() || $courses->isEmpty()) return [];
        $joined = DB::table('learning_demo_course_enrollments')->where('user_id', $user->id)->whereIn('course_slug', $courses->pluck('slug'))->pluck('created_at', 'course_slug');
        $versions = LearningCourseVersion::query()->whereIn('course_id', $courses->pluck('id'))->whereNotNull('changes')->orderBy('version')
            ->get(['id', 'course_id', 'changes', 'published_at'])->groupBy('course_id');
        $reasons = [];
        foreach ($courses as $course) {
            $done = ($records->get($course->id) ?? collect())->filter(fn (object $row): bool => $row->completed_at !== null)->keyBy('lesson_key');
            $since = $joined->get($course->slug) ? Carbon::parse($joined->get($course->slug)) : null;
            $rows = $since ? ($versions->get($course->id) ?? collect())->filter(fn (LearningCourseVersion $version): bool => $version->published_at->gte($since)) : collect();
            if ($done->isEmpty() || $rows->isEmpty()) continue;
            $lessons = app(CourseLessonProgress::class)->lessons($course);
            $byUid = collect($lessons)->filter(fn (array $lesson): bool => ! empty($lesson['uid']))->keyBy('uid');
            $finished = count(array_filter($lessons, fn (array $lesson): bool => $done->has($lesson['key'])));
            if ($finished === count($lessons)) continue;
            $first = Carbon::parse($done->min('completed_at'));
            $added = [];
            $addedAt = null;
            foreach ($rows as $version) {
                if ($first->gt($version->published_at)) continue;
                foreach ($version->changes['lessons'] ?? [] as $lesson) {
                    $uid = $lesson['uid'] ?? null;
                    if ($lesson['kind'] !== 'new' || ! $uid || ! $byUid->has($uid) || $done->has($byUid[$uid]['key'])) continue;
                    $added[$uid] = true;
                    $addedAt = $version->published_at->toIso8601String();
                }
            }
            $gone = $done->keys()->diff(array_column($lessons, 'key'))->values()->all();
            $removed = count(array_unique(array_map(fn (array $entry): string => $entry['uid'] ?? $entry['title'],
                array_filter(LearnerRecords::archived($course->id, $gone), fn (array $entry): bool => ! ($entry['uid'] && $byUid->has($entry['uid']))))));
            if ($added !== [] || $removed > 0) $reasons[$course->id] = ['added' => count($added), 'addedAt' => $addedAt, 'removed' => $removed, 'finished' => $finished];
        }

        return $reasons;
    }

    /** Put each lesson's unopened badge on its summary row. */
    public static function decorate(array $items, array $lessons, array $badges): array
    {
        foreach ($items as $index => $item) {
            $badge = $badges[$lessons[$index]['uid'] ?? ''] ?? null;
            $items[$index]['badge'] = $badge && ! $badge['seen'] ? $badge['kind'] : null;
        }

        return $items;
    }

    /** Opening a lesson clears its badge. */
    public static function opened(User $user, LearningCourse $course, array $lesson, array $badges): void
    {
        if (empty($lesson['uid']) || ! isset($badges[$lesson['uid']]) || $badges[$lesson['uid']]['seen']) return;
        DB::table('learning_course_lesson_views')->upsert([[
            'user_id' => $user->id, 'course_id' => $course->id, 'lesson_ref' => self::ref($lesson['uid']), 'version' => CourseVersions::number($course), 'seen_at' => now(),
        ]], ['user_id', 'course_id', 'lesson_ref'], ['version', 'seen_at']);
    }

    /** "2 new lessons, 1 updated lesson" */
    public static function sentence(array $counts): string
    {
        $parts = [];
        foreach (['new' => 'new', 'updated' => 'updated'] as $key => $word) {
            $count = (int) ($counts[$key] ?? 0);
            if ($count > 0) $parts[] = "{$count} {$word} ".($count === 1 ? 'lesson' : 'lessons');
        }

        return implode(', ', $parts);
    }

    private static function ref(string $uid): string
    {
        return LessonInteractions::reference(['uid' => $uid]);
    }
}
