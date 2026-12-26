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
                        $locked = User::query()->whereKey($user->id)->lockForUpdate()->first(['id', 'status', 'is_admin', 'email_verified_at']);
                        if (! $locked || $locked->is_admin || $locked->status !== 'active' || ! $locked->email_verified_at
                            || app(CurrentMemberPlan::class)->fresh($locked)['code'] !== 'free') return;
                        if (! $starter()->exists()) {
                            app(AiCreditService::class)->grant((int) $user->id, 'free_starter', 'membership:free:starter', $amount);
                        }
                    });
                }
            }
            return;
        }
        if (! app(\App\Domain\Billing\Queries\MembershipCatalog::class)->recognizes($plan['code'])) return;
        // Paid terms take precedence for issuance (complimentary grants also exclude paid terms).
        if ($plan['source'] === 'subscription') {
            app(AiSubscriptionGrantService::class)->grantDueCycles((int) $user->id);
        } elseif ($plan['source'] === 'complimentary') {
            app(AiComplimentaryGrantService::class)->grantDueCycles((int) $user->id);
        }
    }
}
