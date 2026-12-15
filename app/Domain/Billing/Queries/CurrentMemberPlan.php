<?php

namespace App\Domain\Billing\Queries;

use App\Models\User;
use App\Domain\Billing\Actions\SetTemporaryMembership;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

final class CurrentMemberPlan
{
    /** Request/job scoped only; never persist membership authorization in Redis. */
    private array $resolved = [];

    public function forget(int $userId): void
    {
        unset($this->resolved[$userId]);
    }

    /** Sensitive operations must bypass any earlier request snapshot. */
    public function fresh(User $user): array
    {
        $this->forget((int) $user->getKey());

        return $this->resolve($user);
    }

    /** Shared predicate for all entitlement reads, including the member directory. */
    public static function activeComplimentaryGrants(mixed $now = null): Builder
    {
        $now ??= now('UTC');

        return DB::table('temporary_memberships')
            ->whereIn('plan_code', ['plus', 'pro'])
            ->where('starts_at', '<=', $now)
            ->where('ends_at', '>', $now);
    }

    /** Same active-term predicate for the resolver and admin read models. */
    public static function activePaidTerms(mixed $now = null): Builder
    {
        $now ??= now('UTC');

        return DB::table('subscriptions')
            ->join('plan_prices', 'subscriptions.plan_price_id', '=', 'plan_prices.id')
            ->join('plans', 'plan_prices.plan_id', '=', 'plans.id')
            ->whereIn('subscriptions.status', ['active', 'cancel_at_term_end'])
            ->where('subscriptions.starts_at', '<=', $now)
            ->where('subscriptions.ends_at', '>', $now)
            ->whereIn('plans.code', ['plus', 'pro']);
    }

    public function code(User $user): string
    {
        return $this->details($user)['code'];
    }

    /** Verified paid terms take priority; only dated complimentary paid terms confer access. */
    public function details(User $user): array
    {
        // Never cache uncommitted data or reuse a pre-lock decision in a transaction.
        if (DB::transactionLevel() > 0) {
            return $this->fresh($user);
        }

        $id = (int) $user->getKey();
        $cached = $this->resolved[$id] ?? null;
        if ($cached !== null && ($cached['ends_at'] === null || now()->lt(\Illuminate\Support\Carbon::parse($cached['ends_at'], 'UTC')))
            && ($cached['source'] !== 'complimentary' || SetTemporaryMembership::honoursExistingGrants())) {
            return $cached;
        }

        return $this->resolved[$id] = $this->resolve($user);
    }

    private function resolve(User $user): array
    {
        $now = now('UTC');
        // Both branches use existing user indexes and the same timestamp. One
        // database round trip also avoids observing different committed snapshots
        // between the paid and complimentary lookups.
        $candidates = self::activePaidTerms($now)->where('subscriptions.user_id', $user->getKey())
            ->select('plans.code', 'subscriptions.starts_at', 'subscriptions.ends_at', 'subscriptions.status', 'subscriptions.cancel_at_term_end', 'plan_prices.months', 'subscriptions.id')
            ->selectRaw("'subscription' AS source, 0 AS priority");

        if (SetTemporaryMembership::honoursExistingGrants()) {
            $complimentary = self::activeComplimentaryGrants($now)->where('user_id', $user->getKey())
                ->select('plan_code as code', 'starts_at', 'ends_at')
                ->selectRaw("'complimentary' AS status, FALSE AS cancel_at_term_end")
                ->addSelect('months', 'id')->selectRaw("'complimentary' AS source, 1 AS priority");
            $candidates->unionAll($complimentary);
        }

        $term = DB::query()->useWritePdo()->fromSub($candidates, 'eligible_terms')
            ->orderBy('priority')->orderByDesc('ends_at')->orderByDesc('id')->first();
        if ($term) {
            return [
                'code' => $term->code, 'source' => $term->source,
                'status' => $term->cancel_at_term_end ? 'cancel_at_term_end' : $term->status,
                'months' => $term->months === null ? null : (int) $term->months,
                'starts_at' => $term->starts_at, 'ends_at' => $term->ends_at,
            ];
        }

        return [
            'code' => 'free', 'source' => 'none', 'status' => 'free',
            'months' => null, 'starts_at' => null, 'ends_at' => null,
        ];
    }

    public function dashboardCode(User $user): string
    {
        return match ($this->code($user)) {
            'plus' => 'premium', 'pro' => 'pro', default => 'free',
        };
    }
}
