<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\Careers\Services\CareerTrendGeneration;
use App\Domain\Careers\Services\CareerTrendResearch;
use App\Domain\Careers\Services\CareerTrendResearchQueue;
use App\Domain\Careers\Services\CareerTrendSourceSelector;
use App\Domain\Careers\Services\CareerTrendCoverWorkflow;
use App\Http\Controllers\Controller;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class CareerTrendWorkspaceController extends Controller
{
    public function index(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate(['view' => 'sometimes|in:drafts,review,failed,history', 'page' => 'sometimes|integer|min:1']);
        $view = $data['view'] ?? 'drafts';
        if ($view === 'history') {
            $rows = DB::table('ai_requests')->where('feature_code', 'trend_draft')->whereIn('subject_type', ['editorial_draft','trend_web_research','trend_image'])
                ->orderByDesc('id')->simplePaginate(15, ['id', 'subject_id', 'subject_type', 'status', 'model', 'provider', 'error_code', 'generation_diagnostics', 'created_at', 'completed_at']);
            $rows->through(function ($row) {
                $row->generation_diagnostics = json_decode($row->generation_diagnostics ?? 'null', true);
                return $row;
            });
            return response()->json($rows);
        }
        $rows = DB::table('ai_editorial_drafts as d')->leftJoin('ai_requests as r', 'r.id', '=', 'd.request_id')
            ->where('d.feature', 'trend_draft')
            ->when($view === 'failed', fn ($q) => $q->whereIn('d.status', ['failed', 'cancelled']), fn ($q) => $q->whereNotIn('d.status', ['failed', 'cancelled', 'published', 'deleted']))
            ->when($view === 'review', fn ($q) => $q->whereIn('d.status', ['pending_review', 'approved', 'scheduled'])
                ->where(function ($review) {
                    $review->whereIn('d.status', ['approved', 'scheduled'])
                        ->orWhere(function ($pending) {
                            $pending->where('d.status', 'pending_review')
                                ->where(function ($healthy) {
                                    $healthy->whereNotNull('d.request_id')->where('r.status', '!=', 'failed')
                                        ->orWhere(function ($withoutRequest) {
                                            $withoutRequest->whereNull('d.request_id')->whereNull('d.trend_research_error');
                                        });
                                });
                        });
                }))
            ->orderByDesc('d.id')->select(['d.id', 'd.slot_key', 'd.status', 'd.publication_at', 'd.created_at', 'd.published_at', 'd.cover_status', 'd.cover_error_code', 'd.payload_encrypted', 'd.generation_attempts', 'd.trend_research_error', 'd.trend_research_attempts', 'd.trend_search_calls', 'd.trend_research_due_at', 'd.trend_research_diagnostics', 'd.trend_quality', 'r.status as request_status', 'r.error_code', 'r.generation_diagnostics', 'r.completed_at', 'r.updated_at as request_updated_at'])->selectRaw('d.trend_research_context IS NOT NULL AS has_research_context')->selectRaw("CASE WHEN r.error_code IN ('TREND_NO_PUBLISH','TREND_NEEDS_REVIEW') THEN r.result_encrypted ELSE NULL END AS decision_encrypted")->simplePaginate(15);
        $trendSettings = app(CareerTrendSettings::class)->get();
        $retryDelay = ! empty($trendSettings['retry_delay']) ? (int) $trendSettings['retry_delay'] : null;
        $maxRetries = max(1, min(10, (int) ($trendSettings['retry_attempts'] ?? 6)));
        $rows->through(function ($row) use ($retryDelay, $maxRetries) {
            $content = [];
            if ($row->payload_encrypted) {
                try { $content = json_decode(Crypt::decryptString($row->payload_encrypted), true) ?: []; }
                catch (DecryptException) { /* A damaged legacy payload must not break the list. */ }
            }
            $row->decision_reason = null;
            if (in_array($row->error_code, CareerTrendGeneration::EVIDENCE_DECISIONS, true) && $row->decision_encrypted) {
                try {
                    $decision = json_decode(Crypt::decryptString($row->decision_encrypted), true) ?: [];
                    $row->decision_reason = mb_substr((string) ($decision['reason'] ?? ''), 0, 500);
                } catch (DecryptException) { /* Existing damaged legacy rows remain visible. */ }
            }
            $row->title = $content['title'] ?? null;
            $row->has_payload = (bool) $content;
            $row->optional_cover = isset($content['article_meta']);
            $row->cover_required = (bool) ($content['article_meta']['coverEnabled'] ?? true);
            $row->can_retry = in_array($row->status, ['failed','pending_review'], true) && ($row->request_status === 'failed' || ($row->request_status === 'completed' && in_array($row->error_code,['TREND_QUALITY_BELOW_MINIMUM','TREND_REPEATED_CONTENT'],true))) && (int) $row->generation_attempts < $maxRetries
                && (AiEditorialService::manualRetryable($row->error_code) || in_array($row->error_code, \App\Domain\Careers\Services\CareerTrendGeneration::RETRYABLE, true));
            $row->retry_at = $row->can_retry && ! in_array($row->error_code, [...\App\Domain\Careers\Services\CareerTrendGeneration::RETRYABLE, 'INCOMPLETE_AI_RESPONSE'], true) ? AiEditorialService::retryAt((object) ['completed_at' => $row->completed_at, 'updated_at' => $row->request_updated_at], max(1, (int) $row->generation_attempts), $retryDelay)->toIso8601String() : null;
            if ($row->trend_research_error) $row->error_code = $row->trend_research_error;
            if ($row->status === 'queued' && in_array($row->request_status, ['failed','completed'], true)) $row->completed_at = null;
            if (in_array($row->status, ['failed','pending_review'], true) && $row->has_research_context && $row->trend_research_error && $row->trend_research_error !== 'TREND_RESEARCH_OUTCOME_UNKNOWN' && ! $row->request_status && $row->trend_research_attempts < $maxRetries && $row->generation_attempts < $maxRetries) $row->can_retry = true;
            if (in_array($row->status, ['failed','cancelled','pending_review'], true) && $row->has_research_context
                && $row->generation_attempts < $maxRetries && $row->trend_research_attempts < $maxRetries
                && $row->request_status === 'completed' && in_array($row->error_code, CareerTrendGeneration::EVIDENCE_DECISIONS, true)) $row->can_retry = true;
            if ($row->status === 'cancelled' && $row->has_research_context && ! $row->request_status && $row->trend_research_attempts < $maxRetries && $row->generation_attempts < $maxRetries
                && in_array($row->trend_research_error, ['TREND_NO_PUBLISH', 'INSUFFICIENT_SOURCES'], true)) $row->can_retry = true;
            $row->can_delete = CareerTrendGeneration::canDeleteDraft($row->status, $row->request_status, $row->cover_status);
            $row->trend_research_diagnostics = json_decode($row->trend_research_diagnostics ?? 'null', true);
            $row->generation_diagnostics = json_decode($row->generation_diagnostics ?? 'null', true);
            $row->trend_quality = json_decode($row->trend_quality ?? 'null', true);
            unset($row->payload_encrypted, $row->decision_encrypted);
            return $row;
        });
        return response()->json($rows);
    }

    public function show(Request $request, AiAdminAccess $access, int $draft): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');

        $row = DB::table('ai_editorial_drafts as d')
            ->leftJoin('ai_requests as r', 'r.id', '=', 'd.request_id')
            ->where('d.id', $draft)->where('d.feature', 'trend_draft')
            ->select(['d.id', 'd.slot_key', 'd.status', 'd.publication_at', 'd.created_at', 'd.cover_status', 'd.cover_image_path', 'd.payload_encrypted', 'd.trend_quality', 'd.source_refs_json', 'r.status as request_status', 'r.error_code'])
            ->first();

        abort_unless($row, 404);

        $content = [];
        if ($row->payload_encrypted) {
            try { $content = json_decode(Crypt::decryptString($row->payload_encrypted), true) ?: []; }
            catch (DecryptException) {}
        }

        $sources = json_decode($row->source_refs_json ?? '[]', true) ?: [];
        $quality = json_decode($row->trend_quality ?? 'null', true);

        return response()->json([
            'id' => $row->id,
            'status' => $row->status,
            'title' => $content['title'] ?? null,
            'summary' => $content['summary'] ?? $content['article_meta']['articleLead'] ?? null,
            'body_markdown' => $content['body'] ?? $content['body_markdown'] ?? null,
            'category' => $content['category'] ?? $content['article_meta']['articleCategoryLabel'] ?? null,
            'cover_status' => $row->cover_status,
            'cover_image_path' => $row->cover_image_path,
            'publication_at' => $row->publication_at,
            'created_at' => $row->created_at,
            'trend_quality' => $quality,
            'sources' => array_map(fn ($s) => [
                'title' => $s['title'] ?? $s['publisher'] ?? null,
                'url' => $s['url'] ?? null,
            ], $sources),
            'article_meta' => $content['article_meta'] ?? null,
        ]);
    }

    public function sourceReadiness(Request $request, AiAdminAccess $access, CareerTrendSettings $policy, CareerTrendSourceSelector $selector): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $settings = $policy->get();

        $native = CareerTrendResearch::configured();
        return response()->json([
            'available' => count($selector->relatedEvidence($settings, (int) $settings['max_sources'])),
            'automatic_research' => (bool)$settings['automatic_research'],
            'research_configured' => $native,
            'evidence_mode' => $settings['ai_provider'] !== 'openai' ? 'stored' : ($native ? 'live' : 'unconfigured'),
            'minimum' => (int) $settings['minimum_sources'],
            'lookback_days' => (int) $settings['lookback_days'],
        ])->header('Cache-Control', 'no-store');
    }

    public function testFeed(Request $request, AiAdminAccess $access, CareerTrendSettings $policy, \App\Domain\Careers\Services\InsightFeedIngestion $feeds): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate(['url'=>['required','string','max:500']]);
        $settings = $policy->get();
        abort_unless(in_array($data['url'], $feeds::urls($settings), true), 422, 'Save the source URL before testing.');
        try {
            $items = $feeds->fetch($data['url'], $settings);
            return response()->json(['ok'=>true,'eligible'=>count($items)]);
        } catch (\RuntimeException $failure) {
            return response()->json(['ok'=>false,'message'=>$failure->getMessage()], 422);
        }
    }

    public function generate(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate([
            'slot_key' => ['required', 'string', 'max:100', 'regex:/^trend:[a-z0-9-]+$/'],
            'brief' => ['nullable', 'string', 'max:4000'],
        ]);
        try {
            return response()->json(app(CareerTrendResearchQueue::class)->admit($data['slot_key'], $data['brief'] ?? null), 202);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    public function retry(Request $request, int $draft, AiAdminAccess $access, CareerTrendSettings $policy, AiEditorialService $editorial): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        try {
            if (app(CareerTrendResearchQueue::class)->retry($draft)) {
                $access->audit($request->user()->id, 'career_trends.research.retry', 'ai_editorial_drafts', $draft, null, ['status'=>'research_queued'], 'Administrator retried research');
                return response()->json(['status'=>'research_queued'], 202);
            }
            $current = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->where('id',$draft)->first();
            if ($current?->request_id && app(CareerTrendResearchQueue::class)->correct($draft,(int)$current->request_id,true)) {
                $access->audit($request->user()->id, 'career_trends.draft.retry', 'ai_editorial_drafts', $draft, null, ['request_id'=>$current->request_id], 'Administrator requested report correction');
                return response()->json(['status'=>'queued'],202);
            }
            DB::transaction(function () use ($request, $draft, $access, $editorial, $policy) {
                $row = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('id', $draft)->lockForUpdate()->firstOrFail();
                $requests = DB::table('ai_requests')->where('feature_code', 'trend_draft')->where('subject_type', 'editorial_draft')->where('subject_id', $draft);
                $last = (clone $requests)->orderByDesc('id')->first();
                $attempts = max((int) $row->generation_attempts, (clone $requests)->count());
                if ($row->status !== 'failed' || ! $last || (int) $last->id !== (int) $row->request_id || $last->status !== 'failed'
                    || ! (AiEditorialService::manualRetryable($last->error_code) || in_array($last->error_code, \App\Domain\Careers\Services\CareerTrendGeneration::RETRYABLE, true)) || $attempts >= max(1, min(10, (int) ($policy->get()['retry_attempts'] ?? 6)))
                    || (clone $requests)->whereNotIn('status', ['failed', 'cancelled'])->exists()) throw new AiFailure('DRAFT_NOT_RETRYABLE', 409);
                $configuredRetryDelay = ! empty($policy->get()['retry_delay']) ? (int) $policy->get()['retry_delay'] : null;
                if (! in_array($last->error_code, [...\App\Domain\Careers\Services\CareerTrendGeneration::RETRYABLE, 'INCOMPLETE_AI_RESPONSE'], true) && AiEditorialService::retryAt($last, $attempts, $configuredRetryDelay)->isFuture()) throw new AiFailure('RETRY_WAITING', 409);
                $previous = json_decode(Crypt::decryptString($last->payload_encrypted), true, 512, JSON_THROW_ON_ERROR)['context']['context'] ?? [];
                $sources = json_decode($row->source_refs_json, true) ?: [];
                // Re-admit through the same source, budget and provider checks, retaining the slot.
                DB::table('ai_editorial_drafts')->where('id', $draft)->update(['status' => 'queued', 'request_id' => null, 'generation_attempts' => $attempts + 1, 'updated_at' => now()]);
                $currentSettings = $policy->get();
                $retrySettings = CareerTrendSettings::manualTemplateSettings($previous['report_settings'] ?? [], $currentSettings);
                $automaticResearch = ! empty($previous['automatic_research']);
                $editorial->createTrendDraft($sources, $row->slot_key, $previous['editorial_brief'] ?? null,
                    $row->publication_at ? \Illuminate\Support\Carbon::parse($row->publication_at, 'UTC')->setTimezone($currentSettings['timezone']) : null,
                    $automaticResearch ? $retrySettings : null, manualRetry: true, manualSettings: $automaticResearch ? null : $retrySettings);
                $access->audit($request->user()->id, 'career_trends.draft.retry', 'ai_editorial_drafts', $draft, ['request_id' => $last->id], ['attempt' => $attempts + 1], 'Administrator retried confirmed failed trend generation');
            }, 3);
            return response()->json(['status' => 'queued'], 202);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    public function release(Request $request, int $draft, AiAdminAccess $access, AiEditorialService $editorial): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        abort_unless(DB::table('ai_editorial_drafts')->where('id', $draft)->where('feature', 'trend_draft')->exists(), 404);
        $data = $request->validate(['reason' => ['required', 'string', 'min:8', 'max:500']]);
        try {
            return response()->json(['status' => 'published', 'subject_id' => $editorial->publish($request->user(), $draft, $data['reason'], releaseTrendNow: true)]);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode, ...($e->safeCode === 'TREND_REPEATED_CONTENT' ? ['duplicate_fields' => $e->details['duplicate_fields'] ?? []] : [])], $e->httpStatus);
        }
    }

    public function destroy(Request $request, int $draft, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        DB::transaction(function () use ($request, $draft, $access): void {
            $row = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('id', $draft)->lockForUpdate()->first();
            abort_unless($row, 404);
            if ($row->status === 'deleted') return;
            $requestStatus = $row->request_id ? DB::table('ai_requests')->where('id', $row->request_id)->value('status') : null;
            abort_unless(CareerTrendGeneration::canDeleteDraft($row->status, $requestStatus, $row->cover_status), 409, 'Only inactive or unconfirmed unpublished Insights drafts can be deleted.');
            $active = DB::table('ai_requests')->where('feature_code', 'trend_draft')->where('subject_id', $draft)
                ->whereIn('subject_type', ['editorial_draft', 'trend_web_research', 'trend_image'])
                ->whereNotIn('status', ['completed', 'failed', 'cancelled', 'provider_status_unknown'])->exists();
            abort_if($active, 409, 'Wait for active AI requests to finish.');
            DB::table('ai_editorial_drafts')->where('id', $draft)->update(['status' => 'deleted', 'updated_at' => now()]);
            $access->audit($request->user()->id, 'career_trends.draft.delete', 'ai_editorial_drafts', $draft, ['status' => $row->status], ['status' => 'deleted'], 'Administrator removed an Insights draft; provider usage and unresolved reservations retained');
        }, 3);
        return response()->json(['status' => 'deleted']);
    }

    public function coverPreview(Request $request, int $draft, AiAdminAccess $access): \Symfony\Component\HttpFoundation\Response
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $path = DB::table('ai_editorial_drafts')->where('id', $draft)->where('feature', 'trend_draft')->where('cover_status', 'ready')->value('cover_image_path');
        abort_unless(is_string($path) && $path !== '', 404);
        $disk = \Illuminate\Support\Facades\Storage::disk('local');
        abort_unless($disk->exists($path), 404);
        $mime = $disk->mimeType($path);
        abort_unless(in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true), 404);
        return $disk->response($path, null, ['Content-Type' => $mime, 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function cover(Request $request, int $draft, AiAdminAccess $access, CareerTrendSettings $policy, EditorialImageConnection $connection): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        if (! $policy->get()['cover_enabled'] || ! $connection->ready()) return response()->json(['code' => 'IMAGE_PROVIDER_NOT_CONFIGURED'], 422);
        $queued = DB::transaction(function () use ($request, $draft, $access) {
            $row = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('id', $draft)->lockForUpdate()->firstOrFail();
            if (\App\Domain\Careers\Services\CareerTrendGeneration::qualityHeld($row->trend_quality) || ! $row->payload_encrypted || ! in_array($row->status, ['pending_review', 'approved'], true) || ! in_array($row->cover_status, [null, 'failed'], true)) return false;
            DB::table('ai_editorial_drafts')->where('id', $draft)->update(['cover_status' => 'queued', 'cover_error_code' => null, 'cover_request_id' => null, 'updated_at' => now()]);
            $access->audit($request->user()->id, 'career_trends.cover.queue', 'ai_editorial_drafts', $draft, ['cover_status' => $row->cover_status], ['cover_status' => 'queued'], 'Administrator requested trend cover');
            DB::afterCommit(fn () => app(CareerTrendCoverWorkflow::class)->dispatch($draft));
            return true;
        });
        return response()->json($queued ? ['status' => 'queued'] : ['code' => 'COVER_GENERATION_IN_PROGRESS'], $queued ? 202 : 409);
    }
}
