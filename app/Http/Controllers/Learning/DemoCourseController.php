<?php

namespace App\Http\Controllers\Learning;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Learning\AiCourses\CourseViews;
use App\Domain\Learning\Queries\CourseCertificateData;
use App\Domain\Learning\Queries\DemoCourseCatalog;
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
        $writtenReviews = $courseModel->public_review_count
            ? $courseModel->reviews()->where('is_published', true)->where('body', '<>', '')
                ->join('users', 'users.id', '=', 'learning_course_reviews.user_id')
                ->orderByDesc('learning_course_reviews.updated_at')->orderByDesc('learning_course_reviews.id')->limit(11)
                ->get(['learning_course_reviews.id', 'learning_course_reviews.rating', 'learning_course_reviews.body', 'learning_course_reviews.created_at', 'users.name as reviewer_name'])
            : collect();

        $completion = $canRead ? $progress->summary(
            $progress->lessons($courseModel), $progress->records($member, $courseModel->id), false
        ) : null;

        return Inertia::render('learning/CourseShow', [
            'catalogSettings' => fn () => app(CatalogSettings::class)->get(),
            'certificate' => $certificate ? CourseCertificateData::fromRecord($certificate) : null,
            'course' => [
                ...collect($record)->except('lessons')->all(),
                'lessons' => collect($record['lessons'])->map(fn ($lesson) => [
                    'title' => $lesson['title'],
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
            'reviews' => $writtenReviews->take(10)->map(function ($review) {
                $initials = collect(preg_split('/\s+/u', trim((string) $review->reviewer_name), -1, PREG_SPLIT_NO_EMPTY) ?: [])
                    ->take(2)->map(fn ($part) => mb_strtoupper(mb_substr($part, 0, 1)))->implode('');

                return [
                    'id' => $review->id, 'rating' => $review->rating, 'body' => $review->body,
                    'initials' => $initials ?: 'L', 'reviewedOn' => $review->created_at?->toDateString(),
                ];
            })->values()->all(),
            'hasMoreReviews' => $writtenReviews->count() > 10,
            'ownReview' => $ownReview ? [...$ownReview->toArray(), 'comments' => ReviewComments::items($ownReview->comments, $ownReview->body)] : null,
            'nextLesson' => $completion['next'] ?? 1,
            'completion' => $completion ? array_intersect_key($completion, array_flip(['total', 'completed', 'percent'])) : null,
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
        // Serialize admission with archive/delete for this slug; do not enroll against a stale read.
        $inserted = DB::transaction(function () use ($request, $course, $plans) {
            $record = \App\Models\LearningCourse::query()->where('slug', $course)->where('is_published', true)
                ->sharedLock()->firstOrFail(['id', 'access_tier']);
            abort_unless(MemberFeatureAccess::allowsCourse($plans->code($request->user()), $record->access_tier), 403);
            return DB::table('learning_demo_course_enrollments')->insertOrIgnore([
                'user_id' => $request->user()->id, 'course_slug' => $course, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }, 3);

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
}
