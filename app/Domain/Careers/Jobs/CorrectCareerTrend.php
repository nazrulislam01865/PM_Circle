<?php

namespace App\Domain\Careers\Jobs;

use App\Domain\Careers\Services\CareerTrendResearchQueue;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

final class CorrectCareerTrend implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;
    public int $timeout = 30;

    public function __construct(public readonly int $draftId, public readonly int $requestId) {}

    public function handle(CareerTrendResearchQueue $queue): void
    {
        if (! config('insights.enabled')) return;
        $queue->correct($this->draftId, $this->requestId);
    }
}
