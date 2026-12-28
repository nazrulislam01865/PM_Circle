<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use App\Services\Learning\CourseLessonProgress;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Course Analytics from platform records only: first course views, enrolments, lesson progress,
 * completions, reviews and recommendations (likes). Learners are anonymous ("Learner 01").
 *
 * @phpstan-type LearnerRow array{user: int, view: Carbon|null, enroll: Carbon|null, start: Carbon|null, complete: Carbon|null, anyComplete: bool, lessons: array<array-key, array{start: Carbon, complete: Carbon|null}>}
 */
final class CourseAnalyticsQuery
{
    public function __construct(private readonly CourseLessonProgress $progress) {}

    /**
     * Learning course ids created by this module (never listed as built-in courses).
     *
     * @return list<int>
     */
    public static function moduleCourseIds(): array
    {
        return array_values(DB::table('ai_course_releases')->whereNotNull('learning_course_id')->distinct()->pluck('learning_course_id')
            ->merge(DB::table('ai_course_drafts')->whereNotNull('learning_course_id')->pluck('learning_course_id'))
            ->map(fn ($id): int => (int) $id)->unique()->all());
    }

    /** @return list<array{value: string, label: string}> */
    public function options(): array
    {
        $builtIn = LearningCourse::query()->where(fn ($q) => $q->where('is_published', true)->orWhereNotNull('archived_at'))->whereNotIn('id', self::moduleCourseIds())
            ->orderBy('title')->get(['id', 'title'])
            ->map(fn (LearningCourse $course): array => ['value' => 'course:'.$course->id, 'label' => $course->title]);
        $releases = AiCourseRelease::query()->orderByDesc('id')->get(['id', 'title', 'revision', 'archived_at'])
            ->map(fn (AiCourseRelease $release): array => ['value' => 'release:'.$release->id, 'label' => $release->title.' · v'.$release->revision.($release->archived_at ? ' (Archived)' : '')]);

        return [...$builtIn->all(), ...$releases->all()];
    }

    /** All-time catalogue counts for this page only; do not load individual learner histories. */
    public function catalogueRollups(Collection $courses): array
    {
        if ($courses->isEmpty()) return [];
        $ids = $courses->pluck('id')->all();
        $views = DB::table('learning_course_views')->whereIntegerInRaw('course_id', $ids)->groupBy('course_id')
            ->selectRaw('course_id, COUNT(*) as total')->pluck('total', 'course_id');
        $enrolled = DB::table('learning_demo_course_enrollments')->whereIn('course_slug', $courses->pluck('slug'))->groupBy('course_slug')
            ->selectRaw('course_slug, COUNT(*) as total')->pluck('total', 'course_slug');
        $completed = DB::table('learning_course_completions')->whereIntegerInRaw('course_id', $ids)->groupBy('course_id')
            ->selectRaw('course_id, COUNT(*) as total')->pluck('total', 'course_id');
        $progressing = DB::table('learning_course_lesson_progress as p')->whereIntegerInRaw('p.course_id', $ids)
            ->whereNotNull('p.completed_at')->whereNotExists(fn ($q) => $q->selectRaw('1')->from('learning_course_completions as c')
                ->whereColumn('c.course_id','p.course_id')->whereColumn('c.user_id','p.user_id'))
            ->groupBy('p.course_id')->selectRaw('p.course_id, COUNT(DISTINCT p.user_id) as total')->pluck('total', 'course_id');
        $ratings = DB::table('learning_course_reviews')->whereIntegerInRaw('course_id', $ids)->groupBy('course_id')
            ->selectRaw('course_id, AVG(rating) as average, COUNT(*) as total')->get()->keyBy('course_id');
        return $courses->mapWithKeys(fn ($course) => [$course->id => ['viewed' => (int) $views->get($course->id, 0),
            'enrolled' => (int) $enrolled->get($course->slug, 0), 'progressing' => (int) $progressing->get($course->id, 0),
            'completed' => (int) $completed->get($course->id, 0),
            'ratingAverage' => isset($ratings[$course->id]) ? round((float) $ratings[$course->id]->average, 1) : null,
            'ratingCount' => (int) ($ratings[$course->id]->total ?? 0)]])->all();
    }

    /**
     * Summary counts for a course row, all time (AcsRollup).
     *
     * @return array{viewed: int, enrolled: int, progressing: int, completed: int, ratingAverage: float|null, ratingCount: int}
     */
    public function rollup(LearningCourse $course): array
    {
        $rows = $this->learners($course, null, null);
        $ratings = DB::table('learning_course_reviews')->where('course_id', $course->id)->selectRaw('AVG(rating) AS average, COUNT(*) AS total')->first();

        return [
            'viewed' => $rows->whereNotNull('view')->count(),
            'enrolled' => $rows->whereNotNull('enroll')->count(),
            'progressing' => $rows->filter(fn (array $row): bool => $row['anyComplete'] && $row['complete'] === null)->count(),
            'completed' => $rows->whereNotNull('complete')->count(),
            'ratingAverage' => (int) $ratings->total > 0 ? round((float) $ratings->average, 1) : null,
            'ratingCount' => (int) $ratings->total,
        ];
    }

    /**
     * @param  array{course: string, period: string, source: string, scope: string, tab: string}  $filters
     * @return array<string, mixed> Analytics page data (funnel, lessons, learners, feedback)
     */
    public function report(array $filters, bool $adminView): array
    {
        [$course, $release] = $this->resolve($filters['course']);
        if (! $course) {
            return ['funnel' => ['viewed' => 0, 'enrolled' => 0, 'started' => 0, 'progressing' => 0, 'completed' => 0, 'viewToEnrolPct' => null], 'lessons' => [], 'learners' => null, 'feedback' => null];
        }
        $family = $filters['scope'] === 'family';
        $window = ! $family && $release ? $this->window($release) : null;
        $since = $filters['period'] === 'all' ? null : now()->subDays((int) $filters['period']);
        $rows = $this->learners($course, $since, $window);
        $count = fn (string $key): int => $rows->whereNotNull($key)->count();
        $views = $count('view');
        $lessons = $family ? null : $this->lessonRows($release ? $this->releaseCourse($course, $release) : $course, $rows);

        return [
            'funnel' => [
                'viewed' => $views, 'enrolled' => $count('enroll'), 'started' => $count('start'),
                'progressing' => $rows->filter(fn (array $row): bool => $row['anyComplete'] && $row['complete'] === null)->count(),
                'completed' => $count('complete'),
                'viewToEnrolPct' => $views > 0 ? (int) round($rows->filter(fn (array $row): bool => $row['view'] !== null && $row['enroll'] !== null)->count() / $views * 100) : null,
            ],
            'lessons' => $lessons,
            'learners' => $adminView && $filters['tab'] === 'learners' ? $this->learnerRows($course, $rows) : null,
            'feedback' => $this->feedback($course, $rows),
        ];
    }

    /** @return array{0: LearningCourse|null, 1: AiCourseRelease|null} */
    private function resolve(string $value): array
    {
        if (preg_match('/^release:(\d+)$/D', $value, $match)) {
            $release = AiCourseRelease::query()->find((int) $match[1]);
            $course = $release?->learning_course_id ? LearningCourse::withTrashed()->find($release->learning_course_id) : null;

            return [$course, $release];
        }
        if (preg_match('/^course:(\d+)$/D', $value, $match)) {
            return [LearningCourse::query()->find((int) $match[1]), null];
        }

        return [null, null];
    }

    /**
     * Every release of a draft shares one course row. A version's learners are those who enrolled (or first viewed) while it was live.
     *
     * @return array{0: CarbonInterface, 1: CarbonInterface|null}
     */
    private function window(AiCourseRelease $release): array
    {
        $next = AiCourseRelease::query()->where('draft_id', $release->draft_id)->where('revision', '>', $release->revision)->orderBy('revision')->value('created_at');

        return [$release->created_at ?? now(), $next ? Carbon::parse($next) : null];
    }

    private function releaseCourse(LearningCourse $course, AiCourseRelease $release): LearningCourse
    {
        $copy = $course->replicate();
        $copy->lessons = $release->snapshot['course_lessons'] ?? [];

        return $copy;
    }

    /**
     * One row per learner with first-event times.
     *
     * @param  array{0: CarbonInterface, 1: CarbonInterface|null}|null  $window
     * @return Collection<int, LearnerRow>
     */
    private function learners(LearningCourse $course, ?CarbonInterface $since, ?array $window): Collection
    {
        $views = DB::table('learning_course_views')->where('course_id', $course->id)->pluck('first_viewed_at', 'user_id');
        $enrolments = DB::table('learning_demo_course_enrollments')->where('course_slug', $course->slug)->pluck('created_at', 'user_id');
        $completions = DB::table('learning_course_completions')->where('course_id', $course->id)->pluck('completed_at', 'user_id');
        $progress = DB::table('learning_course_lesson_progress')->where('course_id', $course->id)->get(['user_id', 'lesson_key', 'created_at', 'completed_at'])->groupBy('user_id');
        $time = fn ($value): ?Carbon => $value ? Carbon::parse($value) : null;
        $users = $views->keys()->merge($enrolments->keys())->merge($progress->keys())->unique();

        return $users->map(function ($user) use ($views, $enrolments, $completions, $progress, $time): array {
            $lessons = [];
            foreach ($progress->get($user, collect()) as $row) {
                $lessons[$row->lesson_key] = ['start' => Carbon::parse($row->created_at), 'complete' => $time($row->completed_at)];
            }
            $starts = array_column($lessons, 'start');

            return [
                'user' => (int) $user, 'view' => $time($views->get($user)), 'enroll' => $time($enrolments->get($user)),
                'start' => $starts ? min($starts) : null, 'complete' => $time($completions->get($user)),
                'anyComplete' => (bool) array_filter($lessons, fn (array $lesson): bool => $lesson['complete'] !== null), 'lessons' => $lessons,
            ];
        })->filter(function (array $row) use ($since, $window): bool {
            // The period uses the first course view, or the first enrolment if no view was recorded.
            $first = $row['view'] ?? $row['enroll'] ?? $row['start'];
            if ($first === null || ($since && $first->lt($since))) {
                return false;
            }
            if ($window) {
                $joined = $row['enroll'] ?? $first;

                return $joined->gte($window[0]) && ($window[1] === null || $joined->lt($window[1]));
            }

            return true;
        })->values();
    }

    /**
     * @param  Collection<int, LearnerRow>  $rows
     * @return list<array{title: string, started: int, complete: int}>
     */
    private function lessonRows(LearningCourse $course, Collection $rows): array
    {
        return array_values(array_map(fn (array $lesson): array => [
            'title' => (string) $lesson['title'],
            'started' => $rows->filter(fn (array $row): bool => isset($row['lessons'][$lesson['key']]))->count(),
            'complete' => $rows->filter(fn (array $row): bool => ($row['lessons'][$lesson['key']]['complete'] ?? null) !== null)->count(),
        ], $this->progress->lessons($course)));
    }

    /**
     * Enrolled learners only. No names, notes, highlights or quiz responses.
     *
     * @param  Collection<int, LearnerRow>  $rows
     * @return list<array<string, mixed>>
     */
    private function learnerRows(LearningCourse $course, Collection $rows): array
    {
        // The array cast is applied at runtime; read it untyped so a replicated release snapshot also counts.
        $lessons = $course->getAttribute('lessons');
        $total = is_array($lessons) ? count($lessons) : 0;

        return array_values($rows->filter(fn (array $row): bool => $row['enroll'] !== null)->sortBy(fn (array $row) => $row['enroll'])->values()
            ->map(function (array $row, int $index) use ($total): array {
                $times = [$row['enroll'], $row['start'], $row['complete']];
                foreach ($row['lessons'] as $lesson) {
                    $times[] = $lesson['start'];
                    $times[] = $lesson['complete'];
                }
                $times = array_filter($times);

                return [
                    'code' => 'Learner '.str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT),
                    'status' => $row['complete'] ? 'Completed' : ($row['anyComplete'] ? 'Progressing' : ($row['start'] ? 'Started' : 'Enrolled')),
                    'enrolledAt' => self::date($row['enroll']),
                    'lessonsComplete' => count(array_filter($row['lessons'], fn (array $lesson): bool => $lesson['complete'] !== null)),
                    'lessonsTotal' => $total,
                    'lastMilestone' => $times ? self::date(max($times)) : null,
                ];
            })->all());
    }

    /**
     * @param  Collection<int, LearnerRow>  $rows
     * @return array<string, mixed>
     */
    private function feedback(LearningCourse $course, Collection $rows): array
    {
        $users = $rows->pluck('user')->all();
        $ratings = DB::table('learning_course_reviews')->where('course_id', $course->id)->whereIn('user_id', $users)->selectRaw('AVG(rating) AS average, COUNT(*) AS total')->first();

        return [
            'ratingAverage' => (int) $ratings->total > 0 ? round((float) $ratings->average, 1) : null,
            'ratingCount' => (int) $ratings->total,
            'likes' => DB::table('learning_course_recommendations')->where('course_id', $course->id)->whereIn('user_id', $users)->count(),
            // The platform does not record course-level helpful votes or issue reports yet.
            'helpfulYes' => 0, 'helpfulResponses' => 0, 'notHelpful' => 0, 'openIssues' => 0, 'reports' => [],
        ];
    }

    public static function date(?CarbonInterface $value): ?string
    {
        return $value?->copy()->setTimezone('Asia/Dhaka')->format('j M');
    }
}
