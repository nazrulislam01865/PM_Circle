<?php

namespace App\Domain\Billing\Queries;

use Illuminate\Support\Facades\DB;

/** One snapshot per Laravel request/job; no stale shared cache on policy publication. */
final class ModuleAccess
{
    private ?array $snapshot = null;
    private bool $loaded = false;

    public static function definitions(): array
    {
        static $definitions;
        return $definitions ??= json_decode(file_get_contents(config_path('module-access.json')), true, 512, JSON_THROW_ON_ERROR);
    }

    public static function baseline(): array
    {
        static $baseline;
        return $baseline ??= array_column(self::definitions(), 'defaults', 'key');
    }

    public function forget(): void
    {
        $this->loaded = false;
        $this->snapshot = null;
    }

    public function published(): ?array
    {
        if (! $this->loaded) {
            $value = DB::table('membership_module_access')->useWritePdo()->where('id', 1)->value('published');
            $this->snapshot = $value === null ? null : json_decode($value, true, 512, JSON_THROW_ON_ERROR);
            $this->loaded = true;
        }
        return $this->snapshot;
    }

    public static function value(string $plan, string $feature, mixed $legacy): mixed
    {
        $index = array_search($plan, ['free', 'plus', 'pro'], true);
        if ($index === false || ! array_key_exists($feature, self::baseline())) return is_array($legacy) ? [] : (is_int($legacy) ? 0 : false);
        $published = app(self::class)->published();
        return $published === null ? $legacy : ($published[$feature][$index] ?? (is_array($legacy) ? [] : (is_int($legacy) ? 0 : false)));
    }

    public static function enabled(string $plan, string $feature, bool $legacy = true): bool
    {
        return self::value($plan, $feature, $legacy) === true;
    }

    public static function option(string $plan, string $feature, int $option, array $legacy = []): bool
    {
        return in_array($option, self::value($plan, $feature, $legacy), true);
    }

    public static function memberEnabled(\App\Models\User $user, string $feature, string $legacyMinimum = 'free'): bool
    {
        $plan = app(CurrentMemberPlan::class)->code($user);
        return self::enabled($plan, $feature, MemberFeatureAccess::allows($plan, $legacyMinimum));
    }

    public static function refill(array $plan): bool
    {
        if (\App\Domain\Billing\Policies\FreeRelease::active()) return false;
        // Before the first publication, use the approved refill matrix, not the old paid-only rule.
        $defaults = self::baseline()['refill'];
        $index = array_search($plan['code'], ['free', 'plus', 'pro'], true);
        return self::enabled($plan['code'], 'refill', $index !== false && ($defaults[$index] ?? false) === true);
    }
}
