<?php

namespace App\Domain\Learning\Versions;

use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use App\Models\LearningCourseVersion;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** The history of what learners have seen: every published version of a course, with what changed, who published it and why. */
final class CourseVersions
{
    /** Everything a version keeps. Prices, order, certificates and practice settings are settings, not course content. */
    public const FIELDS = ['title', 'summary', 'overview', 'category', 'level', 'minutes', 'access_tier', 'objectives', 'outline', 'lessons', 'presentation', 'cover_path'];

    public function __construct(private readonly LearnerRecords $records) {}

    /** False until the migration has run, so courses keep working before it. */
    public static function available(): bool
    {
        static $available = [];
        $connection = DB::getDefaultConnection();

        return $available[$connection] ??= Schema::hasTable('learning_course_versions');
    }

    public static function learners(LearningCourse $course): int
    {
        return DB::table('learning_demo_course_enrollments')->where('course_slug', $course->slug)->count();
    }

    /** Changes to this course wait for "Publish update" instead of reaching people straight away. */
    public static function tracked(LearningCourse $course): bool
    {
        return self::available() && ($course->is_published || self::learners($course) > 0);
    }

    /** @return array<string, mixed> */
    public static function state(LearningCourse $course): array
    {
        $state = [];
        foreach (self::FIELDS as $field) {
            $state[$field] = $course->getAttribute($field);
        }
        $state['presentation'] = $course->presentationData();
        $state['questions'] = DB::table('learning_course_questions')->where('course_id', $course->id)->where('is_published', true)->whereNotNull('lesson_uid')
            ->orderBy('id')->get(['lesson_uid', 'prompt', 'options', 'correct_option', 'explanation'])->groupBy('lesson_uid')
            ->map(fn (Collection $rows): array => $rows->map(fn (object $row): array => self::question((array) $row))->values()->all())->all();

        return $state;
    }

    /** @return array{prompt: string, options: list<string>, correct: string, explanation: string} */
    public static function question(array $row): array
    {
        $options = $row['options'] ?? [];
        $options = is_string($options) ? (json_decode($options, true) ?: []) : $options;

        return ['prompt' => (string) ($row['prompt'] ?? ''), 'options' => array_values(array_filter(array_map('strval', is_array($options) ? $options : []), fn (string $text): bool => $text !== '')),
            'correct' => (string) ($row['correct_option'] ?? ''), 'explanation' => (string) ($row['explanation'] ?? '')];
    }

    public static function latest(LearningCourse $course): ?LearningCourseVersion
    {
        return self::available() ? LearningCourseVersion::query()->where('course_id', $course->id)->orderByDesc('version')->first() : null;
    }

    /** The first published version: later versions are compared with it, so many small edits cannot turn a course into another one. */
    public static function first(LearningCourse $course): ?LearningCourseVersion
    {
        return self::available() ? LearningCourseVersion::query()->where('course_id', $course->id)->orderBy('version')->first() : null;
    }

    /** The number learners see now. */
    public static function number(LearningCourse $course): int
    {
        return max(1, (int) (self::available() ? LearningCourseVersion::query()->where('course_id', $course->id)->max('version') : 0));
    }

    /**
     * Make sure the history describes the course as it is now. The caller holds the course row lock.
     * A course from before this history gets its AI releases, or its present state, as its first versions.
     */
    public function sync(LearningCourse $course): LearningCourseVersion
    {
        $latest = self::latest($course);
        if ($latest === null) {
            foreach (AiCourseRelease::query()->where('learning_course_id', $course->id)->orderBy('id')->get() as $release) {
                $latest = $this->import($course, $release, $latest);
            }
        }
        $state = self::state($course);
        if ($latest?->snapshot['imported'] ?? false) {
            // Older releases did not keep the course page text, so the live text completes the newest one.
            $changed = CourseChanges::between(['lessons' => $latest->snapshot['lessons'] ?? []], ['lessons' => $state['lessons'] ?? []]);
            if ($changed['total'] === 0) {
                $latest->forceFill(['snapshot' => $state, 'lesson_keys' => self::keys($state['lessons'] ?? [])])->save();

                return $latest;
            }
        }
        if ($latest !== null && CourseChanges::between($latest->snapshot, $state)['total'] === 0) {
            return $latest;
        }

        return $this->store($course, $state, ['source' => 'library', 'published_by' => null,
            'published_at' => $latest === null ? ($course->created_at ?? now()) : ($course->updated_at ?? now()),
            'changes' => $latest === null ? null : CourseChanges::compact(CourseChanges::between($latest->snapshot, $state))]);
    }

    /**
     * Record the version that has just gone live and carry the learners' work over to it. The caller holds the course row lock.
     *
     * @param  array{source: string, user: User, release_id?: int|null, note?: string|null, notify?: bool, override?: string|null}  $meta
     */
    public function publish(LearningCourse $course, array $before, array $meta): LearningCourseVersion
    {
        $after = self::state($course);
        $changes = CourseChanges::between($before, $after);
        $version = $this->store($course, $after, [
            'source' => $meta['source'], 'release_id' => $meta['release_id'] ?? null, 'published_by' => $meta['user']->id, 'published_at' => now(),
            'note' => trim((string) ($meta['note'] ?? '')) ?: null, 'notified' => (bool) ($meta['notify'] ?? false),
            'override_reason' => trim((string) ($meta['override'] ?? '')) ?: null, 'changes' => CourseChanges::compact($changes),
        ]);
        $this->records->carry($course->id, $before['lessons'] ?? [], $after['lessons'] ?? []);
        if ($version->notified && self::learners($course) > 0) {
            $id = $version->id;
            DB::afterCommit(static fn () => NotifyCourseUpdate::dispatch($id)->onQueue('default'));
        }

        return $version;
    }

    /** @return list<array{key: string, uid: string|null, title: string}> */
    public static function keys(array $lessons): array
    {
        return array_map(fn (array $lesson): array => ['key' => $lesson['key'], 'uid' => $lesson['uid'] ?? null, 'title' => (string) $lesson['title']], app(CourseLessonProgress::class)->keyed($lessons));
    }

    private function import(LearningCourse $course, AiCourseRelease $release, ?LearningCourseVersion $previous): LearningCourseVersion
    {
        $lessons = $release->snapshot['course_lessons'] ?? [];
        $live = array_diff_key(self::state($course), ['questions' => 0, 'lessons' => 0]);

        return $this->store($course, [...$live, 'title' => $release->title, 'category' => $release->snapshot['category'] ?? $course->category, 'summary' => (string) ($release->snapshot['blurb'] ?? ''),
            'objectives' => $release->snapshot['brief']['goals'] ?? $course->objectives, 'lessons' => $lessons, 'cover_path' => $release->snapshot['cover_path'] ?? $course->cover_path, 'questions' => [], 'imported' => true],
            ['source' => 'ai', 'release_id' => $release->id, 'published_by' => $release->published_by, 'published_at' => $release->created_at ?? now(),
                'changes' => $previous === null ? null : CourseChanges::compact(CourseChanges::between(['lessons' => $previous->snapshot['lessons'] ?? []], ['lessons' => $lessons]))]);
    }

    private function store(LearningCourse $course, array $state, array $values): LearningCourseVersion
    {
        $lessons = array_values($state['lessons'] ?? []);

        return LearningCourseVersion::query()->create([
            'course_id' => $course->id, 'version' => (int) LearningCourseVersion::query()->where('course_id', $course->id)->max('version') + 1,
            'title' => mb_substr((string) $state['title'], 0, 180), 'lesson_count' => count($lessons), 'snapshot' => $state, 'lesson_keys' => self::keys($lessons), ...$values,
        ]);
    }
}
