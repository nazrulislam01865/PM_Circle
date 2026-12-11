<?php

namespace App\Console\Commands;

use App\Domain\AI\Jobs\ExecuteAiRequest;
use App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover;
use App\Jobs\ExtractResumeDraft;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;
use Throwable;

/** Configuration-only preflight; never queues work, sends a provider call or changes data. */
final class CheckAiRelease extends Command
{
    protected $signature = 'ai:release-check {--worker-timeout=120 : Actual configured AI worker timeout in seconds}';
    protected $description = 'Check centralized AI queue, lease, cache and migration configuration before release';

    public function handle(): int
    {
        $timeout = filter_var($this->option('worker-timeout'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 3600]]);
        if ($timeout === false) {
            $this->error('Provide the actual worker timeout in seconds (1-3600).');
            return self::FAILURE;
        }
        $queue = (string) config('queue.default');
        $driver = config('queue.connections.'.$queue.'.driver');
        $retryAfter = (int) config('queue.connections.'.$queue.'.retry_after');
        $interactive = (string) config('pm-ai.queue');
        $editorial = (string) config('pm-ai.editorial_queue');
        $resume = (string) config('pm-ai.resume_extract_queue');
        $maximumJobTimeout = max((new GenerateDailyChallengeCover(0))->timeout, (new ExtractResumeDraft(0, '', ''))->timeout,
            ExecuteAiRequest::timeoutFor('scenario_generate'), ExecuteAiRequest::timeoutFor('daily_challenge_review'));
        $cacheDriver = config('cache.stores.'.config('cache.default').'.driver');
        $lease = (int) config('pm-ai.lease_seconds');
        $production = app()->environment('production');
        $checks = [
            'Asynchronous database or Redis queue' => in_array($driver, ['database', 'redis'], true),
            'Separate interactive and editorial queue names' => $interactive !== '' && $editorial !== '' && $interactive !== $editorial && ! in_array('default', [$interactive, $editorial], true),
            'Resume extraction uses a monitored AI queue' => in_array($resume, [$interactive, $editorial], true),
            'Worker timeout covers configured AI jobs' => $timeout >= $maximumJobTimeout,
            'Queue retry_after exceeds worker and job timeout' => $retryAfter > max($timeout, $maximumJobTimeout),
            'AI lease exceeds worker timeout' => $lease > max($timeout, $maximumJobTimeout),
            'Shared assistant allowance enabled' => (bool) config('pm-ai.shared_assistant_allowance', true),
            'Shared cache driver for multiple processes' => in_array($cacheDriver, ['redis', 'database'], true),
            'Redis queue and cache in production' => ! $production || ($driver === 'redis' && $cacheDriver === 'redis'),
            'Local-only Daily Challenge safety bypass disabled in production' => ! $production || ! config('pm-ai.daily_challenge_skip_generation_moderation'),
        ];
        try {
            $checks['Phase 1-2 request columns and Phase 5 telemetry table exist'] = Schema::hasColumns('ai_requests', ['execution_attempts', 'retry_at']) && Schema::hasTable('ai_provider_calls');
        } catch (Throwable) {
            $checks['Phase 1-2 request columns and Phase 5 telemetry table exist'] = false;
        }
        foreach ($checks as $label => $passed) {
            if ($passed) $this->info('PASS: '.$label);
            else $this->error('FAIL: '.$label);
        }
        $this->line('Queues: '.$interactive.' / '.$editorial.'; retry_after: '.$retryAfter.'s; lease: '.$lease.'s.');
        $this->line('This checks saved configuration only. Verify actual worker arguments, scheduler and staging results separately.');
        return in_array(false, $checks, true) ? self::FAILURE : self::SUCCESS;
    }
}
