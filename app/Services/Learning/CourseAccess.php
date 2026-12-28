<?php

namespace App\Services\Learning;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\LearningCourse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class CourseAccess
{
    public function canRead(Request $request, LearningCourse $course, CurrentMemberPlan $plans): bool
    {
        return $this->canReadMember($request->user(), $course, $plans);
    }

    public function canReadMember(?\App\Models\User $user, LearningCourse $course, CurrentMemberPlan $plans): bool
    {
        if (! $course->is_published || $course->access_tier === null || ! $user || $user->is_admin || $user->status !== 'active' || $user->onboarding_step < 3 || ! $user->hasVerifiedEmail()) {
            return false;
        }
        if (! \App\Domain\Billing\Queries\MemberFeatureAccess::allowsCourse($plans->code($user), $course->access_tier)) {
            return false;
        }
        return DB::table('learning_demo_course_enrollments')->where('user_id', $user->id)
            ->where('course_slug', $course->slug)->exists();
    }

    /**
     * A signed-in member may read the first lesson of any published course before enrolling.
     * Progress, notes, downloads, comments and later lessons still need canRead().
     */
    /** Staff who can view courses read every published lesson, as a preview that saves nothing. */
    public function isStaffPreviewer(?\App\Models\User $user): bool
    {
        return (bool) $user?->is_admin && $user->status === 'active'
            && \App\Support\Admin\StaffAccess::allows($user, 'courses.view');
    }

    /** Where staff go back to from the learner pages: the AI course workspace, the course editor or the course list. */
    public function staffReturn(?\App\Models\User $user, LearningCourse $course): ?string
    {
        if (! $this->isStaffPreviewer($user)) {
            return null;
        }
        $draft = \App\Models\AiCourseDraft::query()->where('learning_course_id', $course->id)->latest('id')->value('id');
        [$name, $parameters] = match (true) {
            $draft !== null => ['admin.ai-courses.workspace', ['draft' => $draft]],
            \App\Support\Admin\StaffAccess::allows($user, 'courses.edit_all') => ['admin.learning-courses.edit', ['course' => $course->id]],
            default => ['admin.learning-courses.index', []],
        };

        return \App\Support\ApplicationPath::canonical(route($name, $parameters, false));
    }

    public function canPreview(?\App\Models\User $user, LearningCourse $course, int $lesson): bool
    {
        if ($this->isStaffPreviewer($user)) {
            return $lesson >= 1 && $course->is_published;
        }

        return $lesson === 1 && $course->is_published && $course->access_tier !== null && $user && ! $user->is_admin
            && $user->status === 'active' && $user->onboarding_step >= 3 && $user->hasVerifiedEmail();
    }

    public function ensureEnrolled(Request $request, LearningCourse $course, CurrentMemberPlan $plans): void
    {
        abort_unless($this->canRead($request, $course, $plans), 403);
    }
}
