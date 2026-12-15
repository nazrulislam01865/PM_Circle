<?php

namespace App\Domain\AI\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/** Shared member wallet reporting; provider token quotas are not spendable credits. */
final class MemberAiUsage
{
    public function summary(User $user, bool $includeActivity = true, bool $includeSources = false): array
    {
        app(AiMemberAllowance::class)->sync($user);
        $now = now();
        $balance = app(AiCreditService::class)->allocationSummary((int) $user->id, $includeSources);
        $start = $now->copy()->setTimezone('Asia/Dhaka')->startOfMonth()->utc();
        $end = $start->copy()->setTimezone('Asia/Dhaka')->addMonthNoOverflow()->utc();
        $activity = $includeActivity ? DB::table('ai_requests')->where('user_id', $user->id)
            ->where('status', 'completed')->where('completed_at', '>=', $start)->where('completed_at', '<', $end)
            ->groupBy('feature_code')->select('feature_code')
            ->selectRaw('COALESCE(SUM(final_charge), 0) AS credits, COALESCE(SUM(input_tokens + output_tokens), 0) AS tokens, COUNT(*) AS requests')
            ->orderBy('feature_code')->get()->map(static fn ($row) => [
                'kind' => $row->feature_code, 'feature_code' => $row->feature_code,
                'credits' => (int) $row->credits, 'tokens' => (int) $row->tokens, 'requests' => (int) $row->requests,
            ])->all() : [];
        return ['configured' => true, ...$balance,
            'activity' => $activity, 'periodStart' => $start->toISOString(), 'periodEnd' => $end->toISOString()];
    }
}
