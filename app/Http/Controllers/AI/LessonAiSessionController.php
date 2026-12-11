<?php

namespace App\Http\Controllers\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\LessonAiContext;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/** Loaded only when a member opens the lesson's AI tab. */
final class LessonAiSessionController extends Controller
{
    public function __invoke(Request $request, LessonAiContext $context, AiFeatureCatalog $catalog, CurrentMemberPlan $plans): JsonResponse
    {
        $subject = $request->validate([
            'course_slug' => ['required', 'string', 'max:200'],
            'focus' => ['sometimes', 'in:practice_review'],
            'lesson_key' => ['required', 'string', 'regex:/^[a-f0-9]{64}$/D'],
        ]);
        try {
            [$course, , $scope] = $context->authorized($request->user(), $subject);
            $feature = $catalog->get(AiFeatureCatalog::LESSON_ASSISTANT);
            if (! MemberFeatureAccess::allowsAi($plans->code($request->user()), AiFeatureCatalog::LESSON_ASSISTANT, $feature->min_plan)) {
                throw new AiFailure('NOT_ENTITLED', 403);
            }
        } catch (AiFailure $failure) {
            return response()->json(['code' => $failure->safeCode], $failure->httpStatus)->header('Cache-Control', 'private, no-store');
        }
        $conversation = DB::table('ai_conversations')->where('user_id', $request->user()->id)
            ->where('feature_scope', $catalog->family(AiFeatureCatalog::LESSON_ASSISTANT))->where('status', 'active')
            ->where('subject_type', $scope)->where('subject_id', $course->id)->orderByDesc('id')->value('id');
        $messages = [];
        $pending = null;
        if ($conversation) {
            $requestRow = DB::table('ai_requests')->where('conversation_id', $conversation)->where('user_id', $request->user()->id)
                ->whereIn('status', ['queued', 'reserved', 'running', 'provider_status_unknown'])->orderByDesc('id')
                ->first(['id', 'request_uuid', 'payload_encrypted']);
            $messages = DB::table('ai_messages')->where('conversation_id', $conversation)
                ->whereIn('role', ['user', 'assistant'])
                ->when($requestRow, fn ($query) => $query->where('request_id', '<>', $requestRow->id))->orderByDesc('id')->limit(($subject['focus'] ?? null) === 'practice_review' ? 2 : 60)->get(['role', 'content_encrypted'])
                ->reverse()->map(function ($row): array {
                    $content = Crypt::decryptString($row->content_encrypted);
                    if ($row->role === 'assistant') {
                        $data = json_decode($content, true);
                        return ['role' => 'assistant', 'text' => (string) ($data['answer'] ?? ''), 'reference' => $data['nextStep'] ?? null, 'references' => $data['references'] ?? [], 'followups' => $data['suggested_followups'] ?? []];
                    }
                    return ['role' => 'user', 'text' => $content];
                })->values()->all();
            if ($requestRow) {
                $payload = json_decode(Crypt::decryptString($requestRow->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
                $pending = ['request_id' => $requestRow->request_uuid, 'text' => (string) ($payload['message'] ?? '')];
            }
        }
        app(\App\Domain\AI\Services\AiMemberAllowance::class)->sync($request->user());
        return response()->json([
            'credits_available' => app(\App\Domain\AI\Services\AiCreditService::class)->balance((int) $request->user()->id)['available'],
            'conversation_id' => $conversation, 'messages' => $messages, 'pending' => $pending,
            'billing_error' => AiFeatureCatalog::usesSharedAssistantAllowance(AiFeatureCatalog::LESSON_ASSISTANT) && (int) $feature->credit_tariff <= 0 ? 'AI_CREDIT_RATE_NOT_CONFIGURED' : null,
            'credits' => (int) $feature->credit_tariff, 'max_chars' => min(2000, (int) $feature->max_input_chars),
        ])->header('Cache-Control', 'private, no-store');
    }
}
