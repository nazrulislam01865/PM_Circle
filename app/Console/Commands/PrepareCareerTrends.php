<?php

namespace App\Console\Commands;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Careers\Services\CareerTrendSchedule;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

final class PrepareCareerTrends extends Command
{
    protected $signature = 'ai:prepare-trends';
    protected $description = 'Prepare scheduled Career Trends drafts and release approved reports';

    public function handle(CareerTrendSettings $policy, AiEditorialService $editorial, AiAdminAccess $access): int
    {
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) return self::SUCCESS;
        $settings = $policy->get();
        if ($settings['cover_enabled']) {
            DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('cover_status', 'running')
                ->where('updated_at', '<', now()->subMinutes(5))->update(['cover_status' => 'unknown', 'cover_error_code' => 'IMAGE_JOB_INTERRUPTED', 'updated_at' => now()]);
            $ids = app(\App\Domain\AI\Services\EditorialImageConnection::class)->ready() ? DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->whereIn('status', ['pending_review', 'approved'])
                ->whereNotNull('payload_encrypted')->whereNull('cover_status')->orderByDesc('id')->limit(5)->pluck('id') : [];
            foreach ($ids as $id) \App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover::dispatch((int) $id, 'trend_draft')->onQueue(config('pm-ai.editorial_queue'));
        }
        if (! $settings['automation_enabled']) return self::SUCCESS;

        // Only human-approved scheduled drafts can be published automatically.
        $approved = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')
            ->where('slot_key', 'like', 'trend-scheduled:%')->where('status', 'approved')
            ->where('publication_at', '<=', now())->orderBy('id')->limit(20)->get(['id', 'reviewed_by']);
        foreach ($approved as $draft) {
            $actor = User::find($draft->reviewed_by);
            if (! $actor || ! $access->allows($actor, 'ai.manage_editorial')) continue;
            try {
                $editorial->publish($actor, $draft->id, 'Scheduled publication of previously approved trend report');
            } catch (AiFailure $failure) {
                $this->warn($failure->safeCode);
            } catch (Throwable $failure) {
                report(new \RuntimeException('Career Trends publication failed for draft '.$draft->id.' ('.$failure::class.').'));
            }
        }

        $publication = CareerTrendSchedule::due($settings, now());
        if (! $publication) return self::SUCCESS;
        $slot = CareerTrendSchedule::slot($publication);
        if (DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('slot_key', $slot)->exists()) return self::SUCCESS;
        $sources = DB::table('trend_sources')->where('rights_status', 'verified')
            ->whereBetween('published_at', [now()->subDays((int) $settings['lookback_days']), now()])
            ->orderByDesc('published_at')->orderByDesc('id')->limit(8)->pluck('id')->all();
        if (count($sources) < (int) $settings['minimum_sources']) {
            $this->warn('INSUFFICIENT_SOURCES: no AI request was queued for '.$slot);
            return self::SUCCESS;
        }
        try {
            $editorial->createTrendDraft($sources, $slot, null, $publication);
            $this->info('Prepared '.$slot);
        } catch (AiFailure $failure) {
            $this->warn($failure->safeCode);
        } catch (Throwable $failure) {
            report(new \RuntimeException('Career Trends admission failed for '.$slot.' ('.$failure::class.').'));
            return self::FAILURE;
        }
        return self::SUCCESS;
    }
}
