<?php

namespace App\Http\Controllers\Learning;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Learning\AiCourses\CourseViews;
use App\Domain\Learning\Queries\CourseCertificateData;
use App\Domain\Learning\Queries\DemoCourseCatalog;
use App\Domain\Learning\Versions\CourseNews;
use App\Domain\Notifications\ActivityNotifier;
use App\Domain\Notifications\ActivityPreferences;
use App\Http\Controllers\Controller;
use App\Models\LearningCourseQuestion;
use App\Models\LearningCourseResource;
use App\Services\Learning\CatalogSettings;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\ReviewComments;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

final class DemoCourseController extends Controller
{
    public function show(Request $request, string $course, DemoCourseCatalog $catalog, CurrentMemberPlan $plans, CourseLessonProgress $progress): Response
    {
        $member = $request->user();
        $joined = $member && ! $member->is_admin && $member->status === 'active' && (int) $member->onboarding_step >= 3 && $member->hasVerifiedEmail();
        $courseModel = $catalog->findPublished($course, true, $joined ? $member->id : null);
        abort_unless($courseModel, 404);
        CourseViews::record($request, $courseModel->id);
        $record = $catalog->detailData($courseModel);
        $tier = $joined ? $plans->code($member) : 'free';
        $eligible = MemberFeatureAccess::allowsCourse($tier, $record['accessTier']);
        $enrolled = $joined && DB::table('learning_demo_course_enrollments')
            ->where('user_id', $member->id)->where('course_slug', $course)->exists();
        abort_if($courseModel->isArchived() && ! $enrolled && ! $member?->is_admin, 404);
        // Lesson scenarios are already offered as lesson practice, so the Practice tab does not list them twice.
        $scenarios = collect($record['lessons'])->map(fn ($lesson) => trim((string) ($lesson['practice_scenario']['question'] ?? '')))->filter()->flip();
        $record['presentation']['practice_examples'] = array_values(array_filter($record['presentation']['practice_examples'] ?? [],
            fn (array $example): bool => ! $scenarios->has(trim((string) ($example['question'] ?? '')))));
        $saved = $joined && DB::table('learning_demo_course_saves')
            ->where('user_id', $member->id)->where('course_slug', $course)->exists();

        $counts = $courseModel->practice_enabled
            ? LearningCourseQuestion::query()->where('course_id', $courseModel->id)
                ->where('is_published', true)->selectRaw('section_title, topic_title, COUNT(*) AS total')
                ->groupBy('section_title', 'topic_title')->get()->groupBy('section_title')
            : collect();
        $canRead = $joined && $enrolled && $eligible;
        $lessonTitles = $canRead ? collect($record['lessons'])->filter(fn ($lesson) => ! empty($lesson['uid']))->pluck('title', 'uid') : collect();
        $resources = $canRead ? LearningCourseResource::query()->where('course_id', $courseModel->id)
            ->where('is_published', true)->where(function ($query) {
                $query->where(fn ($link) => $link->where('kind', 'link')->whereNotNull('url')->where('url', '<>', ''))
                    ->orWhere(fn ($file) => $file->where('kind', 'file')->whereNotNull('file_path')->where('file_path', '<>', ''));
            })->orderBy('section_title')->orderBy('title')
            ->get(['id', 'title', 'section_title', 'lesson_uid', 'description', 'kind', 'original_name'])
            ->filter(fn ($resource) => ModuleAccess::enabled($tier, 'course_pdf') || $resource->kind !== 'file' || strtolower(pathinfo($resource->original_name ?? '', PATHINFO_EXTENSION)) !== 'pdf')->values()
            ->map(fn ($resource) => [
                'id' => $resource->id, 'title' => $resource->title,
                'section' => $resource->section_title, 'lessonTitle' => $resource->lesson_uid ? $lessonTitles->get($resource->lesson_uid) : null, 'description' => $resource->description,
                'kind' => $resource->kind,
            ])->all() : [];
        $practice = [
            'enabled' => $courseModel->practice_enabled,
            'questionCount' => $courseModel->practice_question_count,
            'durationMinutes' => $courseModel->practice_duration_minutes,
            'available' => (int) $counts->flatten(1)->sum('total'),
            'sections' => collect($courseModel->outline ?? [])->map(fn ($section) => [
                'title' => $section['title'],
                'available' => (int) ($counts[$section['title']] ?? collect())->sum('total'),
                'topics' => collect($section['topics'] ?? [])->map(fn ($topic) => [
                    'title' => $topic,
                    'available' => (int) ($counts[$section['title']] ?? collect())
                        ->where('topic_title', $topic)->sum('total'),
                ])->all(),
            ])->all(),
        ];

        $certificate = $enrolled ? DB::table('learning_course_certificates')
            ->where('user_id', $member->id)->where('course_id', $courseModel->id)
            ->first(['reference', 'member_name', 'course_title', 'issued_at']) : null;

        $ownReview = $canRead ? $courseModel->reviews()->where('user_id', $member->id)->first(['id', 'rating', 'body', 'is_published', 'comments']) : null;

        $ratingDistribution = $courseModel->public_review_count
            ? $courseModel->reviews()->selectRaw('rating, COUNT(*) AS total')->groupBy('rating')->pluck('total', 'rating')
            : collect();
        // All sent together so the page can filter and sort them exactly; it shows ten at a time.
        $reviewLimit = 200;
        $writtenReviews = $courseModel->public_review_count
            ? $courseModel->reviews()->where('is_published', true)->where('body', '<>', '')
                ->join('users', 'users.id', '=', 'learning_course_reviews.user_id')
                ->orderByDesc('learning_course_reviews.updated_at')->orderByDesc('learning_course_reviews.id')->limit($reviewLimit + 1)
                ->get(['learning_course_reviews.id', 'learning_course_reviews.user_id', 'learning_course_reviews.rating', 'learning_course_reviews.body', 'learning_course_reviews.created_at', 'users.name as reviewer_name'])
            : collect();

        $completedBy = DB::table('learning_course_completions')->where('course_id', $courseModel->id)
            ->whereIn('user_id', $writtenReviews->pluck('user_id'))->pluck('user_id')->flip();

        $news = $canRead ? CourseNews::forCourse($member, $courseModel) : null;
        $completion = $canRead ? $progress->summary(
            $courseLessons = $progress->lessons($courseModel), $progress->records($member, $courseModel->id), false
        ) : null;
        if ($completion) {
            $completion['reason'] = CourseNews::progressReasons($member, collect([$courseModel]), collect([$courseModel->id => $progress->records($member, $courseModel->id)]))[$courseModel->id] ?? null;
        }
        if ($news) {
            $completion['lessons'] = CourseNews::decorate($completion['lessons'], $courseLessons, $news['badges']);
        }

        $reviewExtras = \App\Domain\Community\Queries\ReviewThreads::load($writtenReviews->take($reviewLimit), $member);

        return Inertia::render('learning/CourseShow', [
            'news' => $news['latest'] ?? null,
            'staffReturn' => app(\App\Services\Learning\CourseAccess::class)->staffReturn($member, $courseModel),
            'catalogSettings' => fn () => app(CatalogSettings::class)->get(),
            'certificate' => $certificate ? CourseCertificateData::fromRecord($certificate) : null,
            'course' => [
                ...collect($record)->except('lessons')->all(),
                'lessons' => collect($record['lessons'])->values()->map(fn ($lesson, $index) => [
                    'badge' => $completion['lessons'][$index]['badge'] ?? null,
                    'title' => $lesson['title'],
                    'minutes' => $this->lessonMinutes($lesson),
                    'sectionTitle' => $lesson['section_title'] ?? null, 'topicTitle' => $lesson['topic_title'] ?? null,
                    'hasVideo' => ! empty($lesson['video_url']),
                    'hasPracticeScenario' => ! empty($lesson['practice_scenario']['question']) && ! empty($lesson['practice_scenario']['answer']),
                    // Server-side gate: no lesson body leaks before enrollment or after a downgrade.
                    'body' => $joined && $enrolled && $eligible ? $lesson['body'] : null,
                    'reading_formatted' => (bool) ($lesson['reading_formatted'] ?? false),
                ])->all(),
            ],
            'isMember' => (bool) $joined,
            'isAuthenticated' => (bool) $member,
            'eligible' => $eligible,
            'enrolled' => (bool) $enrolled,
            'saved' => (bool) $saved,
            'recommendCount' => (int) $courseModel->recommendations_count,
            'recommended' => (bool) $courseModel->viewer_recommended,
            'memberTier' => $tier,
            'practice' => $practice,
            'resources' => $resources,
            'ratingDistribution' => array_map(fn ($rating) => (int) $ratingDistribution->get($rating, 0), range(1, 5)),
            'reviews' => $writtenReviews->take($reviewLimit)->map(function ($review) use ($reviewExtras, $completedBy) {
                $initials = collect(preg_split('/\s+/u', trim((string) $review->reviewer_name), -1, PREG_SPLIT_NO_EMPTY) ?: [])
                    ->take(2)->map(fn ($part) => mb_strtoupper(mb_substr($part, 0, 1)))->implode('');

                return [
                    'id' => $review->id, 'rating' => $review->rating, 'body' => $review->body,
                    'initials' => $initials ?: 'L', 'completed' => $completedBy->has($review->user_id), 'reviewedOn' => $review->created_at?->toDateString(),
                    ...$reviewExtras->of($review->id, (int) $review->user_id),
                ];
            })->values()->all(),
            'writtenReviewCount' => $courseModel->public_review_count
                ? $courseModel->reviews()->where('is_published', true)->where('body', '<>', '')->count() : 0,
            'hasMoreReviews' => $writtenReviews->count() > $reviewLimit,
            'ownReview' => $ownReview ? [...$ownReview->toArray(), 'comments' => ReviewComments::items($ownReview->comments, $ownReview->body)] : null,
            'nextLesson' => $completion['next'] ?? 1,
            'completion' => $completion ? array_intersect_key($completion, array_flip(['total', 'completed', 'percent', 'reason'])) : null,
        ]);
    }

    public function saved(Request $request, DemoCourseCatalog $catalog, CurrentMemberPlan $plans, CourseLessonProgress $progress): Response
    {
        return Inertia::render('learning/SavedCourses', [
            'courses' => $catalog->savedFor($request->user(), $plans->code($request->user()), $progress),
        ]);
    }

    public function enroll(Request $request, string $course, DemoCourseCatalog $catalog, CurrentMemberPlan $plans): RedirectResponse
    {
        $accessTier = $catalog->accessTier($course);
        abort_unless($accessTier, 404);

        // Paid-labelled courses carry no separate charge for active Plus/Pro subscribers.
        abort_unless(MemberFeatureAccess::allowsCourse($plans->code($request->user()), $accessTier), 403);
        $inserted = DB::table('learning_demo_course_enrollments')->insertOrIgnore([
            'user_id' => $request->user()->id,
            'course_slug' => $course,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        if ($inserted && ActivityPreferences::topicEnabled($request->user()->account_preferences ?? [], 'learnNotify')) {
            $userId = $request->user()->id;
            DB::afterCommit(static fn () => app(ActivityNotifier::class)->forCourseEnrollment($userId, $course));
        }

        return redirect()->route($request->routeIs('dashboard.learning.courses.enroll') ? 'dashboard.learning.courses.show' : 'learning.courses.show', $course);
    }

    public function save(Request $request, string $course, DemoCourseCatalog $catalog): RedirectResponse
    {
        abort_unless($catalog->accessTier($course), 404);
        DB::table('learning_demo_course_saves')->insertOrIgnore([
            'user_id' => $request->user()->id,
            'course_slug' => $course,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return back();
    }

    public function recommend(Request $request, string $course, DemoCourseCatalog $catalog): RedirectResponse
    {
        $data = $request->validate(['recommended' => ['required', 'boolean']]);
        $courseId = $catalog->publishedId($course);
        abort_unless($courseId, 404);

        $identity = ['course_id' => $courseId, 'user_id' => $request->user()->id];
        if ($data['recommended']) {
            DB::table('learning_course_recommendations')->insertOrIgnore([...$identity, 'created_at' => now()]);
        } else {
            DB::table('learning_course_recommendations')->where($identity)->delete();
        }

        return back();
    }

    public function unsave(Request $request, string $course, DemoCourseCatalog $catalog): RedirectResponse
    {
        abort_unless($catalog->accessTier($course), 404);
        DB::table('learning_demo_course_saves')->where('user_id', $request->user()->id)
            ->where('course_slug', $course)->delete();

        return back();
    }

    /** Reading time (estimated from the text when the author left it blank) plus video length. */
    private function lessonMinutes(array $lesson): ?int
    {
        $words = count(preg_split('/\s+/u', trim((string) ($lesson['body'] ?? '')), -1, PREG_SPLIT_NO_EMPTY) ?: []);
        $reading = (int) ($lesson['read_minutes'] ?? ($words ? max(1, (int) ceil($words / 200)) : 0));

        return $reading + (int) ceil((int) ($lesson['video_seconds'] ?? 0) / 60) ?: null;
    }
}
