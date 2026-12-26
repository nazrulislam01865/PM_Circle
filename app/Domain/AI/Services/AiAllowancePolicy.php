<?php

namespace App\Domain\AI\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use Illuminate\Database\Query\Builder;
use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Billing\Queries\MembershipCatalog;

final class AiAllowancePolicy
{
    public static function codes(bool $paidOnly = false): array
    {
        $codes = app(MembershipCatalog::class)->recognizedCodes();
        return $paidOnly ? array_values(array_diff($codes, ['free'])) : $codes;
    }

    /** Admins may prepare draft policies; grant scans and membership resolution still require publication. */
    public static function policyCodes(bool $paidOnly = false): array
    {
        $codes = ModuleAccess::editorCodes();
        return $paidOnly ? array_values(array_diff($codes, ['free'])) : $codes;
    }

    /** Show the very same eligibility decision that authorizes a member's lesson request. */
    public static function lessonEligibility(string $savedMinimum): array
    {
        $names = MembershipCatalog::published(DB::table('plans'))->orderBy('id')->pluck('name', 'code');
        $plans = array_map(static fn (string $code): array => [
            'code' => $code, 'name' => $names->get($code) ?: ucfirst($code),
            'eligible' => \App\Domain\Billing\Queries\MemberFeatureAccess::allowsAi($code, AiFeatureCatalog::LESSON_ASSISTANT, $savedMinimum),
        ], array_values(array_unique([...MembershipCatalog::BUILT_INS, ...$names->keys()->all()])));

        return ['published' => app(ModuleAccess::class)->published() !== null, 'plans' => $plans,
            'restriction' => in_array($savedMinimum, MembershipCatalog::BUILT_INS, true) ? null : $savedMinimum,
            'revision' => in_array($savedMinimum, MembershipCatalog::BUILT_INS, true) ? null : (int) DB::table('membership_module_access')->where('id', 1)->value('revision')];
    }

    /** Old clients may echo the existing field, but cannot change a published lesson policy here. */
    public static function guardLessonMinimum(string $code, ?string $stored, array $updates): void
    {
        if ($code === AiFeatureCatalog::LESSON_ASSISTANT && isset($updates['min_plan'])
            && $updates['min_plan'] !== $stored && app(ModuleAccess::class)->published() !== null) {
            throw \Illuminate\Validation\ValidationException::withMessages(['min_plan' => 'Manage eligible lesson plans in Membership & billing → Module access.']);
        }
    }

    /** Latest effective policies, bounded to one row per requested plan. */
    public static function current(?array $plans = null): Collection
    {
        return self::effectiveRows(DB::table('ai_plan_allowances')->whereIn('plan_code', $plans ?? self::policyCodes()));
    }

    private static function effectiveRows(Builder $query): Collection
    {
        $ranked = $query->where('active_from_utc', '<=', now())->select('*')
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY plan_code ORDER BY active_from_utc DESC, version DESC) AS position');

        return DB::query()->fromSub($ranked, 'allowances')->where('position', 1)->get()->keyBy('plan_code');
    }

    public static function currentPaid(): Collection
    {
        // Apply historical plan recognition inside the allowance query. Batch grant
        // scans require no separate catalog read and never fund unpublished plans.
        return self::effectiveRows(MembershipCatalog::knownGrant(DB::table('ai_plan_allowances'), 'ai_plan_allowances.plan_code'));
    }

    /** Preserve the legacy published Free allowance until its first central policy is saved. */
    public static function freeAmount(Collection $rows): int
    {
        $row = $rows->get('free');

        return $row ? (int) $row->monthly_credits : ModuleAccess::value('free', 'tokens', 0);
    }

    public static function amounts(Collection $rows): array
    {
        return collect(self::policyCodes())->mapWithKeys(fn ($plan) => [$plan => $plan === 'free'
            ? self::freeAmount($rows) : (int) ($rows->get($plan)?->monthly_credits ?? 0)])->all();
    }

    public static function allocationOptions(Collection $rows): array
    {
        return collect(self::policyCodes(true))->mapWithKeys(fn ($plan) => [$plan => [
            'auto_issue' => (bool) ($rows->get($plan)?->auto_issue ?? config('pm-ai.subscription_grants_enabled')),
            'include_complimentary' => (bool) ($rows->get($plan)?->include_complimentary ?? config('pm-ai.allow_demo_credit_grants')),
        ]])->all();
    }

    /** Detect concurrent edits and scheduled policy activation, even if the amount stays the same. */
    public static function revision(Collection $rows): string
    {
        return hash('sha256', json_encode(collect(self::policyCodes())->mapWithKeys(fn ($plan) => [$plan => $rows->get($plan)?->id])->all(), JSON_THROW_ON_ERROR));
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
