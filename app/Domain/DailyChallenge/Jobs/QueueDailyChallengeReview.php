<?php

namespace App\Domain\DailyChallenge\Jobs;

use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Support\AiFailure;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Models\ScenarioResponse;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Ramsey\Uuid\Uuid;
use Throwable;

final class QueueDailyChallengeReview implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public readonly int $responseId) {}

    public function handle(AiGateway $gateway, DailyChallengeSettings $policy): void
    {
        $response = ScenarioResponse::query()->with('user')->find($this->responseId);
        if (! $response || $response->parent_id || ! $response->user
            || $response->ai_review_status !== 'queued') {
            return;
        }
        $settings = $policy->get();
        if (! $settings->auto_review || ! $policy->isReviewReady()) {
            $this->failReview(! $settings->auto_review || ! config('pm-ai.enabled') ? 'FEATURE_DISABLED' : 'PROVIDER_NOT_CONFIGURED');
            return;
        }
        // The initial request remains stable across queue-delivery retries. A separately
        // authorized recovery can create a NEW idempotent attempt only after every prior
        // request has reached a terminal failed state. Never replay ambiguous provider calls.
        $requests = DB::table('ai_requests')
            ->where('feature_code', 'daily_challenge_review')
            ->where('subject_type', 'scenario_response')
            ->where('subject_id', $response->id);
        if ((clone $requests)->whereNotIn('status', ['failed', 'cancelled'])->exists()) {
            return;
        }
        $priorCount = (clone $requests)->count();
        // Preserve the deployed namespace across the rebrand for existing request deduplication and locks.
        $clientKey = 'pm-circle:daily-challenge-response:'.$response->id;
        if ($priorCount > 0) {
            $clientKey .= ':recovery:'.$priorCount;
        }
        try {
            $gateway->submit($response->user, [
                'client_request_key' => Uuid::uuid5(Uuid::NAMESPACE_DNS, $clientKey)->toString(),
                'feature' => 'daily_challenge_review',
                'subject' => ['response_id' => $response->id],
                'accepted_max_credits' => 0,
            ]);
        } catch (AiFailure $e) {
            $this->failReview($e->safeCode);
            // Fail closed. Community content must remain saved if provider admission is unavailable.
            report(new \RuntimeException('Daily Challenge review admission rejected: '.$e->safeCode));
        } catch (Throwable $e) {
            // Transient infrastructure failures may be retried without duplicate AI requests.
            throw $e;
        }
    }

    public function failed(?Throwable $exception): void
    {
        $this->failReview('QUEUE_JOB_FAILED');
    }

    private function failReview(string $code): void
    {
        DB::table('scenario_responses')->where('id', $this->responseId)
            ->whereNull('deleted_at')->where('ai_review_status', 'queued')->whereNull('ai_score')
            ->update(['ai_review_status' => 'failed', 'ai_review_error_code' => $code, 'updated_at' => now()]);
    }
}
