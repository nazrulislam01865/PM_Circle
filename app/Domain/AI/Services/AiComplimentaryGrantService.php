<?php

namespace App\Domain\AI\Services;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Non-billed calendar-month allowances for eligible members with an approved policy. */
final class AiComplimentaryGrantService
{
    public function __construct(
        private readonly AiCreditService $credits,
        private readonly AiAdminAccess $access,
    ) {}

    public function grantDueCycles(?int $onlyUserId = null): int
    {
        if (! config('pm-ai.enabled')
            || ! SetTemporaryMembership::honoursExistingGrants()) {
            return 0;
        }

        // Match the existing complimentary chat quota's Dhaka calendar-month window.
        $local = now('Asia/Dhaka');
        $month = $local->format('Y-m');
        $cycleEnd = $local->copy()->startOfMonth()->addMonthNoOverflow()->utc();
        $allowances = AiAllowancePolicy::currentPaid()
            ->filter(fn ($allowance) => (int) $allowance->monthly_credits > 0 && AiAllowancePolicy::complimentary($allowance));
        if ($allowances->isEmpty()) {
            return 0;
        }

        // Reuse the entitlement predicate and unique grant index. Skip existing grants
        // in the database, rather than loading every member or locking every wallet.
        $now = now('UTC');
        $members = CurrentMemberPlan::activeComplimentaryGrants($now)
            ->join('users', 'users.id', '=', 'temporary_memberships.user_id')
            ->whereIn('temporary_memberships.plan_code', $allowances->keys()->all())
            ->where('users.is_admin', false)->where('users.status', 'active')
            ->whereNotNull('users.email_verified_at')
            ->when($onlyUserId !== null, fn ($query) => $query->where('temporary_memberships.user_id', $onlyUserId))
            ->whereNotExists(CurrentMemberPlan::activePaidTerms($now)
                ->whereColumn('subscriptions.user_id', 'temporary_memberships.user_id')->selectRaw('1'))
            // The indexed user/source lookup avoids taking a member lock for every
            // already funded member on each scheduled scan or allowance sync.
            ->where(function ($query) use ($allowances, $month): void {
                foreach ($allowances as $plan => $allowance) {
                    $query->orWhere(function ($candidate) use ($plan, $allowance, $month): void {
                        $candidate->where('temporary_memberships.plan_code', $plan)
                            ->whereRaw("(SELECT COALESCE(SUM(g.total), 0) FROM ai_credit_grants g
                                WHERE g.user_id = temporary_memberships.user_id
                                AND g.source IN ('complimentary_cycle', 'admin_adjustment')
                                AND (g.source_ref = 'complimentary:' || CAST(temporary_memberships.user_id AS TEXT) || ?
                                    OR g.source_ref LIKE 'complimentary:' || CAST(temporary_memberships.user_id AS TEXT) || ?)) < ?",
                                [':'.$month, ':'.$month.':topup:%', (int) $allowance->monthly_credits]);
                    });
                }
            })
            ->select('temporary_memberships.user_id')
            ->lazyById(250, 'temporary_memberships.user_id', 'user_id');

        $count = 0;
        $notify = null;
        foreach ($members as $member) {
            $userId = (int) $member->user_id;
            // A higher allowance tops up only the difference in the same month.
            $reference = "complimentary:{$userId}:{$month}";
            if (DB::transaction(function () use ($userId, $allowances, $reference, $cycleEnd, &$notify): bool {
                // Serialize with other grant runs and temporary membership changes.
                $user = DB::table('users')->where('id', $userId)->where('is_admin', false)
                    ->where('status', 'active')->whereNotNull('email_verified_at')
                    ->lockForUpdate()->first(['id']);
                if (! $user || ! SetTemporaryMembership::honoursExistingGrants() || $cycleEnd->lte(now())) {
                    return false;
                }
                $membership = CurrentMemberPlan::activeComplimentaryGrants()
                    ->where('user_id', $userId)->whereIn('plan_code', $allowances->keys()->all())
                    ->first(['plan_code', 'ends_at']);
                $allowance = $membership ? $allowances->get($membership->plan_code) : null;
                if (! $membership || ! $allowance) {
                    return false;
                }
                // Leave existing paid-cycle issuance untouched even if a temporary term coexists.
                $hasPaidTerm = CurrentMemberPlan::activePaidTerms()->where('subscriptions.user_id', $userId)->exists();
                if ($hasPaidTerm) {
                    return false;
                }
                $expires = $cycleEnd->copy();
                if ($membership->ends_at !== null) {
                    $end = Carbon::parse($membership->ends_at, 'UTC')->utc();
                    if ($end->lt($expires)) {
                        $expires = $end;
                    }
                }
                if ($expires->lte(now())) {
                    return false;
                }
                $amount = (int) $allowance->monthly_credits;
                $created = $this->credits->ensureCycle($userId, 'complimentary_cycle', $reference, $amount, $expires, ['admin_adjustment']);
                if ($created) {
                    $grantId = DB::table('ai_credit_grants')->where('user_id', $userId)
                        ->where('source', 'complimentary_cycle')->where(fn ($q) => $q->where('source_ref', $reference)->orWhere('source_ref', 'like', $reference.':topup:%'))->latest('id')->value('id');
                    $this->access->audit(null, 'credits.complimentary_cycle', 'ai_credit_grants', (int) $grantId,
                        null, ['user_id' => $userId, 'plan' => $membership->plan_code, 'allowance_id' => $allowance->id,
                            'allowance_version' => $allowance->version, 'credits' => $amount,
                            'expires_at' => $expires->toISOString()],
                        'Monthly approved plan allowance for an eligible complimentary member.');
                    if ($notify ??= \App\Domain\Billing\Queries\MembershipSettings::enabled('notifications')) DB::afterCommit(static fn () =>
                        app(\App\Domain\Notifications\ActivityNotifier::class)->forMembership($userId, 'credit-grant:'.$grantId, 'Your membership AI allowance has been updated. Check Plan & Usage for your balance.'));
                }

                return $created;
            }, 3)) {
                $count++;
            }
        }

        return $count;
    }

}
