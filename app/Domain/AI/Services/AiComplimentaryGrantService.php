<?php

namespace App\Domain\AI\Services;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Non-billed calendar-month allowances for eligible Plus and Pro members. */
final class AiComplimentaryGrantService
{
    public function __construct(
        private readonly AiCreditService $credits,
        private readonly AiAdminAccess $access,
    ) {}

    public function grantDueCycles(?int $onlyUserId = null): int
    {
        if (! config('pm-ai.enabled') || ! config('pm-ai.allow_demo_credit_grants')
            || ! SetTemporaryMembership::enabled()) {
            return 0;
        }

        // Match the existing complimentary chat quota's Dhaka calendar-month window.
        $local = now('Asia/Dhaka');
        $month = $local->format('Y-m');
        $cycleEnd = $local->copy()->startOfMonth()->addMonthNoOverflow()->utc();
        $allowances = DB::table('ai_plan_allowances')
            ->whereIn('plan_code', ['plus', 'pro'])
            ->where('active_from_utc', '<=', now())
            ->orderByDesc('active_from_utc')->orderByDesc('version')
            ->get()->unique('plan_code')->keyBy('plan_code')
            ->filter(fn ($allowance) => (int) $allowance->monthly_credits > 0);
        if ($allowances->isEmpty()) {
            return 0;
        }

        // Reuse the entitlement predicate and unique grant index. Skip existing grants
        // in the database, rather than loading every member or locking every wallet.
        $members = CurrentMemberPlan::activeComplimentaryGrants()
            ->join('users', 'users.id', '=', 'temporary_memberships.user_id')
            ->whereIn('temporary_memberships.plan_code', $allowances->keys()->all())
            ->where('users.is_admin', false)->where('users.status', 'active')
            ->whereNotNull('users.email_verified_at')
            ->when($onlyUserId !== null, fn ($query) => $query->where('temporary_memberships.user_id', $onlyUserId))
            ->whereNotExists(function ($query) use ($month): void {
                $query->selectRaw('1')->from('ai_credit_grants as g')
                    ->whereColumn('g.user_id', 'temporary_memberships.user_id')
                    ->whereIn('g.source', ['complimentary_cycle', 'admin_adjustment'])
                    ->whereRaw("g.source_ref = ('complimentary:' || CAST(temporary_memberships.user_id AS TEXT) || ?)", [':'.$month]);
            })
            ->whereNotExists(function ($query): void {
                $query->selectRaw('1')->from('subscriptions as s')
                    ->whereColumn('s.user_id', 'temporary_memberships.user_id')
                    ->whereIn('s.status', ['active', 'cancel_at_term_end'])
                    ->where('s.starts_at', '<=', now())->where('s.ends_at', '>', now());
            })
            ->select('temporary_memberships.user_id')
            ->lazyById(250, 'temporary_memberships.user_id', 'user_id');

        $count = 0;
        foreach ($members as $member) {
            $userId = (int) $member->user_id;
            // A plan or allowance change does not create another grant in this month.
            $reference = "complimentary:{$userId}:{$month}";
            if (DB::transaction(function () use ($userId, $allowances, $reference, $cycleEnd): bool {
                // Serialize with other grant runs and temporary membership changes.
                $user = DB::table('users')->where('id', $userId)->where('is_admin', false)
                    ->where('status', 'active')->whereNotNull('email_verified_at')
                    ->lockForUpdate()->first(['id']);
                if (! $user || $this->alreadyGranted($userId, $reference) || $cycleEnd->lte(now())) {
                    return false;
                }
                $membership = CurrentMemberPlan::activeComplimentaryGrants()
                    ->where('user_id', $userId)->whereIn('plan_code', ['plus', 'pro'])
                    ->first(['plan_code', 'ends_at']);
                $allowance = $membership ? $allowances->get($membership->plan_code) : null;
                if (! $membership || ! $allowance) {
                    return false;
                }
                // Leave existing paid-cycle issuance untouched even if a temporary term coexists.
                $hasPaidTerm = DB::table('subscriptions')->where('user_id', $userId)
                    ->whereIn('status', ['active', 'cancel_at_term_end'])
                    ->where('starts_at', '<=', now())->where('ends_at', '>', now())->exists();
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
                $created = $this->credits->grant($userId, 'complimentary_cycle', $reference, $amount, $expires);
                if ($created) {
                    $grantId = DB::table('ai_credit_grants')->where('user_id', $userId)
                        ->where('source', 'complimentary_cycle')->where('source_ref', $reference)->value('id');
                    $this->access->audit(null, 'credits.complimentary_cycle', 'ai_credit_grants', (int) $grantId,
                        null, ['user_id' => $userId, 'plan' => $membership->plan_code, 'allowance_id' => $allowance->id,
                            'allowance_version' => $allowance->version, 'credits' => $amount,
                            'expires_at' => $expires->toISOString()],
                        'Monthly approved plan allowance for an eligible complimentary Plus or Pro member.');
                }

                return $created;
            }, 3)) {
                $count++;
            }
        }

        return $count;
    }

    private function alreadyGranted(int $userId, string $reference): bool
    {
        // Also recognize the documented one-off December maintenance grant reference.
        return DB::table('ai_credit_grants')->where('user_id', $userId)
            ->whereIn('source', ['complimentary_cycle', 'admin_adjustment'])
            ->where('source_ref', $reference)->exists();
    }
}
