<?php

namespace App\Domain\AI\Services;

use App\Models\User;
use App\Domain\Billing\Queries\CurrentMemberPlan;

/** One entry point for member credit issuance, shared by all paid AI features. */
final class AiMemberAllowance
{
    public function sync(User $user): void
    {
        if (! config('pm-ai.enabled') || $user->is_admin || $user->status !== 'active' || ! $user->email_verified_at) return;
        $plan = app(CurrentMemberPlan::class)->details($user);
        if (! in_array($plan['code'], ['plus', 'pro'], true)) return;
        // Paid terms take precedence for issuance (complimentary grants also exclude paid terms).
        app(AiSubscriptionGrantService::class)->grantDueCycles((int) $user->id);
        if ($plan['source'] === 'complimentary') app(AiComplimentaryGrantService::class)->grantDueCycles((int) $user->id);
    }
}
