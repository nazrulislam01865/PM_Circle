<?php

namespace App\Domain\AI\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

final class AiAdminAccess
{
    /** Permissions inherited from the existing administrator role. */
    private const ROLE_PERMISSIONS = [
        'ai.view_workspace', 'ai.manage_features', 'ai.manage_editorial', 'ai.manage_packages',
        'ai.view_reports', 'ai.manage_quotas', 'ai.manage_credits', 'ai.manage_prompts', 'ai.manage_prices',
    ];

    public function allows(User $actor, string $permission): bool
    {
        if ($actor->is_admin !== true || $actor->status !== 'active' || $actor->email_verified_at === null) {
            return false;
        }

        if (in_array($permission, self::ROLE_PERMISSIONS, true)) {
            return true;
        }

        // Unrelated granular privileges retain their existing authorization policy.
        return DB::table('ai_admin_permissions')
            ->where('user_id', $actor->id)->where('permission', $permission)->exists();
    }

    public function authorize(User $actor, string $permission): void
    {
        abort_unless($this->allows($actor, $permission), 403,
            'Only active, verified administrators with the required access may perform this action.');
    }

    public function audit(?int $actorId, string $action, string $subject, int $id,
        ?array $before, ?array $after, string $reason): void
    {
        DB::table('ai_audit_events')->insert([
            'actor_id' => $actorId, 'action' => $action, 'subject_type' => $subject,
            'subject_id' => $id,
            'before_hash' => $before ? hash('sha256', json_encode($before, JSON_THROW_ON_ERROR)) : null,
            'after_hash' => $after ? hash('sha256', json_encode($after, JSON_THROW_ON_ERROR)) : null,
            'reason' => $reason, 'created_at' => now(),
        ]);
    }
}
