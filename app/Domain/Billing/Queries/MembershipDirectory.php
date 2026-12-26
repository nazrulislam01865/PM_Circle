<?php

namespace App\Domain\Billing\Queries;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Admin-only set-based read model; does not replace the member entitlement resolver. */
final class MembershipDirectory
{
    public static function members(?int $memberId = null): Builder
    {
        $now = now('UTC');
        $paid = CurrentMemberPlan::activePaidTerms($now)
            ->when($memberId !== null, fn ($q) => $q->where('subscriptions.user_id', $memberId))
            ->select('subscriptions.user_id', 'plans.code', 'subscriptions.starts_at', 'subscriptions.ends_at')
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY subscriptions.user_id ORDER BY subscriptions.ends_at DESC, subscriptions.id DESC) AS position');
        $honour = SetTemporaryMembership::honoursExistingGrants();
        $validGrant = $honour
            ? "complimentary_term.plan_code <> 'free' AND (complimentary_term.plan_code IN ('plus', 'pro') OR grant_plan.first_published_at IS NOT NULL) AND complimentary_term.starts_at <= ? AND complimentary_term.ends_at > ?"
            : '1 = 0';
        $bindings = $honour ? [$now, $now] : [];

        $rows = DB::table('users as member')->leftJoin('temporary_memberships as complimentary_term', 'complimentary_term.user_id', '=', 'member.id')
            ->leftJoin('plans as grant_plan', 'grant_plan.code', '=', 'complimentary_term.plan_code')
            ->leftJoinSub($paid, 'paid', fn ($join) => $join->on('paid.user_id', '=', 'member.id')->where('paid.position', 1))
            ->where('member.is_admin', false)
            ->when($memberId !== null, fn ($q) => $q->where('member.id', $memberId))
            ->select('member.id', 'member.name', 'member.email', 'complimentary_term.plan_code', 'complimentary_term.months', 'complimentary_term.starts_at', 'complimentary_term.ends_at', 'complimentary_term.revision')
            ->selectRaw("CASE WHEN paid.user_id IS NOT NULL THEN paid.code WHEN {$validGrant} THEN complimentary_term.plan_code ELSE 'free' END AS effective_plan", $bindings)
            ->selectRaw("CASE WHEN paid.user_id IS NOT NULL THEN 'subscription' WHEN {$validGrant} THEN 'complimentary' ELSE 'none' END AS effective_source", $bindings)
            ->selectRaw("CASE WHEN paid.user_id IS NOT NULL THEN paid.starts_at WHEN {$validGrant} THEN complimentary_term.starts_at ELSE NULL END AS effective_start", $bindings)
            ->selectRaw("CASE WHEN paid.user_id IS NOT NULL THEN paid.ends_at WHEN {$validGrant} THEN complimentary_term.ends_at ELSE NULL END AS effective_end", $bindings);

        return DB::query()->fromSub($rows, 'memberships');
    }

    public function overview(): array
    {
        $rows = self::members()->select('effective_plan', 'effective_source')
            ->selectRaw('COUNT(*) AS total, SUM(CASE WHEN effective_end <= ? THEN 1 ELSE 0 END) AS expiring', [now('UTC')->addDays(7)])
            ->groupBy('effective_plan', 'effective_source')
            // Include zero-member custom tiers without a second catalog round trip.
            ->unionAll(DB::table('plans')->whereNotNull('first_published_at')->whereNotIn('code', MembershipCatalog::BUILT_INS)
                ->selectRaw('code AS effective_plan, NULL AS effective_source, 0 AS total, 0 AS expiring'))
            ->get();
        $plans = array_fill_keys(MembershipCatalog::BUILT_INS, 0);
        $sources = ['none' => 0, 'subscription' => 0, 'complimentary' => 0];
        $expiring = 0;
        foreach ($rows as $row) {
            $plans[$row->effective_plan] = ($plans[$row->effective_plan] ?? 0) + (int) $row->total;
            if ($row->effective_source !== null) $sources[$row->effective_source] += (int) $row->total;
            $expiring += (int) $row->expiring;
        }

        return ['total' => array_sum($plans), 'plans' => $plans, 'sources' => $sources, 'expiring' => $expiring];
    }
}
