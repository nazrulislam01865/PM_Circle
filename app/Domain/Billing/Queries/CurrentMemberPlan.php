<?php

namespace App\Domain\Billing\Queries;

use App\Models\User;
use App\Domain\Billing\Actions\SetTemporaryMembership;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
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
    public static function activeComplimentaryGrants(mixed $now = null, bool $withScheduled = false): Builder
    {
        $now ??= now('UTC');

        return MembershipCatalog::knownGrant(DB::table('temporary_memberships'))
            ->whereNotNull('starts_at')->when(! $withScheduled, fn ($q) => $q->where('starts_at', '<=', $now))
            ->where('ends_at', '>', $now);
    }

    /** Same active-term predicate for the resolver and admin read models. */
    public static function activePaidTerms(mixed $now = null, bool $withScheduled = false): Builder
    {
        $now ??= now('UTC');

        return MembershipCatalog::published(DB::table('subscriptions')
            ->join('plan_prices', 'subscriptions.plan_price_id', '=', 'plan_prices.id')
            ->join('plans', 'plan_prices.plan_id', '=', 'plans.id')
            ->whereIn('subscriptions.status', ['active', 'cancel_at_term_end'])
            ->whereNotNull('subscriptions.starts_at')->when(! $withScheduled, fn ($q) => $q->where('subscriptions.starts_at', '<=', $now))
            ->where('subscriptions.ends_at', '>', $now)
            ->where('plans.code', '!=', 'free'));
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
        $honour = SetTemporaryMembership::honoursExistingGrants();
        if ($cached !== null && $cached['honour'] === $honour
            && ($cached['until'] === null || now('UTC')->lt(Carbon::parse($cached['until'], 'UTC')))) {
            return $cached['details'];
        }

        $until = null;
        $details = $this->resolve($user, $until);
        $this->resolved[$id] = compact('details', 'until', 'honour');
        return $details;
    }

    private function resolve(User $user, ?string &$until = null): array
    {
        $now = now('UTC');
        // Both branches use existing user indexes and the same timestamp. One
        // database round trip also avoids observing different committed snapshots
        // between the paid and complimentary lookups.
        $candidates = self::activePaidTerms($now, true)->where('subscriptions.user_id', $user->getKey())
            ->select('plans.code', 'subscriptions.starts_at', 'subscriptions.ends_at', 'subscriptions.status', 'subscriptions.cancel_at_term_end', 'plan_prices.months', 'subscriptions.id')
            ->selectRaw("'subscription' AS source, 0 AS priority");

        if (SetTemporaryMembership::honoursExistingGrants()) {
            $complimentary = self::activeComplimentaryGrants($now, true)->where('user_id', $user->getKey())
                ->select('plan_code as code', 'starts_at', 'ends_at')
                ->selectRaw("'complimentary' AS status, FALSE AS cancel_at_term_end")
                ->addSelect('months', 'id')->selectRaw("'complimentary' AS source, 1 AS priority");
            $candidates->unionAll($complimentary);
        }

        $term = DB::query()->useWritePdo()->fromSub($candidates, 'eligible_terms')
            ->select('eligible_terms.*')
            ->selectRaw('MIN(CASE WHEN starts_at > ? THEN starts_at END) OVER () AS next_start', [$now])
            ->orderByRaw('CASE WHEN starts_at <= ? THEN 0 ELSE 1 END', [$now])
            ->orderBy('priority')->orderByDesc('ends_at')->orderByDesc('id')->first();
        $until = $term->next_start ?? null;
        if ($term && $now->gte(Carbon::parse($term->starts_at, 'UTC'))) {
            // The earliest end/start boundary invalidates the in-request snapshot, including cached Free.
            $until = $until && Carbon::parse($until, 'UTC')->lt(Carbon::parse($term->ends_at, 'UTC')) ? $until : $term->ends_at;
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
        $code = $this->code($user);
        return $code === 'plus' ? 'premium' : $code;
    }
}
