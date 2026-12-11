<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Jobs\ExecuteAiRequest;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\ProviderHttpFailure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Defers the same request and reservation; no worker sleeps or new member charges. */
final class AiExecutionRetry
{
    public const MAX_ATTEMPTS = 3;

    public static function delay(int $attempt, int $retryAfter, int $jitter): int
    {
        return max($retryAfter, min(300, 30 * (2 ** min(4, max(0, $attempt - 1)))) + max(0, min(10, $jitter)));
    }

    public function defer(object $request, AiFailure $failure): bool
    {
        $attempt = (int) $request->execution_attempts;
        if ($attempt >= self::MAX_ATTEMPTS || ! ProviderHttpFailure::canDefer($failure)
            || in_array($request->subject_type, ['feature_connection_test', 'trend_connection_test'], true)) {
            return false;
        }
        // Retain the original provider and member budget holds. A later stage that has paid
        // usage never reaches this branch, so no successful generation is replayed.
        $seconds = self::delay($attempt, (int) ($failure->details['retry_after_seconds'] ?? 60), random_int(0, 10));
        // Long provider restrictions should not hold a member's balance for days. The
        // credential guard still honors the full duration, even after this request fails.
        if ($seconds > (int) config('pm-ai.lease_seconds', 300)) return false;
        $due = now()->addSeconds($seconds);
        $sync = config('queue.default') === 'sync';
        $lease = $sync ? $due : $due->copy()->addSeconds((int) config('pm-ai.lease_seconds'));
        $updated = DB::table('ai_requests')->where('id', $request->id)->where('status', 'running')
            ->where('execution_attempts', $attempt)->update([
                'status' => 'queued', 'error_code' => $failure->safeCode, 'retry_at' => $due,
                'lease_until' => $lease, 'routing_snapshot' => $request->routing_snapshot,
                'updated_at' => now(),
            ]);
        if (! $updated) return false;
        // The durable outbox recovers a failed dispatch; synchronous queues cannot delay.
        if (! $sync) {
            try {
                ExecuteAiRequest::dispatch((int) $request->id, ExecuteAiRequest::timeoutFor($request->feature_code))
                    ->onQueue(ExecuteAiRequest::queueFor($request->feature_code))->delay($due)->afterCommit();
            } catch (Throwable) {
                Log::warning('AI delayed delivery will be recovered by the outbox', ['request_id' => $request->id]);
            }
        }
        return true;
    }
}
