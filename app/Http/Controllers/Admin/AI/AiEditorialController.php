<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Support\AiFailure;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class AiEditorialController extends Controller
{
    public function index(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        return response()->json(DB::table('ai_editorial_drafts')->when($request->query('feature') === 'trend_draft', fn ($q) => $q->where('feature', 'trend_draft'))->orderByDesc('id')
            ->select(['id', 'feature', 'slot_key', 'status', 'request_id',
                'reviewed_by', 'publication_at', 'published_at', 'created_at', 'cover_status', 'cover_error_code'])
            ->simplePaginate(30));
    }

    public function show(Request $request, int $draft, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $row = DB::table('ai_editorial_drafts')->find($draft);
        abort_unless($row, 404);
        $generation = $row->feature === 'trend_draft' && $row->request_id ? DB::table('ai_requests')->where('id', $row->request_id)->first(['status','error_code','generation_diagnostics','result_encrypted']) : null;
        $content = $row->payload_encrypted ? json_decode(Crypt::decryptString($row->payload_encrypted), true) : null;
        $decisionReason = null;
        if ($generation && in_array($generation->error_code, ['TREND_NO_PUBLISH', 'TREND_NEEDS_REVIEW'], true) && $generation->result_encrypted) {
            $decision = json_decode(Crypt::decryptString($generation->result_encrypted), true);
            $decisionReason = $decision['reason'] ?? null;
        }
        $duplicateFields = [];
        if ($row->feature === 'trend_draft' && is_array($content) && in_array($row->status, ['pending_review','approved'], true)) {
            $settings = app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get();
            if ($settings['unique_titles'] || $generation?->error_code === 'TREND_REPEATED_CONTENT') {
                $duplicateFields = app(\App\Domain\AI\Services\EditorialHistory::class)->trendDuplicates($content, (int) $settings['history_days'], (int) $row->id, true, (int) $settings['similarity_threshold']);
            }
        }
        return response()->json(['id' => $row->id, 'feature' => $row->feature,
            'status' => $row->status, 'publication_at' => $row->publication_at,
            'cover_status' => $row->cover_status, 'cover_error_code' => $row->cover_error_code,
            'error_code' => ($row->feature === 'trend_draft' && $row->trend_research_error) ? $row->trend_research_error : ($row->request_id && ($row->status === 'failed' || ($row->feature === 'trend_draft' && $generation?->error_code !== null))
                ? ($row->feature === 'trend_draft' ? $generation?->error_code : DB::table('ai_requests')->where('id', $row->request_id)->value('error_code')) : ($row->trend_research_error ?? null)),
            'request_status' => $generation?->status,
            'generation_diagnostics' => $generation ? json_decode($generation->generation_diagnostics ?? 'null', true) : null,
            'generation_attempts' => $row->feature === 'trend_draft' ? $row->generation_attempts : null,
            'trend_research_diagnostics' => $row->feature === 'trend_draft' ? json_decode($row->trend_research_diagnostics ?? 'null', true) : null,
            'trend_quality' => $row->feature === 'trend_draft' ? json_decode($row->trend_quality ?? 'null', true) : null,
            'trend_sources' => $row->feature === 'trend_draft' ? DB::table('trend_sources')->whereIn('id', json_decode($row->source_refs_json ?? '[]',true) ?: [])->get(['canonical_url','publisher','published_at','research_page_date','rights_status']) : [],
            ...($row->feature === 'trend_draft' ? ['duplicate_fields' => $duplicateFields] : []),
            'decision_reason' => $decisionReason, 'content' => $content,
            ...($row->feature === 'trend_draft' ? [
                'body_html' => is_array($content) ? \Illuminate\Support\Str::markdown((string) ($content['body_markdown'] ?? ''), ['html_input' => 'strip', 'allow_unsafe_links' => false, 'max_nesting_level' => 20, 'max_delimiters_per_line' => 500]) : null,
                'can_delete' => \App\Domain\Careers\Services\CareerTrendGeneration::canDeleteDraft($row->status, $generation?->status, $row->cover_status),
                'can_retry' => (in_array($row->status, ['failed','cancelled','pending_review'], true) && $row->trend_research_context && $row->generation_attempts < 6 && $row->trend_research_attempts < 6
                    && (($generation?->status === 'completed' && in_array($generation->error_code, \App\Domain\Careers\Services\CareerTrendGeneration::EVIDENCE_DECISIONS, true)) || (! $row->request_id && in_array($row->trend_research_error, ['TREND_NO_PUBLISH', 'INSUFFICIENT_SOURCES'], true))))
                    || in_array($row->status, ['failed', 'pending_review'], true) && (int) $row->generation_attempts < 6 && (($generation && ($generation->status === 'failed' || ($generation->status === 'completed' && in_array($generation->error_code, ['TREND_QUALITY_BELOW_MINIMUM', 'TREND_REPEATED_CONTENT'], true))) && (AiEditorialService::manualRetryable($generation->error_code) || in_array($generation->error_code, \App\Domain\Careers\Services\CareerTrendGeneration::RETRYABLE, true))) || (! $row->request_id && $row->trend_research_error && $row->trend_research_error !== 'TREND_RESEARCH_OUTCOME_UNKNOWN' && $row->trend_research_attempts < 6)),
            ] : [])]);
    }

    public function generateScenario(Request $request, AiAdminAccess $access,
        AiEditorialService $editorial): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate(['date' => ['required', 'date_format:Y-m-d']]);
        try {
            return response()->json($editorial->queueScenarioSlot($data['date']), 202);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    public function trendSources(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        return response()->json(DB::table('trend_sources')->where('rights_status', 'verified')->latest('id')
            ->select(['id', 'canonical_url', 'publisher', 'published_at'])->simplePaginate(30));
    }

    public function verifyTrendSource(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate([
            'canonical_url' => ['required', 'url:https', 'max:500'],
            'publisher' => ['required', 'string', 'max:160'],
            'excerpt' => ['required', 'string', 'min:80', 'max:5000'],
            'published_at' => ['nullable', 'date'],
            'rights_confirmed' => ['required', 'accepted'],
            'reason' => ['required', 'string', 'min:8', 'max:500'],
        ]);
        $id = DB::transaction(function () use ($data, $request, $access): int {
            if (DB::table('trend_sources')->where('canonical_url',$data['canonical_url'])->exists()) throw \Illuminate\Validation\ValidationException::withMessages(['canonical_url'=>'This source already exists in the evidence library.']);
            $id = DB::table('trend_sources')->insertGetId([
                'canonical_url' => $data['canonical_url'], 'publisher' => $data['publisher'],
                'published_at' => $data['published_at'] ?? null,
                'content_hash' => hash('sha256', $data['excerpt']),
                'rights_status' => 'verified', 'excerpt_encrypted' => Crypt::encryptString($data['excerpt']),
                'verified_by' => $request->user()->id, 'created_at' => now(), 'updated_at' => now(),
            ]);
            $access->audit($request->user()->id, 'sources.verify', 'trend_sources', $id,
                null, ['source_hash' => hash('sha256', $data['canonical_url'])], $data['reason']);
            return $id;
        });
        return response()->json(['id' => $id], 201);
    }

    public function generateTrend(Request $request, AiAdminAccess $access,
        AiEditorialService $editorial): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate([
            'source_ids' => ['required', 'array', 'min:1', 'max:8'],
            'brief' => ['nullable', 'string', 'max:2000'],
            'source_ids.*' => ['integer', 'min:1', 'distinct'],
            'slot_key' => ['required', 'string', 'max:100', 'regex:/^[a-z0-9:-]+$/', 'not_regex:/^trend-scheduled:/'],
        ]);
        try {
            // The legacy verified-source endpoint must reserve topics under the same lock as worldwide research.
            $result = DB::transaction(function () use ($editorial, $data) {
                $settings = app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get(lock: true);
                $existing = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('slot_key', $data['slot_key'])->first();
                if ($existing) return ['draft_id' => $existing->id, 'status' => $existing->status];
                $settings = app(\App\Domain\Careers\Services\CareerTrendTopicRotation::class)->reserve($settings, $data['slot_key']);
                return $editorial->createTrendDraft($data['source_ids'], $data['slot_key'], $data['brief'] ?? null, manualSettings: $settings);
            }, 3);
            return response()->json($result, 202);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    public function publishRubric(Request $request, int $scenario, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate([
            'criteria' => ['required', 'array', 'min:1', 'max:10'],
            'criteria.*.key' => ['required', 'string', 'max:60', 'regex:/^[a-z][a-z0-9_]*$/'],
            'criteria.*.description' => ['required', 'string', 'min:10', 'max:500'],
            'criteria.*.max_points' => ['required', 'integer', 'min:1', 'max:10'],
            'reason' => ['required', 'string', 'min:8', 'max:500'],
        ]);
        $keys = array_column($data['criteria'], 'key');
        $max = array_sum(array_column($data['criteria'], 'max_points'));
        abort_if(count($keys) !== count(array_unique($keys)) || $max !== 10, 422,
            'Rubric must have unique criteria and total 10 points.');
        $version = DB::transaction(function () use ($scenario, $data, $access, $request, $max): int {
            $exists = DB::table('scenarios')->where('id', $scenario)->lockForUpdate()->first();
            abort_unless($exists, 404);
            $version = (int) DB::table('scenario_rubric_versions')->where('scenario_id', $scenario)->max('version') + 1;
            $id = DB::table('scenario_rubric_versions')->insertGetId([
                'scenario_id' => $scenario, 'version' => $version,
                'criteria_json' => json_encode($data['criteria'], JSON_THROW_ON_ERROR),
                'max_score' => $max, 'approved_by' => $request->user()->id,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $access->audit($request->user()->id, 'rubric.publish', 'scenario_rubric_versions',
                $id, null, ['scenario_id' => $scenario, 'version' => $version], $data['reason']);
            return $version;
        }, 3);
        return response()->json(['version' => $version], 201);
    }

    public function edit(Request $request, int $draft, AiEditorialService $editorial): JsonResponse
    {
        $data = $request->validate([
            'content' => ['required', 'array'],
            'reason' => ['required', 'string', 'min:8', 'max:500'],
        ]);
        try {
            $editorial->edit($request->user(), $draft, $data['content'], $data['reason']);
            return response()->json(['status' => 'pending_review']);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    public function approve(Request $request, int $draft, AiEditorialService $editorial): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:8', 'max:500'],
            'publication_mode' => ['sometimes', 'in:immediate,schedule'],
            'publication_at' => ['required_if:publication_mode,schedule', 'date_format:Y-m-d\TH:i'],
            'editorial_checks' => ['required_with:publication_mode', 'array', 'size:4'],
            'editorial_checks.*' => ['required', 'distinct', 'in:sources,headline,takeaway,disclosure'],
        ]);
        try {
            if (isset($data['publication_mode'])) {
                app(AiAdminAccess::class)->authorize($request->user(), 'ai.manage_editorial');
                abort_unless(DB::table('ai_editorial_drafts')->where('id', $draft)->where('feature', 'trend_draft')->exists(), 404);
                $publication = $data['publication_mode'] === 'schedule'
                    ? \Illuminate\Support\Carbon::createFromFormat('!Y-m-d\TH:i', $data['publication_at'], app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get()['timezone']) : null;
                $editorial->approve($request->user(), $draft, $data['reason'], trendPublication: $publication, releaseImmediately: $data['publication_mode'] === 'immediate');
                if ($data['publication_mode'] === 'immediate') {
                    try {
                        $id = $editorial->publish($request->user(), $draft, $data['reason'], releaseTrendNow: true);
                        return response()->json(['status' => 'published', 'subject_id' => $id]);
                    } catch (AiFailure $e) {
                        // Approval is already durable; do not claim publication if a release check fails.
                        return response()->json(['status' => 'approved', 'release_code' => $e->safeCode]);
                    }
                }
            } else {
                $editorial->approve($request->user(), $draft, $data['reason']);
            }
            return response()->json(['status' => 'approved']);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode, ...($e->safeCode === 'TREND_REPEATED_CONTENT' ? ['duplicate_fields' => $e->details['duplicate_fields'] ?? []] : [])], $e->httpStatus);
        }
    }

    public function publish(Request $request, int $draft, AiEditorialService $editorial): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:8', 'max:500']]);
        try {
            $id = $editorial->publish($request->user(), $draft, $data['reason']);
            return response()->json(['status' => 'published', 'subject_id' => $id]);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }
}
