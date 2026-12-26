<?php

namespace App\Domain\Billing\Services;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\MembershipCatalog;
use App\Domain\Notifications\ActivityNotifier;
use Illuminate\Support\Facades\DB;

/** Date-window scan only; membership access never depends on this scheduler. */
final class MembershipNotices
{
    public function __construct(private readonly ActivityNotifier $notifier) {}

    public function run(): void
    {
        if (! \App\Domain\Billing\Queries\MembershipSettings::enabled('notifications')) return;
        $today = now('Asia/Dhaka')->startOfDay();
        foreach ([7, 3, 1, 0] as $days) {
            // A reminder describes a term's expiry, not an asserted downgrade; a subsequent term may be valid.
            $from = $today->copy()->addDays($days === 0 ? -1 : $days)->utc();
            $until = $days === 0 ? now('UTC') : $from->copy()->addDay();
            $paid = DB::table('subscriptions as term')
                ->join('users as member', 'member.id', '=', 'term.user_id')
                ->join('plan_prices as price', 'price.id', '=', 'term.plan_price_id')
                ->join('plans as plan', 'plan.id', '=', 'price.plan_id')
                ->where('member.is_admin', false)->where('member.status', 'active')
                ->where('plan.code', '!=', 'free')->tap(fn ($q) => MembershipCatalog::published($q, 'plan'))->whereIn('term.status', ['active', 'cancel_at_term_end'])
                ->where('term.starts_at', '<=', now('UTC'))
                ->where('term.ends_at', '>=', $from)->where('term.ends_at', $days === 0 ? '<=' : '<', $until)
                ->select('term.id', 'term.user_id', 'term.ends_at');
            foreach ($paid->lazyById(250, 'term.id', 'id') as $term) {
                $this->notice($term, 'paid', $days);
            }
            if (! SetTemporaryMembership::honoursExistingGrants()) continue;
            $complimentary = DB::table('temporary_memberships as term')
                ->join('users as member', 'member.id', '=', 'term.user_id')
                ->where('member.is_admin', false)->where('member.status', 'active')
                ->tap(fn ($q) => MembershipCatalog::knownGrant($q, 'term.plan_code'))->where('term.starts_at', '<=', now('UTC'))
                ->where('term.ends_at', '>=', $from)->where('term.ends_at', $days === 0 ? '<=' : '<', $until)
                ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('subscriptions as s')
                    ->join('plan_prices as sp', 'sp.id', '=', 's.plan_price_id')->join('plans as p', 'p.id', '=', 'sp.plan_id')
                    ->whereColumn('s.user_id', 'term.user_id')->where('p.code', '!=', 'free')->tap(fn ($builder) => MembershipCatalog::published($builder, 'p'))
                    ->whereIn('s.status', ['active', 'cancel_at_term_end'])->where('s.starts_at', '<=', now('UTC'))->where('s.ends_at', '>', now('UTC')))
                ->select('term.id', 'term.user_id', 'term.ends_at', 'term.revision');
            foreach ($complimentary->lazyById(250, 'term.id', 'id') as $term) {
                $this->notice($term, 'complimentary', $days);
            }
        }
    }

    private function notice(object $term, string $source, int $days): void
    {
        $key = 'term:'.$source.':'.$term->id.':'.($term->revision ?? 0).':'.$days;
        $date = \Illuminate\Support\Carbon::parse($term->ends_at, 'UTC')->setTimezone('Asia/Dhaka')->format('j M Y, g:i A');
        $message = $days === 0 ? "Your {$source} membership term ended on {$date} (Bangladesh time). Check Plan & Usage for your current access."
            : "Your {$source} membership term ends on {$date} (Bangladesh time). Check Plan & Usage for your options.";
        $this->notifier->forMembership((int) $term->user_id, $key, $message);
    }
}
