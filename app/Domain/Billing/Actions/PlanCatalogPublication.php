<?php

namespace App\Domain\Billing\Actions;

use App\Domain\Billing\Queries\MembershipCatalog;
use App\Models\Plan;
use App\Models\PlanPrice;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class PlanCatalogPublication
{
    /** Always run inside the writer's transaction with the plan row locked. */
    public static function record(Plan $plan, int $actorId, string $action, string $reason): void
    {
        $revision = (int) $plan->catalog_revision + 1;
        $plan->forceFill(['catalog_revision' => $revision])->save();
        self::snapshot($plan, $actorId, $action, $reason);
        app(MembershipCatalog::class)->forgetCatalog();
    }

    /** Seeded built-ins can be created after the additive migration on a clean installation. */
    public static function initializeBuiltin(Plan $plan): void
    {
        if (! in_array($plan->code, MembershipCatalog::BUILT_INS, true) || $plan->first_published_at !== null || (int) $plan->catalog_revision !== 0) {
            return;
        }
        $plan->forceFill(['first_published_at' => now()])->save();
        $plan->refresh(); // Include signup visibility and other database defaults in revision zero.
        self::snapshot($plan, null, 'baseline', 'Initial built-in catalog.');
        app(MembershipCatalog::class)->forgetCatalog();
    }

    private static function snapshot(Plan $plan, ?int $actorId, string $action, string $reason): void
    {
        $snapshot = $plan->only(['name', 'benefits', 'signup_visible', 'signup_badge', 'active']);
        $snapshot['terms'] = self::terms($plan)->map->only(['months', 'amount_minor', 'currency', 'active'])->values()->all();
        DB::table('plan_catalog_revisions')->insert(['plan_id' => $plan->id, 'revision' => (int) $plan->catalog_revision,
            'action' => $action, 'reason' => $reason, 'actor_id' => $actorId, 'created_at' => now(),
            'snapshot' => json_encode($snapshot, JSON_THROW_ON_ERROR)]);
    }

    public static function terms(Plan $plan)
    {
        return PlanPrice::query()->where('plan_id', $plan->id)->latestVersion()->orderBy('months')->get();
    }

    public static function checkRevision(Plan $plan, int $expected): void
    {
        if ((int) $plan->catalog_revision !== $expected) {
            throw ValidationException::withMessages(['expected_revision' => 'Another administrator changed this plan. Reload to review the latest version.']);
        }
    }

    /** Restore display and price settings only. Never reactivate a retired plan or alter old price IDs. */
    public static function restore(Plan $plan, int $revision): void
    {
        $snapshot = DB::table('plan_catalog_revisions')->where('plan_id', $plan->id)
            ->where('revision', $revision)->where('revision', '<', (int) $plan->catalog_revision)->value('snapshot');
        if ($snapshot === null) {
            throw ValidationException::withMessages(['revision' => 'Choose an earlier revision of this plan.']);
        }
        $saved = json_decode($snapshot, true, 512, JSON_THROW_ON_ERROR);
        $desired = collect($saved['terms'])->keyBy('months');
        if ($plan->active && ! $desired->contains(fn ($r) => $r['active'] && (int) $r['amount_minor'] >= 0)) {
            throw ValidationException::withMessages(['revision' => 'A published plan needs an available term. Retire it first or choose another revision.']);
        }
        $current = self::terms($plan)->keyBy('months');
        foreach ($current->keys()->merge($desired->keys())->unique() as $month) {
            $old = $current->get($month);
            $next = $desired->get($month) ?? ['months' => $month, 'amount_minor' => $old->amount_minor, 'currency' => $old->currency, 'active' => false];
            if ($old && (int) $old->amount_minor === (int) $next['amount_minor'] && $old->currency === $next['currency'] && (bool) $old->active === (bool) $next['active']) {
                continue;
            }
            if ($old) {
                $old->update(['active' => false]);
            }
            $plan->prices()->create(['version' => (int) ($old?->version ?? 0) + 1, 'months' => $month,
                'amount_minor' => $next['amount_minor'], 'currency' => $next['currency'], 'active' => (bool) $next['active']]);
        }
        $plan->update(collect($saved)->only(['name', 'benefits', 'signup_visible', 'signup_badge'])->all());
    }
}
