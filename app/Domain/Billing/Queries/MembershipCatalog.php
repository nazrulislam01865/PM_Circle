<?php

namespace App\Domain\Billing\Queries;

use App\Models\Plan;
use Illuminate\Support\Collection;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Shared administration catalog; includes disabled terms for editing. */
final class MembershipCatalog
{
    private ?array $recognized = null;
    private ?array $policyCodes = null;

    /** Known historical tiers retain their identity even when retired. Draft-only custom tiers do not. */
    public const BUILT_INS = ['free', 'plus', 'pro'];

    public function recognizedCodes(): array
    {
        $read = static fn () => array_values(array_unique([...self::BUILT_INS,
            ...DB::table('plans')->useWritePdo()->whereNotNull('first_published_at')->orderBy('id')->pluck('code')->all()]));
        return DB::transactionLevel() ? $read() : ($this->recognized ??= $read());
    }

    public function recognizes(string $code): bool
    {
        return in_array($code, self::BUILT_INS, true) || in_array($code, $this->recognizedCodes(), true);
    }

    /** Draft codes are editable in admin policy screens; this list never authorizes service. */
    public function policyCodes(): array
    {
        return $this->policyCodes ??= [...self::BUILT_INS, ...DB::table('plans')->useWritePdo()
            ->whereNotIn('code', self::BUILT_INS)->orderBy('code')->pluck('code')->all()];
    }

    public function forgetCatalog(): void
    {
        $this->recognized = $this->policyCodes = null;
    }


    /** Availability for new acquisitions adds active=true separately. */
    public static function published(Builder $query, string $alias = 'plans'): Builder
    {
        return $query->where(fn ($q) => $q->whereIn($alias.'.code', self::BUILT_INS)
            ->orWhereNotNull($alias.'.first_published_at'));
    }

    /** Applies to a historic grant code with no plan FK in earlier installations. */
    public static function knownGrant(Builder $q, string $column = 'temporary_memberships.plan_code'): Builder
    {
        return $q->where($column, '!=', 'free')->where(fn ($w) => $w->whereIn($column, ['plus', 'pro'])
            ->orWhereExists(fn ($p) => $p->selectRaw('1')->from('plans as grant_plan')
                ->whereColumn('grant_plan.code', $column)->whereNotNull('grant_plan.first_published_at')));
    }

    public function plans(): Collection
    {
        return Plan::query()
            ->orderByRaw("CASE code WHEN 'free' THEN 0 WHEN 'plus' THEN 1 WHEN 'pro' THEN 2 ELSE 3 END")
            ->orderBy('id')->get(['id', 'first_published_at', 'catalog_revision', 'code', 'name', 'benefits', 'active', 'signup_visible', 'signup_badge']);
    }

    public function durations(bool $includeFree = false): Collection
    {
        return self::latestVersions(DB::table('plan_prices as price'), 'price')->join('plans as plan', 'plan.id', '=', 'price.plan_id')
            ->when(! $includeFree, fn ($q) => $q->where('plan.code', '!=', 'free'))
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
