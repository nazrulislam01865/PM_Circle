<?php

namespace App\Domain\Billing\Queries;

use App\Domain\AI\Services\MemberAiUsage;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

final class MemberPlanUsage
{
    /** One read per data group, evaluated only for the requested Inertia props. */
    public function forMember(User $user): array
    {
        $effective = $plan = $access = $credits = null;
        $getEffective = function () use ($user, &$effective) {
            return $effective ??= app(CurrentMemberPlan::class)->details($user);
        };
        $getPlan = function () use ($user, &$plan, $getEffective) {
            if ($plan !== null) return $plan;
            $plan = $getEffective();
            $plan['name'] = DB::table('plans')->where('code', $plan['code'])->value('name') ?? ucfirst($plan['code']);
            $next = DB::table('subscriptions as term')->join('plan_prices as price', 'price.id', '=', 'term.plan_price_id')
                ->join('plans as next_plan', 'next_plan.id', '=', 'price.plan_id')
                ->where('term.user_id', $user->id)->whereIn('term.status', ['active', 'cancel_at_term_end'])
                ->whereIn('next_plan.code', ['plus', 'pro'])->where('term.starts_at', '>', now('UTC'))
                ->where('term.ends_at', '>', now('UTC'))->orderBy('term.starts_at')->orderBy('term.id')
                ->first(['next_plan.name', 'term.starts_at', 'term.ends_at']);
            $plan['next_term_at'] = $next?->starts_at;
            $plan['next_term'] = $next;
            $plan['next_cycle_at'] = $this->nextCycle($plan);
            return $plan;
        };
        // Access-only partial visits need not query the catalog or scheduled term.
        $getAccess = function () use (&$access, $getEffective) {
            return $access ??= app(MemberFeatureAccess::class)->forPlan($getEffective()['code']);
        };
        $getCredits = function () use ($user, &$credits) {
            return $credits ??= app(MemberAiUsage::class)->summary($user, includeSources: true);
        };
        return [
            'plan' => $getPlan, 'access' => $getAccess,
            'refillEligible' => fn () => ModuleAccess::refill($getEffective()),
            'creditUsage' => $getCredits,
            'usage' => fn () => $getCredits()['activity'], 'periodStart' => fn () => $getCredits()['periodStart'], 'periodEnd' => fn () => $getCredits()['periodEnd'],
            'credits' => fn () => ['available' => $getCredits()['remaining'], 'reserved' => $getCredits()['reserved']],
            'interviewSessions' => fn () => DB::table('interview_sessions')->where('user_id', $user->id)->where('status', 'completed')->count(),
            'interviewEnabled' => fn () => $getAccess()['interview'] && (bool) config('pm-interview.enabled'),
            'examAttempts' => fn () => DB::table('pmp_exam_attempts')->where('user_id', $user->id)->where('status', 'completed')->count(),
            // History is optional and owner-scoped. Do not run it on wallet refreshes.
            'history' => Inertia::optional(fn () => DB::table('membership_events')->where('user_id', $user->id)->orderByDesc('id')->limit(20)
                ->get(['id', 'source', 'action', 'created_at', 'before', 'after'])->map(function ($event) {
                    // Expose only term labels and dates, never administrative reasons or internal payment data.
                    foreach (['before', 'after'] as $side) {
                        $snapshot = $event->{$side} ? json_decode($event->{$side}, true, 512, JSON_THROW_ON_ERROR) : null;
                        $event->{$side} = is_array($snapshot) ? array_intersect_key($snapshot, array_flip(['plan_code', 'starts_at', 'ends_at'])) : null;
                    }
                    return $event;
                })),
            'orders' => Inertia::optional(fn () => DB::table('payment_orders')->where('user_id', $user->id)->orderByDesc('id')->limit(20)
                ->get(['id', 'uuid', 'product_type', 'amount_minor', 'currency', 'status', 'verified_at', 'reversed_at', 'created_at'])),
        ];
    }

    private function nextCycle(array $plan): ?string
    {
        if (! $plan['ends_at'] || $plan['source'] === 'none') return null;
        $now = now('UTC');
        if ($plan['source'] === 'complimentary') {
            $next = $now->copy()->setTimezone('Asia/Dhaka')->startOfMonth()->addMonthNoOverflow()->utc();
        } else {
            $start = Carbon::parse($plan['starts_at'], 'UTC');
            $months = 1;
            while ($months < 60 && $start->copy()->addMonthsNoOverflow($months)->lte($now)) $months++;
            $next = $start->copy()->addMonthsNoOverflow($months);
        }
        return $next->gt($now) && $next->lt(Carbon::parse($plan['ends_at'], 'UTC')) ? $next->toISOString() : null;
    }
}
