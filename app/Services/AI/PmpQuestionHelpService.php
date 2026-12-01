<?php

namespace App\Services\AI;

use Illuminate\Support\Facades\DB;

/** Retired legacy provider; historical token ledger remains readable. */
final class PmpQuestionHelpService
{
    public function enabled(): bool
    {
        return false;
    }

    /** An administrator-configured one-time initial grant; unique reference prevents duplicates. */
    public function ensureInitialGrant(int $userId, string $plan): void
    {
        if (! $this->enabled()) {
            return;
        }
        $tokens = (int) config('pm-pmp.initial_tokens.'.$plan, 0);
        if ($tokens <= 0) {
            return;
        }
        DB::table('pmp_ai_credit_events')->insertOrIgnore([
            'user_id' => $userId, 'kind' => 'allocation', 'tokens' => $tokens,
            'reference' => 'initial-pmp-credits', 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    /** Bounded, grouped ledger query; never display fictitious prototype balances. */
    public function summary(int $userId): array
    {
        $rows = DB::table('pmp_ai_credit_events')->where('user_id', $userId)
            ->groupBy('kind')->select('kind')->selectRaw('SUM(tokens) AS amount')->get();
        $allocated = max(0, (int) $rows->where('kind', 'allocation')->sum('amount'));
        $used = max(0, -(int) $rows->where('kind', '!=', 'allocation')->sum('amount'));
        return [
            'allocated' => $allocated, 'used' => $used,
            'remaining' => max(0, $allocated - $used),
            'activity' => $rows->where('kind', '!=', 'allocation')->map(fn ($row) => [
                'kind' => $row->kind, 'tokens' => max(0, -(int) $row->amount),
            ])->values()->all(),
        ];
    }

    /**
     * $question is a server-loaded published question for an owned, completed attempt.
     * Only the question and answer choices are sent to OpenAI: no member profile or email.
     */
    public function explain(int $userId, int $attemptId, int $questionId, object $question, ?string $chosen): array
    {
        abort(503, 'Use the centralized AI question tutor.');
    }
}
