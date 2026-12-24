<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Logical member requests only: staff editorial generation is never a member allowance. */
final class AiMemberPeriodLimits
{
    public const ALL = 'all';
    public const ZONE = 'Asia/Dhaka';

    public static function features(): array
    {
        return [self::ALL, ...array_keys(array_filter(AiFeatureCatalog::FEATURES,
            fn (array $definition) => $definition['min_plan'] !== 'staff')), 'resume_extract'];
    }

    public static function window(string $period): array
    {
        $now = Carbon::now(self::ZONE);
        [$start, $end] = match ($period) {
            'day' => [$now->copy()->startOfDay(), $now->copy()->startOfDay()->addDay()],
            'week' => [$now->copy()->startOfWeek(CarbonInterface::MONDAY), $now->copy()->startOfWeek(CarbonInterface::MONDAY)->addWeek()],
            'month' => [$now->copy()->startOfMonth(), $now->copy()->startOfMonth()->addMonth()],
        };
        return [$start->utc(), $end->utc()];
    }

    /** Called under the locked member row, after entitlements and before financial or provider work.
     * Member-specific policies replace the matching plan scope. The global AND feature rule apply.
     * Pending/unknown jobs reserve full configured output; completed ones count actual output.
     * Failed/cancelled jobs are not counted as replies; their billed output is still accounted.
     */
    public static function admit(int $userId, string $plan, string $feature, int $ceiling): bool
    {
        $audience = 'member:'.$userId;
        $rows = DB::table('ai_member_period_limits')->whereIn('audience', $plan === 'free' ? [$audience, 'free'] : [$audience])
            ->whereIn('feature', [self::ALL, $feature])->get()->groupBy('feature');
        foreach ($rows as $scope => $rules) {
            $rule = $rules->firstWhere('audience', $audience) ?? $rules->first();
            [$start, $end] = self::window($rule->period);
            $usage = DB::table('ai_requests')->where('user_id', $userId)
                ->where('created_at', '>=', $start)->where('created_at', '<', $end)
                ->where(fn ($q) => $q->whereNull('subject_type')->orWhere('subject_type', '!=', 'feature_connection_test'))
                ->when($scope !== self::ALL, fn ($q) => $q->where('feature_code', $scope))
                ->selectRaw("COALESCE(SUM(CASE WHEN status IN ('failed','cancelled') THEN 0 ELSE 1 END), 0) AS replies")
                ->selectRaw("COALESCE(SUM(CASE WHEN status IN ('completed','failed','cancelled') THEN output_tokens ELSE max_output_tokens END), 0) AS tokens")
                ->first();
            if ((int) $usage->replies >= (int) $rule->responses
                || ($rule->output_tokens !== null && ($ceiling < 1 || (int) $usage->tokens + $ceiling > (int) $rule->output_tokens))) {
                throw new AiFailure('MEMBER_PERIOD_LIMIT_REACHED', 429, details: [
                    'period' => $rule->period, 'resets_at' => $end->toIso8601String(),
                ]);
            }
        }
        return $rows->has($feature);
    }
}
