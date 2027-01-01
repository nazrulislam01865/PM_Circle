<?php

namespace App\Http\Controllers\Account;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Services\ResumeExtractionQueue;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Http\Requests\Settings\ResumeAssistantRequest;
use App\Domain\Identity\Services\ResumeAssistantProfile;
use App\Domain\Identity\Services\ResumeHistory;
use App\Domain\Identity\Services\ResumeLayout;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

final class ResumeAssistantController extends Controller
{
    public function __invoke(Request $request, CurrentMemberPlan $plans, ResumeAssistantProfile $profiles)
    {
        $plan = $plans->code($request->user());
        $allowedModels = MemberFeatureAccess::resumeAi($plan) && config('pm-ai.enabled') ? app(AiRuntimeSettings::class)->allowedModels() : [];
        $features = $allowedModels === [] ? [] : DB::table('ai_features as f')->whereIn('f.code', ['resume_analyze', 'resume_rewrite'])->where('f.enabled', true)
            ->get(['f.code', 'f.min_plan', 'f.credit_tariff', 'f.model', 'f.max_input_chars'])
            ->filter(fn ($row) => config('pm-ai.enabled') && MemberFeatureAccess::allowsAi($plan, $row->code, $row->min_plan) && in_array($row->model, $allowedModels, true))->values()->map(fn ($row) => [
                'code' => $row->code, 'credits' => (int) $row->credit_tariff, 'max_input_chars' => (int) $row->max_input_chars,
                ...($row->code === 'resume_rewrite' ? ['credit_rate' => (int) $row->credit_tariff] : []),
            ]);
        $snapshot = $profiles->snapshot($request->user());
        $draft = null;
        if ($encrypted = $request->session()->get('resume_assistant.'.$request->user()->id)) {
            try { $draft = json_decode(Crypt::decryptString($encrypted), true, flags: JSON_THROW_ON_ERROR); } catch (\Throwable) { $request->session()->forget('resume_assistant.'.$request->user()->id); }
        }
        return Inertia::render('account/ResumeAssistant', ['aiUsage' => rescue(function () use ($request) { $usage = app(\App\Domain\AI\Services\MemberAiUsage::class)->summary($request->user(), includeActivity: false); return isset($usage['remaining'], $usage['allocated'], $usage['periodEnd']) ? ['remaining' => (int) $usage['remaining'], 'allocated' => (int) $usage['allocated'], 'resets' => $usage['periodEnd']] : null; }, null, false), 'profile' => $snapshot, 'layout' => ResumeLayout::forUser($request->user()), 'draft' => $draft, 'templates' => \App\Domain\Identity\Services\ResumeBuilderTemplates::catalog(), 'resumes' => $request->user()->resumes()->latest('id')->limit(30)->get(['id', 'original_name']), 'features' => $features, 'aiExtractionEnabled' => MemberFeatureAccess::resumeAi($plan) && app(\App\Domain\AI\Services\ResumeExtractionSettings::class)->enabled(), 'aiExtractionCreditRate' => MemberFeatureAccess::resumeAi($plan) && app(\App\Domain\AI\Services\ResumeExtractionSettings::class)->enabled() ? app(\App\Domain\AI\Services\ResumeExtractionSettings::class)->creditRate() : null]);
    }
    public function extract(Request $request, \App\Services\Resume\ResumeTextExtractor $reader, \App\Services\Resume\ResumeTemplateParser $parser): \Illuminate\Http\JsonResponse
    {
        if ($request->boolean('use_ai')) {
            abort_unless(MemberFeatureAccess::resumeAi(app(CurrentMemberPlan::class)->code($request->user())), 403);
        }
        $request->validate(['resume' => ['required', 'file', 'mimes:pdf,docx,txt', 'extensions:pdf,docx,txt', 'max:5120'], 'use_ai' => ['sometimes', 'boolean'], 'ai_consent' => ['required_if:use_ai,1', 'sometimes', 'accepted']]);
        if ($request->boolean('use_ai') && ! $request->boolean('ai_consent')) {
            throw \Illuminate\Validation\ValidationException::withMessages(['resume' => 'Consent is required before sending résumé text to AI.']);
        }
        $file = $request->file('resume');
        try {
            $text = $reader->extractTemplate($file->getPathname(), strtolower($file->getClientOriginalExtension()));
            if ($request->boolean('use_ai')) {
                $imports = app(ResumeExtractionQueue::class);
                $id = $imports->start((int) $request->user()->id, $text, strtolower($file->getClientOriginalExtension()) === 'pdf');
                return $this->extractionStatus($request, $id, $imports);
            }
            $result = $parser->parse($text);
            if (strtolower($file->getClientOriginalExtension()) === 'pdf') {
                $result['warnings'][] = 'PDF extraction reads the first ten pages. Check the original document for any additional pages.';
            }
            return response()->json($result)->header('Cache-Control', 'private, no-store');
        } catch (\App\Domain\AI\Support\AiFailure $error) {
            return $this->extractionError($error);
        } catch (\RuntimeException $error) {
            throw \Illuminate\Validation\ValidationException::withMessages(['resume' => $request->boolean('use_ai') ? 'AI import could not finish. You can still import without AI.' : $error->getMessage()]);
        }
    }

    public function extractionStatus(Request $request, string $id, ResumeExtractionQueue $imports): \Illuminate\Http\JsonResponse
    {
        $state = $imports->read((int) $request->user()->id, $id);
        if (! $state) {
            return response()->json(['message' => 'This import has expired. Choose your document again.'], 404)->header('Cache-Control', 'private, no-store');
        }
        if ($state['status'] === 'completed') {
            // Preserve JSON objects for empty field/section maps after encrypted cache round-trips.
            $result = $state['result'];
            $result['fields'] = (object) $result['fields'];
            $result['document'] = (object) $result['document'];
            return response()->json($result)->header('Cache-Control', 'private, no-store');
        }
        if ($state['status'] === 'failed') {
            return $this->extractionError(new AiFailure($state['code'], (int) $state['http_status'], details: ['request_id' => $state['reference'] ?? null]));
        }
        if ($state['status'] === 'queued' && $state['start_by'] < now()->timestamp) {
            $imports->expireQueued((int) $request->user()->id, $id);
            $state = $imports->read((int) $request->user()->id, $id);
            if ($state && in_array($state['status'], ['completed', 'failed'], true)) {
                return $this->extractionStatus($request, $id, $imports);
            }
            if (! $state) {
                return $this->extractionError(new AiFailure('EXTRACTION_QUEUE_TIMEOUT', 503));
            }
        }
        return response()->json(['status' => $state['status'], 'import_id' => $id], 202)->header('Cache-Control', 'private, no-store');
    }

    private function extractionError(AiFailure $error): \Illuminate\Http\JsonResponse
    {
        $message = match ($error->safeCode) {
            'EXTRACTION_OUTPUT_LIMIT' => 'AI could not finish this longer document. You can import it without AI. No credits were charged.',
            'EXTRACTION_INCOMPLETE', 'EXTRACTION_INVALID_OUTPUT' => 'AI could not read all the details. Import without AI or try again. No credits were charged.',
            'EXTRACTION_DECLINED' => 'AI could not process this document. You can import it without AI.',
            'INSUFFICIENT_CREDITS' => 'You do not have enough AI credits. Import without AI or top up your balance.',
            'RECONCILING', 'PROVIDER_STATUS_UNKNOWN' => 'The AI service did not reply in time. Try again in about 2 minutes, or import without AI now.',
            'PROVIDER_UNAVAILABLE' => 'The AI service could not be reached. No credits were charged. Try again shortly, or import without AI.',
            'FEATURE_DAILY_LIMIT_REACHED' => 'Your daily AI limit has been reached. Import without AI or try again later.',
            'NOT_ENTITLED' => 'AI extraction is not included in your current plan. You can import without AI.',
            'PAYMENT_REVIEW_REQUIRED' => 'Your AI credit account needs attention. You can import without AI.',
            'AI_CONCURRENT_LIMIT' => 'Another AI request is pending. Wait for it to finish, or import without AI.',
            'EXTRACTION_ALREADY_RUNNING', 'RATE_LIMITED' => 'Another résumé import is already running. Try again after it finishes, or import without AI.',
            'PROVIDER_RATE_LIMITED' => 'The AI provider is receiving too many requests. Try again shortly, or import without AI.',
            'EXTRACTION_QUEUE_TIMEOUT', 'EXTRACTION_QUEUE_FAILED', 'EXTRACTION_QUEUE_UNAVAILABLE' => 'AI import could not finish. Please retry or import without AI.',
            'DAILY_AI_BUDGET_REACHED', 'MONTHLY_AI_BUDGET_REACHED', 'FEATURE_AI_BUDGET_REACHED' => 'The AI service has reached its spending limit. You can still import without AI.',
            'PROVIDER_AUTH_FAILED', 'PROVIDER_PERMISSION_DENIED' => 'The AI connection needs attention from an administrator. You can still import without AI.',
            'PROVIDER_QUOTA_EXHAUSTED' => 'The AI service has reached its provider quota. You can still import without AI.',
            'PROVIDER_NOT_CONFIGURED', 'MODEL_PRICE_NOT_APPROVED', 'INVALID_FEATURE_CONFIGURATION',
            'EXTRACTION_TOKEN_CONFIGURATION_REJECTED', 'EXTRACTION_SCHEMA_REJECTED', 'EXTRACTION_REASONING_REJECTED', 'PROVIDER_INVALID_REQUEST',
            'PROVIDER_MODEL_NOT_FOUND', 'EXTRACTION_PROVIDER_REJECTED', 'PROVIDER_REJECTED' => 'AI import is temporarily unavailable. You can still import your résumé without AI.',
            default => 'AI import is temporarily unavailable. You can still import your résumé without AI.',
        };
        // Keep technical details available for administrators, not in the member-facing message.
        return response()->json(['message' => $message, 'errors' => ['resume' => [$message]], 'code' => $error->safeCode,
            'reference' => isset($error->details['request_id']) ? (int) $error->details['request_id'] : null], $error->httpStatus)->header('Cache-Control', 'private, no-store');
    }

    public function export(ResumeAssistantRequest $request, \App\Domain\Identity\Services\ResumeExport $exports): \Illuminate\Http\Response
    {
        $data = $request->validated();
        // Export the reviewed editor snapshot only; never save or modify a profile.
        return $exports->render(array_intersect_key($data, array_flip(['name', 'email', 'role', 'location', 'summary'])), $data['document'], $data['format'], $data['template_id'] ?? null, $data['layout'] ?? ResumeLayout::forUser($request->user()));
    }

    /** Remembers the member's length and spacing choices for the preview, PDF and Word. */
    public function saveLayout(Request $request): \Illuminate\Http\JsonResponse
    {
        $data = $request->validate(ResumeLayout::rules('layout', 'required'));

        return response()->json(['layout' => ResumeLayout::saveFor($request->user(), $data['layout'])])->header('Cache-Control', 'private, no-store');
    }

    public function history(Request $request, ResumeHistory $history): \Illuminate\Http\JsonResponse
    {
        return response()->json(['versions' => $history->list((int) $request->user()->id), 'keep' => ResumeHistory::KEEP])
            ->header('Cache-Control', 'private, no-store');
    }

    public function historyVersion(Request $request, int $version, ResumeHistory $history): \Illuminate\Http\JsonResponse
    {
        $content = $history->find((int) $request->user()->id, $version);
        abort_if($content === null, 404);

        return response()->json($content)->header('Cache-Control', 'private, no-store');
    }

    public function clearHistory(Request $request, ResumeHistory $history): \Illuminate\Http\Response
    {
        $history->clear((int) $request->user()->id);

        return response()->noContent();
    }

    /** Removes the member's own draft and its saved copies. The profile is never touched. */
    public function destroyDraft(Request $request, ResumeHistory $history): \Illuminate\Http\RedirectResponse
    {
        DB::transaction(fn () => $history->clear((int) $request->user()->id));
        $request->session()->forget('resume_assistant.'.$request->user()->id);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Résumé draft deleted.']);

        return redirect()->back(303, [], route('member.resume-assistant'));
    }

    public function save(ResumeAssistantRequest $request, ResumeAssistantProfile $profiles, ResumeHistory $history)
    {
        $data = $request->validated();
        $key = 'resume_assistant.'.$request->user()->id;
        if ($data['action'] === 'draft') {
            $request->session()->put($key, Crypt::encryptString(json_encode($data, JSON_THROW_ON_ERROR)));
            Inertia::flash('toast', ['type' => 'success', 'message' => 'Draft saved for this session.']);
        } else {
            $profiles->submit($request->user(), $data);
            $request->session()->forget($key);
            Inertia::flash('toast', ['type' => 'success', 'message' => 'Profile updated.']);
        }
        // The save above already succeeded. A history problem is reported, never shown as a failed save.
        rescue(fn () => $history->record((int) $request->user()->id, $data['action'], $data));
        return array_key_exists('document', $data)
            ? redirect()->route('profile.edit', ['tab' => 'assistant'])
            : redirect()->route('member.resume-assistant');
    }
}
