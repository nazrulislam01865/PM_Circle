<?php

namespace App\Http\Controllers\Learning;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Http\Controllers\Controller;
use App\Models\LearningCourse;
use App\Services\Learning\CourseAccess;
use App\Services\Learning\ReviewComments;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

final class CourseReviewController extends Controller
{
    public function store(Request $request, string $course, CourseAccess $access, CurrentMemberPlan $plans): RedirectResponse
    {
        $record = LearningCourse::query()->where('slug', $course)->visibleToLearner($request->user()?->id)->firstOrFail();
        $access->ensureEnrolled($request, $record, $plans);
        $data = $request->validate(ReviewComments::rules());
        app(ReviewComments::class)->write('learning_course_reviews', [
            'course_id' => $record->id, 'user_id' => $request->user()->id,
        ], $data, ['is_published' => true]);

        return back()->with('status', 'Review saved.');
    }

    public function destroy(Request $request, string $course, CourseAccess $access, CurrentMemberPlan $plans): RedirectResponse
    {
        $record = LearningCourse::query()->where('slug', $course)->visibleToLearner($request->user()?->id)->firstOrFail();
        $access->ensureEnrolled($request, $record, $plans);
        $record->reviews()->where('user_id', $request->user()->id)->delete();

        return back()->with('status', 'Review deleted.');
    }
}
