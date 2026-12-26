<?php

namespace App\Domain\Learning\AiCourses;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** First course-page view per member for Course Analytics. Recording is optional and must never break the learner page. */
final class CourseViews
{
    public static function record(Request $request, int $courseId): void
    {
        $user = $request->user();
        if (! $user || $user->is_admin || $user->status !== 'active' || (int) $user->onboarding_step < 3
            || ! $request->isMethod('GET') || $request->headers->has('X-Inertia-Partial-Data')
            || str_contains(strtolower($request->header('Purpose', '').' '.$request->header('Sec-Purpose', '')), 'prefetch')) {
            return;
        }
        try {
            DB::table('learning_course_views')->insertOrIgnore(['user_id' => $user->id, 'course_id' => $courseId, 'first_viewed_at' => now()]);
        } catch (\Throwable $exception) {
            report($exception);
        }
    }
}
