<?php

namespace App\Domain\AI\Services;

use App\Models\User;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use Illuminate\Support\Facades\DB;

/** One entry point for member credit issuance, shared by all paid AI features. */
final class AiMemberAllowance
{
    public function sync(User $user): void
    {
        if (! config('pm-ai.enabled') || $user->is_admin || $user->status !== 'active' || ! $user->email_verified_at) return;
        $plan = app(CurrentMemberPlan::class)->details($user);
        if ($plan['code'] === 'free') {
            // Previously issued starter credits never renew or top up. Avoid a policy read for these members.
            $starter = fn () => DB::table('ai_credit_grants')->where('user_id', $user->id)
                ->where('source', 'free_starter')->where('source_ref', 'membership:free:starter');
            if (! $starter()->exists()) {
                $amount = AiAllowancePolicy::freeAmount(AiAllowancePolicy::current(['free']));
                if ($amount > 0) {
                    DB::transaction(function () use ($user, $starter, $amount): void {
                        DB::table('users')->where('id', $user->id)->lockForUpdate()->first(['id']);
                        if (! $starter()->exists()) {
                            app(AiCreditService::class)->grant((int) $user->id, 'free_starter', 'membership:free:starter', $amount);
                        }
                    });
                }
            }
            return;
        }
        if (! in_array($plan['code'], ['plus', 'pro'], true)) return;
        // Paid terms take precedence for issuance (complimentary grants also exclude paid terms).
        app(AiSubscriptionGrantService::class)->grantDueCycles((int) $user->id);
        if ($plan['source'] === 'complimentary') app(AiComplimentaryGrantService::class)->grantDueCycles((int) $user->id);
    }
}
