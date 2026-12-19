<?php

namespace App\Domain\Careers\Jobs;

use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\Careers\Services\InsightFeedIngestion;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Throwable;

final class IngestInsightFeeds implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;
    public int $timeout = 110;

    public function handle(CareerTrendSettings $policy, InsightFeedIngestion $feeds): void
    {
        if (! config('insights.enabled')) return;
        $settings = $policy->get();
        if (! $settings['rss_enabled']) return;
        $lock = Cache::lock('pm:insights:rss-ingestion', 120);
        if (! $lock->get()) return;
        try {
            foreach (InsightFeedIngestion::urls($settings) as $url) {
                if (! InsightFeedIngestion::allowedUrl($url, $settings)) continue;
                try {
                    $count = $feeds->ingest($url, $settings);
                    $result = ['ok'=>true,'added'=>$count,'checked_at'=>now()->toIso8601String()];
                } catch (Throwable $failure) {
                    $result = ['ok'=>false,'checked_at'=>now()->toIso8601String()];
                    report(new \RuntimeException('Insights feed ingestion failed ('.$failure::class.').'));
                }
                Cache::put('pm:insights:rss-status:'.hash('sha256', $url), $result, now()->addDays(2));
            }
        } finally {
            $lock->release();
        }
    }
}
