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
    // Stable policy keys, not executable provider features. Historic lesson-scoped Ask AI records
    // also count towards courses; see the query below. General Ask AI stays distinct.
    public const GROUPS = [
        'group:pmp' => ['pmp_explain', 'pmp_followup'],
        'group:course' => [AiFeatureCatalog::STARTING_POINT, AiFeatureCatalog::LESSON_ASSISTANT],
        'group:resume' => ['resume_analyze', 'resume_rewrite', 'resume_extract'],
        'group:scenario' => ['scenario_review', 'scenario_comment_review'],
    ];
    public const ZONE = 'Asia/Dhaka';

    public static function planAudience(string $plan): string
    {
        return $plan === 'free' ? 'free' : 'plan:'.$plan;
    }

    public static function features(): array
    {
        return [self::ALL, ...array_keys(self::GROUPS), ...array_keys(array_filter(AiFeatureCatalog::FEATURES,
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
     * Member-specific policies replace the matching plan scope. Global, module and exact feature limits all apply.
     * Pending/unknown jobs reserve full configured output; completed ones count actual output.
     * Failed/cancelled jobs are not counted as replies; their billed output is still accounted.
     */
    public static function admit(int $userId, string $plan, string $feature, int $ceiling, ?array &$tokenRoom = null): bool
    {
        $tokenRoom = null;
        $audience = 'member:'.$userId;
        $groups = array_keys(array_filter(self::GROUPS, fn (array $members) => in_array($feature, $members, true)));
        $rows = DB::table('ai_member_period_limits')->whereIn('audience', [$audience, self::planAudience($plan)])
            ->whereIn('feature', [self::ALL, ...$groups, $feature])->get()->groupBy('feature');
        foreach ($rows as $scope => $rules) {
            $rule = $rules->firstWhere('audience', $audience) ?? $rules->first();
            [$start, $end] = self::window($rule->period);
            $usage = self::usageIn($userId, $start, $end)
                ->when($scope !== self::ALL, function ($q) use ($scope): void {
                    $q->where(function ($features) use ($scope): void {
                        $features->whereIn('feature_code', self::GROUPS[$scope] ?? [$scope]);
                        // Modern lesson clients are normalized to lesson_ai_assistant by
                        // AiGateway. Only historically lesson-scoped ask_ai rows count here.
                        if ($scope === 'group:course') {
                            $features->orWhere(fn ($legacy) => $legacy->where('feature_code', 'ask_ai')
                                ->where(fn ($lesson) => $lesson->where('subject_type', 'like', 'lesson:%')
                                    ->orWhere('subject_type', 'like', 'lprac:%')));
                        }
                    });
                })
                ->selectRaw(self::COUNTS)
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

    // Both this meter and admission use the same request states, reservation amounts,
    // date boundaries, member owner and diagnostic exclusions.
    private const COUNTS = "COALESCE(SUM(CASE WHEN status IN ('failed','cancelled') THEN 0 ELSE 1 END), 0) AS replies, COALESCE(SUM(CASE WHEN status IN ('completed','failed','cancelled') THEN output_tokens ELSE COALESCE(member_period_output_hold, max_output_tokens) END), 0) AS tokens";

    private static function usageIn(int $userId, CarbonInterface $start, CarbonInterface $end): \Illuminate\Database\Query\Builder
    {
        return DB::table('ai_requests')->where('user_id', $userId)
            ->where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->where(fn ($q) => $q->whereNull('subject_type')->orWhere('subject_type', '!=', 'feature_connection_test'));
    }

    /** At most one grouped ledger query per reset period, independent of the number of rules. */
    public static function summary(int $userId, string $plan): array
    {
        $audience = 'member:'.$userId;
        $rules = DB::table('ai_member_period_limits')->whereIn('audience', [$audience, self::planAudience($plan)])
            ->whereIn('feature', self::features())->get()->groupBy('feature')
            ->map(fn ($options) => $options->firstWhere('audience', $audience) ?? $options->first());
        $result = [];
        foreach ($rules->groupBy('period') as $period => $limits) {
            [$start, $end] = self::window($period);
            $legacyCourse = "CASE WHEN feature_code = 'ask_ai' AND (subject_type LIKE 'lesson:%' OR subject_type LIKE 'lprac:%') THEN 1 ELSE 0 END";
            $ledger = self::usageIn($userId, $start, $end)->select('feature_code')
                ->selectRaw($legacyCourse.' AS legacy_course, '.self::COUNTS)
                ->groupBy('feature_code')->groupByRaw($legacyCourse)->get();
            foreach ($limits as $rule) {
                $scope = $rule->feature;
                $entries = $ledger->filter(fn ($row) => $scope === self::ALL
                    || in_array($row->feature_code, self::GROUPS[$scope] ?? [$scope], true)
                    || ($scope === 'group:course' && (int) $row->legacy_course === 1));
                $result[] = ['feature' => $scope, 'period' => $period, 'resets_at' => $end->toIso8601String(),
                    'personal' => $rule->audience === $audience, 'responses' => (int) $rule->responses,
                    'used_responses' => (int) $entries->sum('replies'),
                    'output_tokens' => $rule->output_tokens === null ? null : (int) $rule->output_tokens,
                    'used_output_tokens' => (int) $entries->sum('tokens')];
            }
        }
        return $result;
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
