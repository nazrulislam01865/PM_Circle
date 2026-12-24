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
    public static function admit(int $userId, string $plan, string $feature, int $ceiling, ?array &$tokenRoom = null): bool
    {
        $tokenRoom = null;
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
                ->selectRaw("COALESCE(SUM(CASE WHEN status IN ('completed','failed','cancelled') THEN output_tokens ELSE COALESCE(member_period_output_hold, max_output_tokens) END), 0) AS tokens")
                ->first();
            $periodDetails = ['period' => $rule->period, 'resets_at' => $end->toIso8601String()];
            if ((int) $usage->replies >= (int) $rule->responses) {
                throw new AiFailure('MEMBER_PERIOD_LIMIT_REACHED', 429, details: $periodDetails);
            }
            if ($rule->output_tokens !== null) {
                $remaining = (int) $rule->output_tokens - (int) $usage->tokens;
                if ($tokenRoom === null || $remaining < $tokenRoom['remaining']) {
                    $tokenRoom = ['remaining' => $remaining, 'details' => $periodDetails];
                }
            }
        }
        self::assertOutputFits($tokenRoom, $ceiling);
        return $rows->has($feature);
    }

    /** The first check uses the generation ceiling. The final check uses all pinned route
     * safety stages, before the first budget/credit reservation and before queue dispatch. */
    public static function assertOutputFits(?array $tokenRoom, int $ceiling): void
    {
        if ($tokenRoom !== null && ($ceiling < 1 || $ceiling > $tokenRoom['remaining'])) {
            throw new AiFailure('MEMBER_PERIOD_LIMIT_REACHED', 429, details: $tokenRoom['details']);
        }
    }
}
