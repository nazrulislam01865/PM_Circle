<?php

namespace App\Domain\Billing\Queries;

use App\Models\Plan;
use Illuminate\Support\Collection;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Shared administration catalog; includes disabled terms for editing. */
final class MembershipCatalog
{
    public function plans(): Collection
    {
        return Plan::query()->whereIn('code', ['free', 'plus', 'pro'])
            ->orderByRaw("CASE code WHEN 'free' THEN 0 WHEN 'plus' THEN 1 ELSE 2 END")
            ->get(['code', 'name', 'benefits', 'active', 'signup_visible', 'signup_badge']);
    }

    public function durations(bool $includeFree = false): Collection
    {
        return self::latestVersions(DB::table('plan_prices as price'), 'price')->join('plans as plan', 'plan.id', '=', 'price.plan_id')
            ->whereIn('plan.code', $includeFree ? ['free', 'plus', 'pro'] : ['plus', 'pro'])
            ->orderBy('plan.code')->orderBy('price.months')
            ->get(['plan.code', 'price.months', 'price.amount_minor', 'price.currency', 'price.active'])
            ->map(function (object $price): object {
                $price->active = (bool) $price->active;

                return $price;
            });
    }

    /** Filter obsolete versions before filtering availability, never resurrect an older price. */
    public static function latestVersions(Builder $query, string $alias = 'plan_prices'): Builder
    {
        return $query->whereNotExists(fn ($newer) => $newer->selectRaw('1')->from('plan_prices as newer')
            ->whereColumn('newer.plan_id', $alias.'.plan_id')->whereColumn('newer.months', $alias.'.months')
            ->whereColumn('newer.version', '>', $alias.'.version'));
    }
}
