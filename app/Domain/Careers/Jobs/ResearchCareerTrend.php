<?php

namespace App\Domain\Careers\Jobs;

use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Careers\Services\CareerTrendResearch;
use App\Domain\Careers\Services\CareerTrendSettings;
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
            $settings = $input['settings'];
            $sources = $research->discover($settings, $input['brief'], $row->id);
            if (count($sources) < (int)$settings['minimum_sources']) throw new AiFailure('INSUFFICIENT_SOURCES',422);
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
        $retry = ($settings['research_retry'] ?? false) && $attempt < min(3,(int)($settings['research_attempts'] ?? 1))
            && in_array($code,['INSUFFICIENT_SOURCES','TREND_SEARCH_UNAVAILABLE','TREND_SEARCH_RATE_LIMITED','TREND_SEARCH_INCOMPLETE','TREND_SEARCH_NOT_EXECUTED','TREND_SEARCH_INVALID_OUTPUT'],true);
        DB::table('ai_editorial_drafts')->where('id',$this->draftId)->where('status','researching')->whereNull('request_id')->update([
            ...($diagnostics ? ['trend_research_diagnostics'=>json_encode($diagnostics, JSON_THROW_ON_ERROR)] : []),
            'status'=>$retry?'research_queued':'failed','trend_research_error'=>$code,'trend_research_due_at'=>$retry?now()->addMinutes(15*$attempt):null,'updated_at'=>now(),
        ]);
        // Scheduler handles delayed delivery/recovery; no repeated paid request after an ambiguous AI outcome.
    }

    public function failed(Throwable $e): void
    {
        DB::table('ai_editorial_drafts')->where('id',$this->draftId)->whereIn('status',['researching','research_queued'])->whereNull('request_id')->update(['status'=>'failed','trend_research_error'=>'TREND_RESEARCH_INTERRUPTED','updated_at'=>now()]);
    }
}
