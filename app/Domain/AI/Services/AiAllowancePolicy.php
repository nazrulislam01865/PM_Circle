<?php

namespace App\Domain\AI\Services;

use Illuminate\Support\Facades\DB;
use App\Domain\Billing\Actions\SetTemporaryMembership;

final class AiAllowancePolicy
{
    public static function paid(object $row): bool
    {
        return (bool) ($row->auto_issue ?? config('pm-ai.subscription_grants_enabled'));
    }

    public static function complimentary(object $row): bool
    {
        return SetTemporaryMembership::enabled() && (bool) ($row->include_complimentary ?? config('pm-ai.allow_demo_credit_grants'));
    }

    public static function allowsComplimentary(string $plan): bool
    {
        $row = DB::table('ai_plan_allowances')->where('plan_code', $plan)->where('active_from_utc', '<=', now())
            ->orderByDesc('active_from_utc')->orderByDesc('version')->first();
        return $row ? self::complimentary($row) : (bool) config('pm-ai.allow_demo_credit_grants') && SetTemporaryMembership::enabled();
    }
}
