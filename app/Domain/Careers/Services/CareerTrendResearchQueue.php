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
            $settings = app(CareerTrendSettings::class)->get(lock: true);
            $existing = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('slot_key',$slot)->first();
            if ($existing) return ['draft_id'=>$existing->id,'status'=>$existing->status];
            $concurrency = max(1, (int) ($settings['run_concurrency'] ?? 3));
            $active = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')
                ->whereIn('status', ['research_queued', 'researching', 'queued'])
                ->whereNotNull('trend_research_due_at')->count();
            if ($active >= $concurrency) throw new AiFailure('INSIGHTS_CONCURRENCY_LIMIT', 429);
            $settings = app(CareerTrendTopicRotation::class)->reserve($settings, $slot);
            // Native search is OpenAI-specific. Other registered writers may use eligible
            // editor-verified or configured-feed evidence instead; never invent web access.
            if ($settings['ai_provider'] === 'openai') app(\App\Domain\AI\Providers\OpenAiTrendResearchProvider::class)->connection($settings);
            else $this->assertWritingConnection($settings);
            $inserted = DB::table('ai_editorial_drafts')->insertOrIgnore([
                'feature'=>'trend_draft','slot_key'=>$slot,'status'=>'research_queued',
                'trend_topic_key'=>CareerTrendTopicRotation::key($settings['rotation_topic']),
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

    /** Recover a missed correction job; the draft remains queued while a correction is pending. */
    public function retryRejectedOutput(): void
    {
        $rows = DB::table('ai_editorial_drafts as d')->join('ai_requests as r','r.id','=','d.request_id')
            ->where('d.feature','trend_draft')->where('d.status','queued')
            ->whereIn('r.status',['failed','completed'])->whereIn('r.error_code', [...CareerTrendGeneration::RETRYABLE, ...CareerTrendGeneration::EVIDENCE_DECISIONS])
            ->where('r.completed_at','<=',now()->subSeconds(10))->orderBy('d.id')->limit(5)->get(['d.id','r.id as request_id']);
        foreach ($rows as $row) $this->correct((int) $row->id, (int) $row->request_id);
    }

    public function correct(int $id, int $requestId, bool $manual = false): bool
    {
        try {
            return DB::transaction(function () use ($id, $requestId, $manual) {
                $row = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('id',$id)->lockForUpdate()->first();
                if (! $row || (int) $row->request_id !== $requestId || ! in_array($row->status, $manual ? ['failed','pending_review','cancelled'] : ['queued'], true)) return false;
                $last = DB::table('ai_requests')->where('id',$requestId)->first();
                if (! $last || ! ($last->status === 'failed' || ($last->status === 'completed' && in_array($last->error_code,['TREND_QUALITY_BELOW_MINIMUM','TREND_REPEATED_CONTENT', ...CareerTrendGeneration::EVIDENCE_DECISIONS],true)))) return false;
                if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) throw new AiFailure('FEATURE_DISABLED',503);
                $current = app(CareerTrendSettings::class)->get();
                $input = json_decode(Crypt::decryptString($last->payload_encrypted),true,512,JSON_THROW_ON_ERROR)['context']['context'];
                $settings = CareerTrendSettings::normalize(array_replace($current, ['prototype_template' => false, 'editorial_template_version' => 1], $input['report_settings'] ?? []));
                if ($manual) {
                    $settings = CareerTrendSettings::manualTemplateSettings($settings, $current);
                }
                $attempts = DB::table('ai_requests')->where('feature_code','trend_draft')->where('subject_type','editorial_draft')->where('subject_id',$id)->count();
                if (in_array($last->error_code, CareerTrendGeneration::EVIDENCE_DECISIONS, true)) {
                    $context = $row->trend_research_context ? json_decode(Crypt::decryptString($row->trend_research_context), true, 512, JSON_THROW_ON_ERROR) : [];
                    $eligible = $context && ($manual
                        ? (! empty($current['automatic_research']) && $attempts < 6 && (int) $row->trend_research_attempts < 6)
                        : CareerTrendGeneration::canResearchDecision($current, $context['settings'] ?? [], $attempts, (int) $row->trend_research_attempts, ! empty($context['decision_refreshed'])));
                    if (! $eligible) {
                        if (! $manual) $this->finishDecision($id, $last->error_code);
                        return false;
                    }
                    if (DB::table('ai_requests')->where('feature_code','trend_draft')->where('subject_id',$id)
                        ->whereIn('subject_type',['editorial_draft','trend_web_research','trend_image'])->whereIn('status',['reserved','queued','running','provider_status_unknown'])->exists()) {
                        if (! $manual) $this->finishDecision($id, $last->error_code);
                        return false;
                    }
                    if (in_array($row->cover_status, ['queued','running','unknown'], true)) throw new AiFailure('COVER_GENERATION_IN_PROGRESS',409);
                    // An uncertain story needs corroboration, not wholesale deletion of its usable evidence.
                    // A no-publish decision instead requires a genuinely different evidence set.
                    $urls = array_column($input['verified_sources'] ?? [], 'url');
                    $needsCorroboration = $last->error_code === 'TREND_NEEDS_REVIEW';
                    $decision = $last->result_encrypted ? json_decode(Crypt::decryptString($last->result_encrypted), true, 512, JSON_THROW_ON_ERROR) : [];
                    $context['evidence_decision'] = [
                        'kind' => $needsCorroboration ? 'needs_review' : 'no_publish',
                        'reason' => mb_substr((string) ($decision['reason'] ?? ''), 0, 1000),
                        'previous_urls' => array_slice($urls, 0, 8),
                    ];
                    if (! $needsCorroboration) {
                        $context['excluded_evidence_urls'] = array_slice(array_values(array_unique([...($context['excluded_evidence_urls'] ?? []), ...$urls])), -48);
                    }
                    $context['decision_refreshed'] = true;
                    $context['manual_retry'] = $manual;
                    // Explicit retries use the current source and writing policy, not a stale
                    // minimum/freshness snapshot. Keep the admitted topic and reading depth.
                    $context['settings'] = $manual
                        ? array_replace($current, array_intersect_key($context['settings'] ?? $settings, array_flip(['rotation_topic','rotation_depth'])))
                        : ($context['settings'] ?? $settings);
                    DB::table('ai_editorial_drafts')->where('id',$id)->update([
                        'status'=>'research_queued','request_id'=>null,'source_refs_json'=>null,'payload_encrypted'=>null,
                        ...($needsCorroboration ? ['source_refs_json' => $row->source_refs_json] : []),
                        'trend_quality'=>null,'cover_image_path'=>null,'cover_status'=>null,'cover_error_code'=>null,'cover_request_id'=>null,
                        'trend_research_error'=>'TREND_RESEARCH_ENRICHING','trend_research_diagnostics'=>null,
                        'trend_research_context'=>Crypt::encryptString(json_encode($context, JSON_THROW_ON_ERROR)),
                        'trend_research_due_at'=>now(),'updated_at'=>now(),
                    ]);
                    DB::afterCommit(fn () => ResearchCareerTrend::dispatch($id)->onQueue(config('pm-ai.editorial_queue')));
                    return true;
                }
                $maxRetries = max(1, min(10, (int) ($current['retry_attempts'] ?? 6)));
                if ($manual ? ($attempts >= $maxRetries || ! in_array($last->error_code, CareerTrendGeneration::RETRYABLE, true)) : ! CareerTrendGeneration::canCorrect($current, $attempts, (string)$last->error_code, $attempts === 3 && CareerTrendGeneration::fallbackConfigured())) {
                    if (! $manual) $this->finishCorrection($id, $row);
                    return false;
                }
                if (DB::table('ai_requests')->where('feature_code','trend_draft')->where('subject_type','editorial_draft')->where('subject_id',$id)->whereIn('status',['queued','running','provider_status_unknown'])->exists()) return false;
                if (in_array($row->cover_status,['queued','running','unknown'],true)) throw new AiFailure('COVER_GENERATION_IN_PROGRESS',409);
                $sources = json_decode($row->source_refs_json,true) ?: [];
                $resetCover = ['cover_image_path'=>null,'cover_status'=>null,'cover_error_code'=>null,'cover_request_id'=>null];
                // Reuse eligible evidence for headline, structure and writing corrections.
                // Additional research is justified only by a weak evidence verdict or expired/revoked sources.
                $canResearch = ($input['automatic_research'] ?? false) && $row->trend_research_context
                    && (int) $row->trend_research_attempts < ($manual ? 6 : min(3, (int) $current['research_attempts']));
                if ($canResearch && $last->error_code === 'TREND_QUALITY_BELOW_MINIMUM'
                    && CareerTrendGeneration::needsMoreEvidence($row->trend_quality) && count($sources) < (int) $settings['max_sources']) {
                    return $this->queueResearchCorrection($id, $row, $settings, $resetCover, true, $manual);
                }
                DB::table('ai_editorial_drafts')->where('id',$id)->update([...$resetCover,'status'=>'queued','request_id'=>null,'trend_research_error'=>null,'updated_at'=>now()]);
                try {
                    app(AiEditorialService::class)->createTrendDraft($sources,$row->slot_key,$input['editorial_brief'] ?? null,$row->publication_at ? Carbon::parse($row->publication_at,'UTC')->setTimezone($settings['timezone']) : null,($input['automatic_research'] ?? false) ? $settings : null, manualRetry: $manual, manualSettings: empty($input['automatic_research']) ? $settings : null);
                } catch (AiFailure $failure) {
                    if (! $canResearch || ! in_array($failure->safeCode, ['UNVERIFIED_SOURCES', 'INSUFFICIENT_SOURCES'], true)) throw $failure;
                    return $this->queueResearchCorrection($id, $row, $settings, $resetCover, false, $manual);
                }
                return true;
            },3);
        } catch (\Throwable $e) {
            // An admission failure must not leave an endlessly spinning draft or replay an uncertain provider call.
            if ($manual) throw $e;
            DB::transaction(function () use ($id,$requestId,$e) {
                $row = DB::table('ai_editorial_drafts')->where('id',$id)->lockForUpdate()->first();
                if ($row && $row->status === 'queued' && (int)$row->request_id === $requestId) $this->finishCorrection($id,$row,$e instanceof AiFailure ? $e->safeCode : 'AI_PROCESSING_FAILED');
            },3);
            if (! $e instanceof AiFailure) report(new \RuntimeException('Career Trends correction admission failed for draft '.$id.' ('.$e::class.').'));
            return false;
        }
    }

    private function queueResearchCorrection(int $id, object $row, array $settings, array $resetCover, bool $enrich, bool $manual): bool
    {
        $researchContext = json_decode(Crypt::decryptString($row->trend_research_context), true, 512, JSON_THROW_ON_ERROR);
        $researchContext['settings'] = $settings;
        $researchContext['manual_retry'] = $manual;
        DB::table('ai_editorial_drafts')->where('id', $id)->update([
            ...$resetCover, 'status' => 'research_queued', 'request_id' => null,
            'trend_research_error' => $enrich ? 'TREND_RESEARCH_ENRICHING' : 'TREND_RESEARCH_REFRESH',
            'trend_research_context' => Crypt::encryptString(json_encode($researchContext, JSON_THROW_ON_ERROR)),
            'trend_research_due_at' => now(), 'updated_at' => now(),
        ]);
        DB::afterCommit(fn () => ResearchCareerTrend::dispatch($id)->onQueue(config('pm-ai.editorial_queue')));
        return true;
    }

    private function finishDecision(int $id, string $code): void
    {
        DB::table('ai_editorial_drafts')->where('id',$id)->update([
            'status'=>$code === 'TREND_NO_PUBLISH' ? 'cancelled' : 'failed', 'updated_at'=>now(),
        ]);
    }

    private function finishCorrection(int $id, object $row, ?string $error = null): void
    {
        DB::table('ai_editorial_drafts')->where('id',$id)->update([
            'status'=>$row->payload_encrypted ? 'pending_review' : 'failed',
            ...($error ? ['trend_research_error'=>$error] : []), 'updated_at'=>now(),
        ]);
    }

    public function retry(int $id): bool
    {
        return DB::transaction(function () use ($id) {
            $row = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('id',$id)->lockForUpdate()->first();
            if (! $row || ! in_array($row->status,['failed','pending_review','cancelled'],true) || $row->request_id || ! $row->trend_research_context || ! $row->trend_research_error || $row->trend_research_error === 'TREND_RESEARCH_OUTCOME_UNKNOWN' || $row->trend_research_attempts >= 6 || $row->generation_attempts >= 6) return false;
            if (DB::table('ai_requests')->where('subject_type','trend_web_research')->where('subject_id',$id)->whereIn('status',['running','provider_status_unknown'])->exists()) return false;
            $input = json_decode(Crypt::decryptString($row->trend_research_context), true, 512, JSON_THROW_ON_ERROR);
            $settings = app(CareerTrendSettings::class)->get();
            if (empty($settings['automatic_research']) && empty($settings['rss_enabled'])) return false;
            if ($settings['ai_provider'] === 'openai') app(\App\Domain\AI\Providers\OpenAiTrendResearchProvider::class)->connection($settings);
            else $this->assertWritingConnection($settings);
            // A changed research target must not inherit evidence from the previous target.
            // Keep the retired primary_category key here only to invalidate evidence from an old fixed-category snapshot.
            $policyKeys = array_flip(['keywords','excluded_topics','primary_category','article_type','topics','market','language','lookback_days','evergreen_override','report_guidance']);
            $policyChanged = array_intersect_key($input['settings'], $policyKeys) !== array_intersect_key($settings, $policyKeys);
            $input['settings'] = array_replace($settings, array_intersect_key($input['settings'], array_flip(['rotation_topic','rotation_depth'])));
            $input['manual_retry'] = true;
            if ($policyChanged) unset($input['excluded_evidence_urls'], $input['evidence_decision'], $input['decision_refreshed']);
            DB::table('ai_editorial_drafts')->where('id',$id)->update(['status'=>'research_queued','trend_research_error'=>null,'trend_research_diagnostics'=>null,'trend_research_context'=>Crypt::encryptString(json_encode($input, JSON_THROW_ON_ERROR)), ...($policyChanged ? ['source_refs_json'=>null] : []),'trend_research_due_at'=>now(),'updated_at'=>now()]);
            DB::afterCommit(fn () => ResearchCareerTrend::dispatch($id)->onQueue(config('pm-ai.editorial_queue')));
            return true;
        },3);
    }
    private function assertWritingConnection(array $settings): void
    {
        $feature = app(\App\Domain\AI\Services\AiFeatureCatalog::class)->get('trend_draft');
        $connection = app(\App\Domain\AI\Services\TrendAiConnection::class);
        $model = $feature->model;
        $connection->assertConfigured($settings['ai_provider'], $model);
        if (! \App\Domain\AI\Services\AiFeatureRouting::price($model)) {
            throw new AiFailure('MODEL_PRICE_NOT_APPROVED', 503);
        }
    }

}
