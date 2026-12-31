<?php

namespace App\Services\Learning;

use App\Domain\Learning\Versions\CourseNews;
use App\Models\LearningCourse;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class CourseLessonProgress
{
    /** Content keys survive reorder; changed content must be reviewed again. */
    public function lessons(LearningCourse $course): array
    {
        return $this->keyed($course->lessons ?? []);
    }

    /** The same keys for lessons that are not, or no longer, in the course row. */
    public function keyed(array $lessons): array
    {
        $occurrences = [];
        return array_map(function (array $lesson) use (&$occurrences): array {
            $placement = array_intersect_key($lesson, array_flip(['uid', 'module_id', 'practice_scenario', 'takeaway_order', 'takeaway_rows', 'lesson_type', 'section_title', 'topic_title', 'faq', 'cue_cards', 'glossary', 'learning_outcome', 'reading_heading', 'read_minutes', 'video_seconds', 'transcript', 'reading_sections', 'reading_formatted', 'image_url', 'image_path']));
            $lesson = array_filter(array_replace(['title' => '', 'body' => ''], array_intersect_key($lesson, array_flip([
                'title', 'body', 'video_url', 'takeaway', 'when_to_apply', 'example', 'application', 'references',
            ]))), fn ($value) => is_string($value) && trim($value) !== '');
            $lesson = array_replace(['title' => '', 'body' => ''], $lesson);
            ksort($lesson);
            $hash = hash('sha256', json_encode($lesson, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
            $occurrences[$hash] = ($occurrences[$hash] ?? 0) + 1;
            return [...$lesson, ...$placement, 'key' => hash('sha256', $hash.':'.$occurrences[$hash])];
        }, array_values($lessons));
    }

    public function records(User $user, int $courseId): Collection
    {
        return DB::table('learning_course_lesson_progress')->where('user_id', $user->id)
            ->where('course_id', $courseId)->get()->keyBy('lesson_key');
    }

    public function summary(array $lessons, Collection $records, bool $includeReading = true): array
    {
        $completed = 0;
        $next = null;
        $items = [];
        foreach ($lessons as $index => $lesson) {
            $done = (bool) ($records->get($lesson['key'])?->completed_at ?? false);
            $completed += (int) $done;
            if (! $done && $next === null) {
                $next = $index + 1;
            }
            $items[] = ['position' => $index + 1, 'title' => $lesson['title'], 'completed' => $done, 'hasVideo' => ! empty($lesson['video_url']),
                'moduleId' => $lesson['module_id'] ?? null, 'moduleTitle' => $lesson['section_title'] ?? null,
                'readMinutes' => $includeReading ? ($lesson['read_minutes'] ?? null) : null,
                'readingHeadings' => $includeReading ? array_column($lesson['reading_sections'] ?? [], 'heading') : [],
                'readingTitle' => $includeReading ? ($lesson['reading_heading'] ?? null) : null,
            ];
        }
        $total = count($items);
        return ['lessons' => $items, 'completed' => $completed, 'total' => $total,
            'percent' => $total ? (int) floor($completed * 100 / $total) : 0, 'next' => $next ?? 1];
    }

    /** A member can receive only one certificate per course; repeated writes are safe. */
    public function complete(User $user, LearningCourse $course, string $key, ?\Closure $validate = null): array
    {
        return DB::transaction(function () use ($user, $course, $key, $validate): array {
            // Serialize completion for the same enrollment; also protect against concurrent course edits.
            $expectedTier = $course->access_tier;
            $course = LearningCourse::query()->whereKey($course->id)->sharedLock()->firstOrFail();
            abort_unless($course->is_published, 403);
            abort_unless($course->access_tier === $expectedTier, 409, 'Course access has changed. Reload the page.');
            $enrollment = DB::table('learning_demo_course_enrollments')->where('user_id', $user->id)
                ->where('course_slug', $course->slug)->lockForUpdate()->first();
            abort_unless($enrollment, 403);
            $lessons = $this->lessons($course);
            abort_unless(in_array($key, array_column($lessons, 'key'), true), 409, 'This lesson has changed. Reload and review the updated content.');
            $identity = ['user_id' => $user->id, 'course_id' => $course->id, 'lesson_key' => $key];
            DB::table('learning_course_lesson_progress')->insertOrIgnore([...$identity, 'created_at' => now(), 'updated_at' => now()]);
            if ($validate && ! DB::table('learning_course_lesson_progress')->where($identity)->whereNotNull('completed_at')->exists()) {
                $validate($course, collect($lessons)->firstWhere('key', $key));
            }
            $completedNow = DB::table('learning_course_lesson_progress')->where($identity)->whereNull('completed_at')
                ->update(['completed_at' => now(), 'updated_at' => now()]);
            $summary = $this->summary($lessons, $this->records($user, $course->id));
            if ($completedNow && $summary['completed'] < $summary['total'] && \App\Domain\Notifications\ActivityPreferences::topicEnabled($user->account_preferences ?? [], 'learnNotify')) {
                $title = (string) (collect($lessons)->firstWhere('key', $key)['title'] ?? 'Lesson');
                DB::afterCommit(static fn () => app(\App\Domain\Notifications\ActivityNotifier::class)->forLessonCompletion($user->id, $course->id, $key, $title));
            }
            if ($completedNow && $summary['total'] > 0 && $summary['completed'] === $summary['total']) {
                $completedAt = now();
                // Completion is an achievement even when the course offers no certificate.
                $newCompletion = DB::table('learning_course_completions')->insertOrIgnore([
                    'user_id' => $user->id, 'course_id' => $course->id,
                    'course_title' => $course->title, 'completed_at' => $completedAt,
                ]);
                if ($newCompletion && \App\Domain\Notifications\ActivityPreferences::topicEnabled($user->account_preferences ?? [], 'learnNotify')) {
                    DB::afterCommit(static fn () => app(\App\Domain\Notifications\ActivityNotifier::class)->forCourseCompletion($user->id, $course->id));
                }
                if ($course->certificate_enabled) {
                    DB::table('learning_course_certificates')->insertOrIgnore([
                        'user_id' => $user->id, 'course_id' => $course->id, 'reference' => (string) Str::uuid(),
                        'member_name' => $user->name, 'course_title' => $course->title, 'issued_at' => $completedAt,
                    ]);
                }
            }
            $summary['reason'] = CourseNews::progressReasons($user, collect([$course]), collect([$course->id => $this->records($user, $course->id)]))[$course->id] ?? null;

            return $summary;
        });
    }

    public function saveNotes(User $user, LearningCourse $course, string $key, ?string $notes): void
    {
        $identity = ['user_id' => $user->id, 'course_id' => $course->id, 'lesson_key' => $key];
        DB::table('learning_course_lesson_progress')->upsert([
            [...$identity, 'notes' => $notes, 'created_at' => now(), 'updated_at' => now()],
        ], ['user_id', 'course_id', 'lesson_key'], ['notes', 'updated_at']);
    }

    public function enrolledCourses(User $user, string $tier, ?array $slugs = null, bool $includeNextLesson = false): array
    {
        if ($slugs === []) {
            return [];
        }
        $courses = LearningCourse::query()->where('is_published', true)->whereIn('slug',
            DB::table('learning_demo_course_enrollments')->where('user_id', $user->id)->select('course_slug'))
            ->when($slugs !== null, fn ($query) => $query->whereIn('slug', $slugs))
            ->orderBy('sort_order')->orderBy('id')
            ->select(['id', 'slug', 'title', 'summary', 'category', 'level', 'minutes', 'thumbnail', 'cover_path', 'access_tier', 'lessons'])
            ->addSelect(['saved_course_id' => DB::table('learning_demo_course_saves')->where('user_id', $user->id)
                ->whereColumn('course_slug', 'learning_courses.slug')->select('id')->limit(1)])
            ->withCount('recommendations')->get();
        if ($courses->isEmpty()) {
            return [];
        }
        $ids = $courses->modelKeys();
        $records = DB::table('learning_course_lesson_progress')->where('user_id', $user->id)->whereIn('course_id', $ids)
            ->whereNotNull('completed_at')->get(['course_id', 'lesson_key', 'completed_at'])->groupBy('course_id');
        $certificates = DB::table('learning_course_certificates')->where('user_id', $user->id)->whereIn('course_id', $ids)->pluck('reference', 'course_id');
        $news = CourseNews::forCourses($user, $courses);
        $reasons = CourseNews::progressReasons($user, $courses, $records);
        return $courses->map(function (LearningCourse $course) use ($tier, $records, $certificates, $includeNextLesson, $news, $reasons): array {
            $summary = $this->summary($this->lessons($course), $records->get($course->id, collect())->keyBy('lesson_key'));
            $nextLesson = $summary['lessons'][$summary['next'] - 1] ?? null;
            return [...$course->catalogData(), ...collect($summary)->except('lessons')->all(),
                ...($includeNextLesson ? ['nextLesson' => $nextLesson ? ['title' => $nextLesson['title'], 'minutes' => $nextLesson['readMinutes']] : null] : []),
                'news' => ($latest = $news[$course->id]['latest'] ?? null) ? ['newLessons' => $latest['newLessons'], 'updatedLessons' => $latest['updatedLessons']] : null,
                'reason' => $reasons[$course->id] ?? null,
                'saved' => $course->getAttribute('saved_course_id') !== null,
                'eligible' => \App\Domain\Billing\Queries\MemberFeatureAccess::allowsCourse($tier, $course->access_tier),
                'certificate' => $certificates->get($course->id)];
        })->all();
    }
}
