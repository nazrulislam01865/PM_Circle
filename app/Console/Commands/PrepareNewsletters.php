<?php

namespace App\Console\Commands;

use App\Domain\Newsletter\Services\NewsletterMessages;
use App\Domain\Newsletter\Services\NewsletterNotifier;
use App\Domain\Newsletter\Services\NewsletterPipeline;
use App\Domain\Newsletter\Services\NewsletterReadiness;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Domain\Newsletter\Services\NewsletterSchedule;
use App\Domain\Newsletter\Services\NewsletterSettings;
use App\Support\WorkerHeartbeat;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class PrepareNewsletters extends Command
{
    protected $signature = 'newsletter:prepare';

    protected $description = 'Start due newsletter runs and publish approved issues on time';

    public function handle(NewsletterSettings $policy, NewsletterPipeline $pipeline, NewsletterReview $review): int
    {
        if (! config('newsletter.enabled') || ! NewsletterSettings::installed()) {
            return self::SUCCESS;
        }
        WorkerHeartbeat::beat(NewsletterReadiness::SCHEDULER);
        foreach ([['running', 15, 'RUN_INTERRUPTED'], ['queued', 60, 'QUEUE_NOT_RUNNING']] as [$status, $minutes, $code]) {
            foreach (DB::table('newsletter_runs')->where('status', $status)->where('updated_at', '<', now()->subMinutes($minutes))->get(['id', 'kind']) as $run) {
                $closed = DB::table('newsletter_runs')->where('id', $run->id)->where('status', $status)->update(['status' => 'failed', 'outcome' => 'failed', 'error_code' => $code, 'finished_at' => now(), 'updated_at' => now()]);
                if (! $closed) {
                    continue;
                }
                NewsletterNotifier::send('failed:'.$run->id, 'Newsletter run failed', NewsletterMessages::describe($code));
                if ($run->kind === 'auto') {
                    $pipeline->breaker($code);
                }
            }
        }
        $record = $policy->record();
        $settings = $policy->get($record);
        if ($record->automation_active && $settings['mode'] === 'auto') {
            $now = CarbonImmutable::now();
            // Slots that passed before automation was started are history, not work to catch up on.
            $from = max($now->subMinutes(config('newsletter.grace_minutes')), CarbonImmutable::parse($record->automation_changed_at, 'UTC'));
            foreach (NewsletterSchedule::between($settings, $from, $now->addMinutes(config('newsletter.lead_minutes'))) as $slot) {
                if ($pipeline->queue('auto', [], $slot)) {
                    $this->info('Queued newsletter slot '.$slot->toIso8601String());
                }
            }
        }
        $published = $review->publishDue();
        if ($published) {
            $this->info("Published $published newsletter issue(s).");
        }

        return self::SUCCESS;
    }
}
