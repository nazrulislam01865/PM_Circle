<?php

namespace App\Domain\Learning\Queries;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Contracts\Pagination\Paginator;
use Illuminate\Support\Facades\DB;

/** Database-backed catalog, retaining existing routes and member enrollment keys. */
final class DemoCourseCatalog
{
    public function all(?User $user, ?int $limit = null, bool $includeTopicTags = false): array
    {
        if ($user === null && $limit !== null && ! $includeTopicTags) {
            return $this->guestPreview($limit);
        }

        $enrolled = $user ? DB::table('learning_demo_course_enrollments')
            ->where('user_id', $user->id)->pluck('course_slug')->flip() : collect();
        $saved = $user ? DB::table('learning_demo_course_saves')
            ->where('user_id', $user->id)->pluck('course_slug')->flip() : collect();

        return $this->catalogQuery($user)
            ->when($includeTopicTags, function (Builder $query): void {
                // Browse needs the count, never the restricted lesson bodies. Both
                // PostgreSQL (json column) and the SQLite test database support array length.
                $type = $query->getModel()->getConnection()->getDriverName() === 'sqlite' ? 'json_type' : 'json_typeof';
                $query->addSelect('learning_courses.presentation', 'learning_courses.objectives')->addSelect('learning_courses.created_at')
                    ->selectRaw("CASE WHEN {$type}(learning_courses.lessons) = 'array' THEN json_array_length(learning_courses.lessons) ELSE 0 END AS lesson_count");
            })
            ->when($limit !== null, fn ($query) => $query->limit($limit))->get()->map(fn (LearningCourse $course) => [
            ...$course->catalogData(),
            ...($includeTopicTags ? [
                'topicTags' => $course->presentationData()['tags'],
                'objectives' => $course->objectives ?? [],
                'lessonCount' => (int) $course->getAttribute('lesson_count'),
                // When the course joined the catalogue, for the newest and oldest order.
                'addedAt' => (int) $course->created_at?->getTimestamp(),
                'courseId' => (int) $course->id,
            ] : []),
            'learnerCount' => (int) $course->getAttribute('learner_count'),
            'enrolled' => $enrolled->has($course->slug),
            'saved' => $saved->has($course->slug),
        ])->all();
    }

    /** Select the preview first; aggregate only the selected course IDs and slugs. */
    private function guestPreview(int $limit): array
    {
        $selected = $this->listed(LearningCourse::query()->where('is_published', true))
            ->orderBy('sort_order')->orderBy('id')->limit($limit)
            ->select(['id', 'slug', 'title', 'summary', 'category', 'level', 'minutes', 'thumbnail', 'cover_path', 'access_tier', 'sort_order']);

        // Same scalar lesson count as Browse; do not select restricted lesson JSON.
        $type = $selected->getModel()->getConnection()->getDriverName() === 'sqlite' ? 'json_type' : 'json_typeof';
        $selected = $selected->selectRaw("CASE WHEN {$type}(learning_courses.lessons) = 'array' THEN json_array_length(learning_courses.lessons) ELSE 0 END AS lesson_count")
            ->toBase();

        // The CTE is reused by each aggregate in one statement/snapshot. The selected
        // query retains Eloquent's published and soft-delete scopes and bound values.
        // All numeric ratings count; moderation only controls review text visibility.
        $rows = $selected->getConnection()->select('WITH selected AS ('.$selected->toSql().') '.<<<'SQL'
            SELECT selected.*,
                COALESCE(learners.total, 0) AS learner_count,
                COALESCE(reviews.total, 0) AS public_review_count,
                reviews.rating AS public_rating,
                COALESCE(recommendations.total, 0) AS recommendations_count
            FROM selected
            LEFT JOIN (
                SELECT e.course_slug, COUNT(*) AS total
                FROM learning_demo_course_enrollments e
                INNER JOIN selected s ON s.slug = e.course_slug
                GROUP BY e.course_slug
            ) learners ON learners.course_slug = selected.slug
            LEFT JOIN (
                SELECT r.course_id, COUNT(*) AS total, AVG(r.rating) AS rating
                FROM learning_course_reviews r
                INNER JOIN selected s ON s.id = r.course_id
                GROUP BY r.course_id
            ) reviews ON reviews.course_id = selected.id
            LEFT JOIN (
                SELECT r.course_id, COUNT(*) AS total
                FROM learning_course_recommendations r
                INNER JOIN selected s ON s.id = r.course_id
                GROUP BY r.course_id
            ) recommendations ON recommendations.course_id = selected.id
            ORDER BY selected.sort_order, selected.id
            SQL, $selected->getBindings());

        return LearningCourse::hydrate($rows)->map(static fn (LearningCourse $course): array => [
            ...$course->catalogData(),
            'lessonCount' => (int) $course->getAttribute('lesson_count'),
            'learnerCount' => (int) $course->getAttribute('learner_count'),
            'enrolled' => false,
            'saved' => false,
        ])->all();
    }

    public function savedFor(User $user, string $tier, CourseLessonProgress $progress): Paginator
    {
        $query = $this->catalogQuery()
            ->join('learning_demo_course_saves as member_saves', function ($join) use ($user): void {
                $join->on('member_saves.course_slug', '=', 'learning_courses.slug')->where('member_saves.user_id', $user->id);
            });

        // Count catalogue lessons without transferring restricted lesson bodies into the card payload.
        $length = match ($query->getModel()->getConnection()->getDriverName()) {
            'pgsql' => "CASE WHEN json_typeof(learning_courses.lessons::json) = 'array' THEN json_array_length(learning_courses.lessons::json) ELSE 0 END",
            'mysql', 'mariadb' => "CASE WHEN JSON_TYPE(learning_courses.lessons) = 'ARRAY' THEN JSON_LENGTH(learning_courses.lessons) ELSE 0 END",
            default => "CASE WHEN json_type(learning_courses.lessons) = 'array' THEN json_array_length(learning_courses.lessons) ELSE 0 END",
        };
        $page = $query->selectRaw("$length AS lesson_count")
            ->reorder('member_saves.created_at', 'desc')->orderByDesc('member_saves.id')->simplePaginate(12);
        $enrolled = collect($progress->enrolledCourses($user, $tier, $page->getCollection()->pluck('slug')->all()))->keyBy('slug');

        return $page->through(function (LearningCourse $course) use ($enrolled): array {
            $memberCourse = $enrolled->get($course->slug);
            return [
                ...$course->catalogData(),
                'lessonCount' => (int) $course->getAttribute('lesson_count'),
                'learnerCount' => (int) $course->getAttribute('learner_count'),
                'enrolled' => $memberCourse !== null,
                'saved' => true,
                'progress' => $memberCourse ? array_intersect_key($memberCourse, array_flip(['percent', 'completed', 'total', 'next', 'eligible', 'news', 'reason'])) : null,
            ];
        });
    }

    /** Archived courses are listed only for the learners already enrolled in them. */
    private function listed(Builder $query, ?User $user = null): Builder
    {
        return $query->when(LearningCourse::supportsArchive(), fn (Builder $query) => $query->where(fn (Builder $query) => $query
            ->whereNull('learning_courses.archived_at')
            ->when($user !== null, fn (Builder $query) => $query->orWhereIn('learning_courses.slug',
                DB::table('learning_demo_course_enrollments')->where('user_id', $user->id)->select('course_slug')))));
    }

    private function catalogQuery(?User $user = null): Builder
    {
        // Aggregate enrollments once in the catalog query; never fetch learner identities.
        $learnerCounts = DB::table('learning_demo_course_enrollments')
            ->select('course_slug')->selectRaw('COUNT(*) AS learner_count')->groupBy('course_slug');

        return $this->listed(LearningCourse::query()->where('is_published', true), $user)
            ->leftJoinSub($learnerCounts, 'catalog_learners', 'catalog_learners.course_slug', '=', 'learning_courses.slug')
            ->orderBy('learning_courses.sort_order')->orderBy('learning_courses.id')
            ->select(['learning_courses.id', 'learning_courses.slug', 'learning_courses.title', 'learning_courses.summary', 'learning_courses.category', 'learning_courses.level', 'learning_courses.minutes', 'learning_courses.thumbnail', 'learning_courses.cover_path', 'learning_courses.access_tier'])
            ->selectRaw('COALESCE(catalog_learners.learner_count, 0) AS learner_count')
            ->withCount('reviews as public_review_count')
            ->withAvg('reviews as public_rating', 'rating')
            ->withCount('recommendations');
    }

    /** Minimal lookup for enrollment and bookmarks, without loading course content. */
    public function accessTier(string $slug): ?string
    {
        return $this->listed(LearningCourse::query()->where('slug', $slug)
            ->where('is_published', true))->value('access_tier');
    }

    public function publishedId(string $slug): ?int
    {
        return LearningCourse::query()->where('slug', $slug)->where('is_published', true)->value('id');
    }

    public function find(string $slug): ?array
    {
        $course = $this->findPublished($slug);

        return $course ? $this->detailData($course) : null;
    }

    public function findPublished(string $slug, bool $withReviews = false, ?int $viewerId = null): ?LearningCourse
    {
        $query = LearningCourse::query()->where('slug', $slug)->where('is_published', true);
        if ($withReviews) {
            $query->withCount('reviews as public_review_count')
                ->withAvg('reviews as public_rating', 'rating')
                ->withCount('recommendations');
            if ($viewerId !== null) {
                $query->withExists(['recommendations as viewer_recommended' => fn ($query) => $query->where('users.id', $viewerId)]);
            }
        }
        return $query->first();
    }

    public function detailData(LearningCourse $course): array
    {
        return [
            ...$course->catalogData(),
            'overview' => $course->overview,
            'certificateEnabled' => $course->certificate_enabled,
            'presentation' => $course->presentationData(),
            'objectives' => $course->objectives ?? [],
            'outline' => $course->outline ?? [],
            'lessons' => $course->lessons ?? [],
        ];
    }
}
