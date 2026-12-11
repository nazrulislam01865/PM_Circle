<?php

namespace App\Domain\Careers\Jobs;

use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Careers\Services\CareerTrendResearch;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Throwable;

final class ResearchCareerTrend implements ShouldQueue
{
    use Queueable;
    public int $tries = 1;
    public int $timeout = 65;

    public function __construct(public readonly int $draftId) {}

    public function handle(CareerTrendResearch $research, AiEditorialService $editorial): void
    {
        $row = DB::transaction(function () {
            $row = DB::table('ai_editorial_drafts')->where('id',$this->draftId)->where('feature','trend_draft')->lockForUpdate()->first();
            if (! $row || $row->status !== 'research_queued' || $row->request_id || Carbon::parse($row->trend_research_due_at)->isFuture()) return null;
            DB::table('ai_editorial_drafts')->where('id',$row->id)->update(['status'=>'researching','trend_research_attempts'=>$row->trend_research_attempts+1,'trend_research_error'=>null,'trend_research_diagnostics'=>null,'updated_at'=>now()]);
            return $row;
        },3);
        if (! $row) return;
        $settings = [];
        try {
            if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) throw new AiFailure('FEATURE_DISABLED',503);
            $input = json_decode(Crypt::decryptString($row->trend_research_context), true, 512, JSON_THROW_ON_ERROR);
            $settings = \App\Domain\Careers\Services\CareerTrendSettings::normalize($input['settings']);
            $sources = $research->discover($settings, $input['brief'], $row->id, (int) $row->generation_attempts > 0 || $row->trend_research_error === 'TREND_RESEARCH_ENRICHING');
            if (count($sources) < (int)$settings['minimum_sources']) throw new AiFailure('INSUFFICIENT_SOURCES',422);
            // A second complementary search can improve thin evidence before the first generation.
            // Diversity is a preference, not an extra mandatory source quota.
            if (($settings['research_retry'] ?? false) && (int)$row->trend_research_attempts === 0
                && (int)$settings['research_attempts'] > 1 && count($sources) < (int)$settings['max_sources']
                && DB::table('trend_sources')->whereIn('id',$sources)->distinct()->count('publisher') < 2) {
                $due = now()->addSeconds(2);
                $updated = DB::table('ai_editorial_drafts')->where('id',$row->id)->where('status','researching')->whereNull('request_id')->update([
                    'status'=>'research_queued','trend_research_error'=>'TREND_RESEARCH_ENRICHING','trend_research_due_at'=>$due,'updated_at'=>now(),
                ]);
                if ($updated) self::dispatch($this->draftId)->onQueue(config('pm-ai.editorial_queue'))->delay($due);
                return;
            }
            // Source IDs and admission are committed atomically. No request exists before this point.
            DB::transaction(function () use ($row,$sources,$input,$settings,$editorial) {
                $current = DB::table('ai_editorial_drafts')->where('id',$row->id)->lockForUpdate()->first();
                if ($current->status !== 'researching' || $current->request_id) return;
                DB::table('ai_editorial_drafts')->where('id',$row->id)->update(['status'=>'queued','source_refs_json'=>json_encode($sources),'trend_research_due_at'=>null,'updated_at'=>now()]);
                $editorial->createTrendDraft($sources,$row->slot_key,$input['brief'],$row->publication_at ? Carbon::parse($row->publication_at,'UTC')->setTimezone($settings['timezone']) : null,$settings);
            },3);
        } catch (AiFailure $e) {
            $this->recordFailure($e->safeCode, $settings, (int)$row->trend_research_attempts+1, $e->details);
        } catch (Throwable $e) {
            report(new \RuntimeException('Career Trends research failed for draft '.$this->draftId.' ('.$e::class.').'));
            $this->recordFailure('TREND_RESEARCH_FAILED', $settings, (int)$row->trend_research_attempts+1);
        }
    }

    private function recordFailure(string $code, array $settings, int $attempt, array $diagnostics = []): void
    {
        $currentPolicy = app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get();
        $retry = ($settings['research_retry'] ?? false) && ($currentPolicy['research_retry'] ?? false) && $attempt < min(3,(int)($settings['research_attempts'] ?? 1),(int)$currentPolicy['research_attempts'])
            && in_array($code,['INSUFFICIENT_SOURCES','TREND_SEARCH_UNAVAILABLE','TREND_SEARCH_RATE_LIMITED','TREND_SEARCH_INCOMPLETE','TREND_SEARCH_NOT_EXECUTED','TREND_SEARCH_INVALID_OUTPUT','TREND_SEARCH_SCHEMA_UNSUPPORTED'],true);
        $due = now()->addSeconds($code === 'TREND_SEARCH_RATE_LIMITED' ? 60 : 10 * $attempt);
        $updated = DB::table('ai_editorial_drafts')->where('id',$this->draftId)->where('status','researching')->whereNull('request_id')->update([
            ...($diagnostics ? ['trend_research_diagnostics'=>json_encode($diagnostics, JSON_THROW_ON_ERROR)] : []),
            'status'=>$retry?'research_queued':(DB::table('ai_editorial_drafts')->where('id',$this->draftId)->whereNotNull('payload_encrypted')->exists()?'pending_review':($code === 'INSUFFICIENT_SOURCES' ? 'cancelled' : 'failed')),'trend_research_error'=>!$retry && $code === 'INSUFFICIENT_SOURCES' ? 'TREND_NO_PUBLISH' : $code,'trend_research_due_at'=>$retry?$due:null,'updated_at'=>now(),
        ]);
        // The same draft continues automatically. Scheduler remains a recovery path.
        if ($retry && $updated) self::dispatch($this->draftId)->onQueue(config('pm-ai.editorial_queue'))->delay($due);
    }

    public function failed(Throwable $e): void
    {
        DB::table('ai_editorial_drafts')->where('id',$this->draftId)->where('status','researching')->whereNull('request_id')->update(['status'=>'failed','trend_research_error'=>'TREND_RESEARCH_INTERRUPTED','updated_at'=>now()]);
    }
}
