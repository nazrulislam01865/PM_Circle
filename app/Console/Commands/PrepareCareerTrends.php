<?php

namespace App\Console\Commands;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Careers\Services\CareerTrendSchedule;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\Careers\Services\CareerTrendSourceSelector;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

final class PrepareCareerTrends extends Command
{
    protected $signature = 'ai:prepare-trends';
    protected $description = 'Prepare scheduled Career Trends drafts and release approved reports';

    public function handle(CareerTrendSettings $policy, AiEditorialService $editorial, AiAdminAccess $access, CareerTrendSourceSelector $selector): int
    {
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) return self::SUCCESS;
        $settings = $policy->get();
        app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->recover();
        app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->retryRejectedOutput();
        if ($settings['cover_enabled']) {
            DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('cover_status', 'running')
                ->where('updated_at', '<', now()->subMinutes(5))->update(['cover_status' => 'unknown', 'cover_error_code' => 'IMAGE_JOB_INTERRUPTED', 'updated_at' => now()]);
            $covers = app(\App\Domain\Careers\Services\CareerTrendCoverWorkflow::class);
            $ids = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->whereIn('status', ['pending_review', 'approved'])
                ->whereNotNull('payload_encrypted')->where(fn ($q) => $q->whereNull('trend_quality')->orWhereRaw("CAST(trend_quality->>'score' AS INTEGER) >= CAST(trend_quality->>'minimum' AS INTEGER)"))
                ->whereNull('cover_status')->orderBy('id')->limit(5)->pluck('id');
            foreach ($ids as $id) $covers->queue((int) $id);
            $queued = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('cover_status', 'queued')
                ->whereIn('status', ['pending_review', 'approved', 'published'])->where('updated_at', '<', now()->subMinute())->orderBy('id')->limit(5)->get(['id', 'status']);
            foreach ($queued as $row) {
                $articleId = $row->status === 'published' ? \App\Domain\Trends\TrendCover::publishedArticleId((int) $row->id) : null;
                if ($row->status !== 'published' || $articleId) $covers->dispatch((int) $row->id, $articleId);
            }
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
        if ($settings['automatic_research']) {
            try { app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->admit($slot, null, $publication); }
            catch (AiFailure $failure) { $this->warn($failure->safeCode); }
            return self::SUCCESS;
        }
        $sources = $selector->select($settings);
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
