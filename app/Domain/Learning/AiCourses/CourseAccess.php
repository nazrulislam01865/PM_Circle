<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\User;
use App\Support\Admin\StaffAccess;

/** Role variants for the AI course screens. Routes enforce the same permissions server-side. */
final class CourseAccess
{
    public static function publishEnabled(): bool
    {
        return (bool) config('pmwaypoint.ai_courses_publish', false);
    }

    public static function canEdit(?User $user, ?AiCourseDraft $draft = null): bool
    {
        if (StaffAccess::allows($user, 'courses.edit_all')) {
            return true;
        }
        if (! StaffAccess::allows($user, 'courses.edit_own')) {
            return false;
        }

        return $draft === null || ($draft->created_by !== null && (int) $draft->created_by === (int) $user?->id);
    }

    /** @return array{canCreate: bool, canEdit: bool, canReview: bool, canPublish: bool, isAdminView: bool, publishEnabled: bool} */
    public static function permissions(?User $user, ?AiCourseDraft $draft = null): array
    {
        $create = StaffAccess::allows($user, 'courses.create');
        $review = StaffAccess::allows($user, 'courses.publish');

        return [
            'canCreate' => $create,
            'canEdit' => self::canEdit($user, $draft),
            'canReview' => $review,
            'canPublish' => $review && self::publishEnabled(),
            'isAdminView' => $create,
            'publishEnabled' => self::publishEnabled(),
        ];
    }
}
