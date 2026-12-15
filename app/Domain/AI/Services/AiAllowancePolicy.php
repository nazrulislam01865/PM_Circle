<?php

namespace App\Domain\AI\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\ModuleAccess;

final class AiAllowancePolicy
{
    /** Latest effective policies, bounded to one row per requested plan. */
    public static function current(array $plans = ['free', 'plus', 'pro']): Collection
    {
        $ranked = DB::table('ai_plan_allowances')->whereIn('plan_code', $plans)
            ->where('active_from_utc', '<=', now())->select('*')
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY plan_code ORDER BY active_from_utc DESC, version DESC) AS position');

        return DB::query()->fromSub($ranked, 'allowances')->where('position', 1)->get()->keyBy('plan_code');
    }

    public static function currentPaid(): Collection
    {
        return self::current(['plus', 'pro']);
    }

    /** Preserve the legacy published Free allowance until its first central policy is saved. */
    public static function freeAmount(Collection $rows): int
    {
        $row = $rows->get('free');

        return $row ? (int) $row->monthly_credits : ModuleAccess::value('free', 'tokens', 0);
    }

    public static function amounts(Collection $rows): array
    {
        return [
            'free' => self::freeAmount($rows),
            'plus' => (int) ($rows->get('plus')?->monthly_credits ?? 0),
            'pro' => (int) ($rows->get('pro')?->monthly_credits ?? 0),
        ];
    }

    public static function allocationOptions(Collection $rows): array
    {
        return collect(['plus', 'pro'])->mapWithKeys(fn ($plan) => [$plan => [
            'auto_issue' => (bool) ($rows->get($plan)?->auto_issue ?? config('pm-ai.subscription_grants_enabled')),
            'include_complimentary' => (bool) ($rows->get($plan)?->include_complimentary ?? config('pm-ai.allow_demo_credit_grants')),
        ]])->all();
    }

    /** Detect concurrent edits and scheduled policy activation, even if the amount stays the same. */
    public static function revision(Collection $rows): string
    {
        return hash('sha256', json_encode(array_map(fn ($plan) => $rows->get($plan)?->id, ['free', 'plus', 'pro']), JSON_THROW_ON_ERROR));
    }

    /** Caller holds the existing shared version-allocation lock in a transaction. */
    public static function publish(string $plan, int $amount, bool $autoIssue, bool $complimentary, mixed $effectiveAt, int $actor): array
    {
        $version = (int) DB::table('ai_plan_allowances')->where('plan_code', $plan)->max('version') + 1;
        $id = DB::table('ai_plan_allowances')->insertGetId([
            'plan_code' => $plan, 'version' => $version, 'monthly_credits' => $amount,
            'auto_issue' => $autoIssue, 'include_complimentary' => $complimentary,
            'active_from_utc' => $effectiveAt, 'approved_by' => $actor,
            'created_at' => now(), 'updated_at' => now(),
        ]);

        return ['id' => (int) $id, 'version' => $version];
    }

    public static function paid(object $row): bool
    {
        return (bool) ($row->auto_issue ?? config('pm-ai.subscription_grants_enabled'));
    }

    public static function complimentary(object $row): bool
    {
        return SetTemporaryMembership::honoursExistingGrants() && (bool) ($row->include_complimentary ?? config('pm-ai.allow_demo_credit_grants'));
    }

    public static function allowsComplimentary(string $plan): bool
    {
        $row = DB::table('ai_plan_allowances')->where('plan_code', $plan)->where('active_from_utc', '<=', now())
            ->orderByDesc('active_from_utc')->orderByDesc('version')->first();
        return $row ? self::complimentary($row) : (bool) config('pm-ai.allow_demo_credit_grants') && SetTemporaryMembership::honoursExistingGrants();
    }
}
