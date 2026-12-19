<?php

namespace App\Domain\Newsletter\Jobs;

use App\Domain\Newsletter\Services\NewsletterMessages;
use App\Domain\Newsletter\Services\NewsletterNotifier;
use App\Domain\Newsletter\Services\NewsletterPipeline;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Throwable;

final class RunNewsletterPipeline implements ShouldQueue
{
    use Queueable;

    /** Paid work is never replayed by the queue; the pipeline owns its own bounded retries. */
    public int $tries = 1;

    public int $timeout = 175;

    public function __construct(public readonly int $runId) {}

    public function handle(NewsletterPipeline $pipeline): void
    {
        $pipeline->run($this->runId);
    }

    public function failed(?Throwable $failure): void
    {
        $changed = DB::table('newsletter_runs')->where('id', $this->runId)->whereIn('status', ['queued', 'running'])
            ->update(['status' => 'failed', 'outcome' => 'failed', 'error_code' => 'RUN_INTERRUPTED', 'finished_at' => now(), 'updated_at' => now()]);
        if ($changed) {
            NewsletterNotifier::send('failed:'.$this->runId, 'Newsletter run failed', NewsletterMessages::describe('RUN_INTERRUPTED'));
        }
    }
}
