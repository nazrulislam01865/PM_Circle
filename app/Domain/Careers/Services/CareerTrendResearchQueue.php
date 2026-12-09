<?php

namespace App\Domain\Careers\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Services\AiEditorialService;
use App\Domain\Careers\Jobs\ResearchCareerTrend;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

final class CareerTrendResearchQueue
{
    public function admit(string $slot, ?string $brief, ?\DateTimeInterface $publication = null): array
    {
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) throw new AiFailure('FEATURE_DISABLED', 503);
        return DB::transaction(function () use ($slot, $brief, $publication) {
            $existing = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('slot_key',$slot)->first();
            if ($existing) return ['draft_id'=>$existing->id,'status'=>$existing->status];
            $settings = app(CareerTrendSettings::class)->get();
            app(\App\Domain\AI\Providers\OpenAiTrendResearchProvider::class)->connection($settings);
            $inserted = DB::table('ai_editorial_drafts')->insertOrIgnore([
                'feature'=>'trend_draft','slot_key'=>$slot,'status'=>'research_queued',
                'publication_at'=>$publication ? Carbon::instance($publication)->utc() : null,
                'trend_research_context'=>Crypt::encryptString(json_encode(['brief'=>$brief,'settings'=>$settings], JSON_THROW_ON_ERROR)),
                'trend_research_due_at'=>now(),'created_at'=>now(),'updated_at'=>now(),
            ]);
            $draft = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('slot_key',$slot)->first();
            if ($inserted) DB::afterCommit(fn () => ResearchCareerTrend::dispatch((int)$draft->id)->onQueue(config('pm-ai.editorial_queue')));
            return ['draft_id'=>$draft->id,'status'=>$draft->status];
        }, 3);
    }

    public function recover(): void
    {
        // A terminated worker has no active claim after five minutes. A bounded replay is safe for search only.
        DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('status','researching')
            ->whereNull('request_id')->where('updated_at','<',now()->subMinutes(5))->update(['status'=>'failed','trend_research_error'=>'TREND_RESEARCH_INTERRUPTED','updated_at'=>now()]);
        $ids = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('status','research_queued')
            ->where('trend_research_due_at','<=',now())->orderBy('trend_research_due_at')->limit(10)->pluck('id');
        foreach ($ids as $id) ResearchCareerTrend::dispatch((int)$id)->onQueue(config('pm-ai.editorial_queue'));
    }

    /** Retry only definitively rejected model output, never ambiguous provider outcomes. */
    public function retryRejectedOutput(): void
    {
        $settings = app(CareerTrendSettings::class)->get();
        if (! $settings['research_retry'] || (int)$settings['research_attempts'] < 2) return;
        $ids = DB::table('ai_editorial_drafts as d')->join('ai_requests as r','r.id','=','d.request_id')
            ->where('d.feature','trend_draft')->where('d.status','failed')->where('r.status','failed')
            ->where('d.generation_attempts','<',(int)$settings['research_attempts'])
            ->whereIn('r.error_code', CareerTrendGeneration::RETRYABLE)
            ->where('r.completed_at','<=',now()->subMinutes(5))->orderBy('d.id')->limit(5)->pluck('d.id');
        foreach ($ids as $id) {
            try {
                DB::transaction(function () use ($id) {
                    $row = DB::table('ai_editorial_drafts')->where('id',$id)->lockForUpdate()->first();
                    if (! $row || $row->status !== 'failed') return;
                    $last = DB::table('ai_requests')->where('id',$row->request_id)->first();
                    if (! $last || $last->status !== 'failed' || ! in_array($last->error_code, CareerTrendGeneration::RETRYABLE, true)) return;
                    $input = json_decode(Crypt::decryptString($last->payload_encrypted),true,512,JSON_THROW_ON_ERROR)['context']['context'];
                    $settings = array_replace(app(CareerTrendSettings::class)->get(), $input['report_settings'] ?? []);
                    $currentPolicy = app(CareerTrendSettings::class)->get();
                    $attempts = DB::table('ai_requests')->where('feature_code','trend_draft')->where('subject_type','editorial_draft')->where('subject_id',$id)->count();
                    if (! $currentPolicy['research_retry'] || $attempts >= min(3,(int)$currentPolicy['research_attempts']) || Carbon::parse($last->completed_at ?? $last->updated_at, 'UTC')->addMinutes(5)->isFuture()) return;
                    if (DB::table('ai_requests')->where('feature_code','trend_draft')->where('subject_type','editorial_draft')->where('subject_id',$id)->whereNotIn('status',['failed','cancelled'])->exists()) return;
                    DB::table('ai_editorial_drafts')->where('id',$id)->update(['status'=>'queued','request_id'=>null,'generation_attempts'=>$attempts+1,'trend_quality'=>null,'updated_at'=>now()]);
                    app(AiEditorialService::class)->createTrendDraft(json_decode($row->source_refs_json,true) ?: [],$row->slot_key,$input['editorial_brief'] ?? null,$row->publication_at ? Carbon::parse($row->publication_at,'UTC')->setTimezone($settings['timezone']) : null,($input['automatic_research'] ?? false) ? $settings : null);
                },3);
            } catch (AiFailure $e) { /* Budget or configuration admission failed; leave the rejected draft intact. */ }
            catch (\Throwable $e) { report(new \RuntimeException('Career Trends retry admission failed for draft '.$id.' ('.$e::class.').')); }
        }
    }

    public function retry(int $id): bool
    {
        return DB::transaction(function () use ($id) {
            $row = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('id',$id)->lockForUpdate()->first();
            if (! $row || ! in_array($row->status,['failed','research_queued'],true) || $row->request_id || ! $row->trend_research_context || ! $row->trend_research_error || $row->trend_research_error === 'TREND_RESEARCH_OUTCOME_UNKNOWN' || $row->trend_research_attempts >= 6) return false;
            if (DB::table('ai_requests')->where('subject_type','trend_web_research')->where('subject_id',$id)->whereIn('status',['running','provider_status_unknown'])->exists()) return false;
            $input = json_decode(Crypt::decryptString($row->trend_research_context), true, 512, JSON_THROW_ON_ERROR);
            $settings = app(CareerTrendSettings::class)->get();
            app(\App\Domain\AI\Providers\OpenAiTrendResearchProvider::class)->connection($settings);
            // A changed research target must not inherit evidence from the previous target.
            $policyKeys = array_flip(['keywords','topics','target_levels','market','language','lookback_days','preferred_domains','excluded_domains']);
            $policyChanged = array_intersect_key($input['settings'], $policyKeys) !== array_intersect_key($settings, $policyKeys);
            $input['settings'] = $settings;
            DB::table('ai_editorial_drafts')->where('id',$id)->update(['status'=>'research_queued','trend_research_error'=>null,'trend_research_diagnostics'=>null,'trend_research_context'=>Crypt::encryptString(json_encode($input, JSON_THROW_ON_ERROR)), ...($policyChanged ? ['source_refs_json'=>null] : []),'trend_research_due_at'=>now(),'updated_at'=>now()]);
            DB::afterCommit(fn () => ResearchCareerTrend::dispatch($id)->onQueue(config('pm-ai.editorial_queue')));
            return true;
        },3);
    }
}
