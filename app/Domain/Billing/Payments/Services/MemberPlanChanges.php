<?php

namespace App\Domain\Billing\Payments\Services;

use App\Domain\Billing\Actions\MembershipLifecycle;
use App\Domain\Billing\Payments\PaymentFailure;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Member transitions are prepaid and never initiate an automatic charge. */
final class MemberPlanChanges
{
    public function __construct(private readonly CurrentMemberPlan $plans,
        private readonly PaymentGatewayManager $gateways) {}

    public function summary(User $member): array
    {
        $tail = $this->lastPaidTerm((int) $member->id);
        $start = $this->effectiveStart($member, $tail, true);
        return [
            'checkout_ready' => $this->gateways->ready(),
            'prepaid_through' => $tail?->ends_at,
            'cancel_term_id' => $tail ? (int) $tail->id : null,
            'cancel_at_term_end' => (bool) ($tail?->cancel_at_term_end || $tail?->status === 'cancel_at_term_end'),
            'scheduled_start' => $start->isFuture() ? $start->toISOString() : null,
        ];
    }

    /** Call inside the existing settlement transaction, after locking the user. */
    public function nextPaidStart(User $member, bool $includeCurrentGrant): CarbonImmutable
    {
        return $this->effectiveStart($member, $this->lastPaidTerm((int) $member->id), $includeCurrentGrant);
    }

    private function effectiveStart(User $member, ?object $tail, bool $includeCurrentGrant): CarbonImmutable
    {
        $now = now('UTC')->toImmutable();
        $start = $tail ? CarbonImmutable::parse($tail->ends_at, 'UTC')->max($now) : $now;
        if ($includeCurrentGrant) {
            $effective = $this->plans->details($member);
            if ($effective['source'] === 'complimentary' && $effective['ends_at']) {
                $start = $start->max(CarbonImmutable::parse($effective['ends_at'], 'UTC'));
            }
        }
        return $start;
    }

    /** Ending at term never removes access, rewrites a receipt or forfeits a prepaid successor. */
    public function endAtTerm(User $member, int $expectedTermId): array
    {
        return DB::transaction(function () use ($member, $expectedTermId) {
            DB::table('users')->where('id', $member->id)->lockForUpdate()->first(['id']);
            $term = $this->lastPaidTerm((int) $member->id);
            // Ignore submitted user IDs, and don't reveal details of other members' terms.
            if (! $term || (int) $term->id !== $expectedTermId) {
                throw new PaymentFailure('MEMBERSHIP_TERM_CHANGED', 409);
            }
            if (! $term->cancel_at_term_end && $term->status !== 'cancel_at_term_end') {
                DB::table('subscriptions')->where('id', $term->id)->where('user_id', $member->id)
                    ->update(['status' => 'cancel_at_term_end', 'cancel_at_term_end' => true, 'updated_at' => now()]);
                $before = ['id' => (int) $term->id, 'plan_code' => $term->code, 'status' => $term->status,
                    'starts_at' => $term->starts_at, 'ends_at' => $term->ends_at, 'cancel_at_term_end' => false];
                app(MembershipLifecycle::class)->record((int) $member->id, (int) $member->id,
                    'subscription:'.$term->id.':member-end', 'subscription', 'end_at_term', $before,
                    [...$before, 'status' => 'cancel_at_term_end', 'cancel_at_term_end' => true],
                    'Member confirmed ending paid access after all purchased terms.');
                $this->plans->forget((int) $member->id);
            }
            return ['status' => 'cancel_at_term_end', 'ends_at' => $term->ends_at];
        }, 3);
    }

    /** Existing (user_id, status, ends_at) index; only the final eligible row is needed. */
    private function lastPaidTerm(int $userId): ?object
    {
        return CurrentMemberPlan::activePaidTerms(now('UTC'), true)->where('subscriptions.user_id', $userId)
            ->orderByDesc('subscriptions.ends_at')->orderByDesc('subscriptions.id')
            ->first(['subscriptions.id', 'subscriptions.status', 'subscriptions.starts_at',
                'subscriptions.ends_at', 'subscriptions.cancel_at_term_end', 'plans.code']);
    }
}
