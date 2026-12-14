<?php

namespace App\Domain\AI\Jobs;

use App\Domain\AI\Services\AiExecutionService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

final class ExecuteAiRequest implements ShouldQueue
{
    use Queueable;

    public int $tries = 1; // Ambiguous provider timeouts must never cause blind retries.
    public const DAILY_REVIEW_TIMEOUT = 80;

    public int $timeout = 65;

    public function __construct(public readonly int $requestId, int $timeout = 65)
    {
        $this->timeout = $timeout;
    }

    public static function timeoutFor(string $feature): int
    {
        return match ($feature) {
            'scenario_generate' => 80,
            'trend_draft' => 110,
            'daily_challenge_review' => self::DAILY_REVIEW_TIMEOUT,
            default => 65,
        };
    }

    public static function queueFor(string $feature): string
    {
        return (string) config(in_array($feature, ['scenario_generate', 'trend_draft'], true) ? 'pm-ai.editorial_queue' : 'pm-ai.queue');
    }

    public function handle(AiExecutionService $service): void
    {
        $service->execute($this->requestId);
    }

    public function failed(Throwable $e): void
    {
        // This is a terminal queue failure; exception contents are not exposed to members.
        app(AiExecutionService::class)->fail($this->requestId, 'QUEUE_JOB_FAILED');
    }
}
