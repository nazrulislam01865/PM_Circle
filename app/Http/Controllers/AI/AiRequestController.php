<?php

namespace App\Http\Controllers\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Services\ResumeCreditPricing;
use App\Domain\AI\Support\AiFailure;
use App\Http\Controllers\Controller;
use App\Http\Requests\AI\StartAiRequestRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class AiRequestController extends Controller
{
    public function store(StartAiRequestRequest $request, AiGateway $gateway): JsonResponse
    {
        try {
            $receipt = $gateway->submit($request->user(), $request->validated());
            return response()->json($receipt, in_array($receipt['status'], ['completed', 'failed'], true) ? 200 : 202);
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode, 'message' => $e->safeCode === 'INSUFFICIENT_CREDITS' && isset($e->details['available'], $e->details['required']) ? sprintf('This request needs %d credits; you have %d available.', $e->details['required'], $e->details['available']) : $this->safeMessage($e->safeCode), ...($e->safeCode === 'INSUFFICIENT_CREDITS' ? $e->details : []), ...(!empty($e->details['retry_at']) ? ['retry_at' => $e->details['retry_at']] : [])], $e->httpStatus);
        }
    }

    public function show(Request $request, string $uuid): JsonResponse
    {
        $row = DB::table('ai_requests')->where('request_uuid', $uuid)
            ->where('user_id', $request->user()->id)->first();
        abort_unless($row, 404);
        $response = ['request_id' => $row->request_uuid, 'status' => $row->status,
            'feature' => $row->feature_code, 'credits_reserved' => (int) $row->estimated_hold,
            'credits_charged' => (int) $row->final_charge];
        if ($row->status === 'queued' && $row->retry_at !== null) {
            $response['retry_at'] = \Illuminate\Support\Carbon::parse($row->retry_at)->toIso8601String();
        }
        if ($row->status === 'completed') {
            $response['usage'] = [
                'input_tokens' => (int) $row->input_tokens, 'cached_input_tokens' => (int) $row->cached_tokens,
                'output_tokens' => (int) $row->output_tokens,
            ];
            // Synchronous private extraction returns its content only to the upload request.
            if ($row->result_encrypted !== null) $response['result'] = json_decode(Crypt::decryptString($row->result_encrypted), true);
        } elseif (in_array($row->status, ['failed', 'cancelled', 'provider_status_unknown'], true)) {
            $response['code'] = $row->error_code ?: 'RECONCILING';
        }
        return response()->json($response)->header('Cache-Control', 'private, no-store');
    }

    public function features(Request $request, AiFeatureCatalog $catalog,
        \App\Domain\Billing\Queries\CurrentMemberPlan $plans): JsonResponse
    {
        if (! config('pm-ai.enabled')) {
            return response()->json(['enabled' => false, 'features' => []]);
        }
        $features = DB::table('ai_features as f')->leftJoin('ai_prompt_versions as p', function ($join) {
            $join->on('p.feature_code', '=', 'f.code')->on('p.version', '=', 'f.prompt_version');
        })->where('f.enabled', true)
            ->whereNotIn('f.code', ['scenario_generate', 'trend_draft', 'daily_challenge_review'])
            ->get(['f.code', 'f.min_plan', 'f.credit_tariff', 'f.tariff_version', 'f.max_input_chars', 'f.max_output_tokens', 'p.template']);
        $plan = $plans->code($request->user());
        $features = $features->filter(fn ($f) => \App\Domain\Billing\Queries\MemberFeatureAccess::allowsAi($plan, $f->code, $f->min_plan))->values()->map(function ($f) {
            if ($f->code === 'resume_rewrite') {
                $f->credit_rate = (int) $f->credit_tariff;
                $f->credit_hold_overhead = ResumeCreditPricing::overhead((string) $f->template, (int) $f->max_output_tokens);
            }
            unset($f->template, $f->max_output_tokens);
            return $f;
        });
        return response()->json(['enabled' => true, 'features' => $features]);
    }

    public function history(Request $request): JsonResponse
    {
        $rows = DB::table('ai_requests')->where('user_id', $request->user()->id)
            ->orderByDesc('id')->select(['request_uuid', 'feature_code', 'status',
                'final_charge', 'estimated_hold', 'created_at', 'completed_at'])
            ->simplePaginate(25);
        return response()->json($rows);
    }

    private function safeMessage(string $code): string
    {
        return match ($code) {
            'CHAT_LIMIT_REACHED', 'CONVERSATION_LIMIT_REACHED' => 'Your AI reply limit has been reached.',
            'COURSE_AI_DAILY_LIMIT', 'FEATURE_DAILY_LIMIT_REACHED' => 'Your daily AI request allowance has been reached.',
            'COURSE_AI_CYCLE_LIMIT' => 'Your membership cycle AI reply allowance has been reached.',
            'AI_CONCURRENT_LIMIT', 'COURSE_AI_CONCURRENT_LIMIT' => 'Another AI request is pending. Wait for it to finish or check its status.',
            'RATE_LIMITED' => 'Too many AI submissions in a short time. Try again in one minute.',
            'PROVIDER_RATE_LIMITED', 'PROVIDER_UNAVAILABLE' => 'AI is temporarily busy. Try again after the provider cooldown. No credits were charged.',
            'PROVIDER_QUOTA_EXHAUSTED' => 'AI is temporarily unavailable. An administrator must review the provider billing or quota.',

            'INSUFFICIENT_CREDITS' => 'Your available AI credit balance is insufficient.',
            'AI_CREDIT_RATE_NOT_CONFIGURED' => 'An administrator must configure a positive credit charge for this assistant. No credits were charged.',
            'AI_TOKEN_LIMIT_REACHED' => 'The PMP provider-token safety ceiling cannot cover another reply. This is separate from your credit balance.',
            'LEDGER_RECONCILIATION_REQUIRED' => 'Your credit balance requires an administrator consistency check. No credits were charged.',
            'PRICE_CHANGED' => 'The credit price changed. Please review and confirm it again.',
            'CONVERSATION_BUSY' => 'A reply is already being prepared. Please check its status.',
            'SUBJECT_NOT_ACCESSIBLE' => 'This lesson is no longer available to your account. Reload the lesson and check your enrollment.',
            'MESSAGE_REQUIRED', 'MESSAGE_TOO_LONG' => 'Enter a question within the allowed length.',
            'NO_MATCHING_COURSES' => 'No published courses match your selections. Try changing a filter.',
            'NARROW_COURSE_SELECTION' => 'Please select a more specific topic or career level.',
            'INVALID_STARTING_POINT' => 'Please review your course preferences.',
            'NOT_ENTITLED' => 'Your membership does not include this AI feature.',
            'ANSWER_CHANGED' => 'Your saved answer changed. Reopen it before requesting AI review.',
            'ANSWER_REVIEW_NOT_READY' => 'Save a nonempty answer before requesting AI evaluation.',
            'CONSENT_REQUIRED' => 'Explicit permission is required before sending content to AI.',
            default => 'This AI operation is unavailable. Please review its eligibility or try again later.',
        };
    }
}
