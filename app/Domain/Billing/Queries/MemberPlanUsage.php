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
            $now = now('UTC');
            $nextTerms = CurrentMemberPlan::activePaidTerms($now, true)
                ->where('subscriptions.user_id', $user->id)->where('subscriptions.starts_at', '>', $now)
                ->select('plans.name','subscriptions.starts_at','subscriptions.ends_at')->selectRaw("'subscription' AS source, 0 AS priority");
            if (\App\Domain\Billing\Actions\SetTemporaryMembership::honoursExistingGrants()) {
                $nextTerms->unionAll(CurrentMemberPlan::activeComplimentaryGrants($now, true)
                    ->join('plans', 'plans.code', '=', 'temporary_memberships.plan_code')
                    ->where('temporary_memberships.user_id', $user->id)->where('temporary_memberships.starts_at', '>', $now)
                    ->select('plans.name', 'temporary_memberships.starts_at', 'temporary_memberships.ends_at')->selectRaw("'complimentary' AS source, 1 AS priority"));
            }
            $next = DB::query()->fromSub($nextTerms, 'future_terms')->orderBy('starts_at')->orderBy('priority')->first();
            $plan['days_remaining'] = $plan['ends_at'] ? max(0, (int) ceil($now->diffInSeconds(Carbon::parse($plan['ends_at'], 'UTC'), false)/86400)) : null;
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
            'planChanges' => fn () => app(\App\Domain\Billing\Payments\Services\MemberPlanChanges::class)->summary($user),
            'allowances' => fn () => \App\Domain\AI\Services\AiMemberPeriodLimits::summary((int) $user->id, $getEffective()['code']),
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
