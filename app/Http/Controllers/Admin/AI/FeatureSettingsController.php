<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\FeatureConnectionStatus;
use App\Http\Controllers\Controller;
use App\Services\Exam\PmpExamSettings;
use Illuminate\Http\Request;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class FeatureSettingsController extends Controller
{
    private const PMP = ['pmp_explain', 'pmp_followup'];

    public function pmp(Request $request, AiAdminAccess $access, PmpExamSettings $exam, FeatureConnectionStatus $connection): Response
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $features = DB::table('ai_features')->whereIn('code', self::PMP)->get(['code', 'enabled', 'model', 'min_plan'])->keyBy('code');
        $models = array_values(array_filter(app(\App\Domain\AI\Services\AiRuntimeSettings::class)->allowedModels(), fn ($model) => preg_match('/^(?:gpt-|o[1-9])/', $model)));
        return Inertia::render('admin/PmpAiSettings', [
            'features' => $features, 'exam' => $exam->get(), 'models' => $models,
            'connection' => $connection->status('pmp', $features->get('pmp_explain')?->model, (bool) $features->get('pmp_explain')?->enabled),
        ]);
    }

    public function updatePmp(Request $request, AiAdminAccess $access): RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $models = array_values(array_filter(app(\App\Domain\AI\Services\AiRuntimeSettings::class)->allowedModels(), fn ($model) => preg_match('/^(?:gpt-|o[1-9])/', $model)));
        $data = $request->validate([
            'features' => ['required', 'array:pmp_explain,pmp_followup'],
            'features.pmp_explain' => ['required', 'array:enabled,model'],
            'features.pmp_followup' => ['required', 'array:enabled,model'],
            'features.*.enabled' => ['required', 'boolean'],
            'features.*.model' => ['sometimes', 'required', Rule::in($models)],
        ]);
        if ($data['features']['pmp_followup']['enabled'] && ! $data['features']['pmp_explain']['enabled']) {
            throw ValidationException::withMessages(['features.pmp_followup.enabled' => 'Enable question explanations before follow-up tutoring.']);
        }
        DB::transaction(function () use ($data, $request, $access, $models): void {
            $rows = DB::table('ai_features')->whereIn('code', self::PMP)->orderBy('code')->lockForUpdate()->get()->keyBy('code');
            foreach (self::PMP as $code) {
                $before = $rows->get($code);
                if (! $before) throw ValidationException::withMessages(['features' => 'Initialize the existing PMP AI features first.']);
                // Connection management saves models independently. Do not overwrite a newer
                // connection when the administrator only saves tutor switches.
                $values = ['enabled' => $data['features'][$code]['enabled'],
                    'model' => $data['features'][$code]['model'] ?? $before->model];
                if ($values['enabled'] && (! in_array($values['model'], $models, true)
                    || ! DB::table('ai_prompt_versions')->where('feature_code', $code)->where('version', $before->prompt_version)->whereNotNull('published_at')->exists()
                    || ! DB::table('ai_model_prices')->where('model', $values['model'])->where('effective_from', '<=', now())->exists())) {
                    throw ValidationException::withMessages(["features.$code.model" => 'An allowed model, approved prompt and current model price are required.']);
                }
                if ((bool) $before->enabled === (bool) $values['enabled'] && $before->model === $values['model']) continue;
                DB::table('ai_features')->where('id', $before->id)->update([...$values, 'updated_at' => now()]);
                $access->audit($request->user()->id, 'pmp_ai.settings.update', 'ai_features', $before->id,
                    ['enabled' => (bool) $before->enabled, 'model' => $before->model], $values, 'Administrator updated PMP tutor settings');
            }
        }, 3);
        return back();
    }

    public function courseAssistant(Request $request, AiAdminAccess $access, FeatureConnectionStatus $connection): Response
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $code = AiFeatureCatalog::LESSON_ASSISTANT;
        $feature = DB::table('ai_features')->where('code', $code)->first(['enabled', 'model', 'min_plan', 'daily_limit', 'max_output_tokens', 'credit_tariff', 'lesson_context_bytes', 'lesson_history_messages']);
        return Inertia::render('admin/CourseAssistantSettings', [
            'feature' => $feature,
            'connection' => $connection->status($code, $feature?->model, (bool) $feature?->enabled),
            'gatewayEnabled' => (bool) config('pm-ai.enabled'),
            'canBudget' => $access->allows($request->user(), 'ai.manage_quotas'),
        ]);
    }

    public function updateCourseAssistant(Request $request, AiAdminAccess $access, AiFeatureRouting $routing): RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'min_plan' => ['required', Rule::in(['plus', 'pro'])],
            'output_token_limit' => ['required', 'integer', 'between:50,5000'],
            'lesson_context_bytes' => ['sometimes', 'required', 'integer', 'between:6000,18000'],
            'lesson_history_messages' => ['sometimes', 'required', 'integer', Rule::in([0, 2, 4, 6, 8, 10, 12])],
            'request_daily_limit' => ['prohibited'],
            'credit_tariff' => ['sometimes', 'required', 'integer', 'between:0,100000'],
        ]);
        if (array_key_exists('request_daily_limit', $data) || array_key_exists('credit_tariff', $data)) {
            $access->authorize($request->user(), 'ai.manage_quotas');
        }
        $routing->saveLessonSettings($data, $request->user()->id, $access);
        return back();
    }

    public function connection(Request $request, string $feature, AiAdminAccess $access, FeatureConnectionStatus $connection): JsonResponse
    {
        $access->authorize($request->user(), in_array($feature, ['daily-challenge', 'daily-challenge-review'], true) ? 'ai.manage_editorial' : 'ai.manage_features');
        if ($feature === 'resume_extract') {
            $settings = app(\App\Domain\AI\Services\ResumeExtractionSettings::class);
            $routing = app(AiFeatureRouting::class);
            $slot = AiFeatureRouting::slot($feature);
            $model = $settings->model();
            $account = $routing->primaryAccounting($feature, $slot);
            $credentials = app(\App\Domain\AI\Services\AiWorkspaceCredentials::class);
            $code = 'PROVIDER_NOT_CONFIGURED';
            if (! config('pm-ai.enabled')) {
                $code = 'FEATURE_DISABLED';
            } elseif ($account && is_string($model) && $routing->compatible($feature, 'openai', $model)) {
                if (preg_match('/^credential:([0-9]+)$/D', $account['ref'], $match)) {
                    $code = $credentials->test((int) $match[1], $request->user()->id, $access, [$feature, $model, null, true]);
                } elseif ($account['ref'] === 'credential:env:'.$slot) {
                    $code = $credentials->testEnvironment($slot, $request->user()->id, $access, [$feature, $model, null, true]);
                }
            }
            $access->audit($request->user()->id, 'feature.connection.test', 'ai_connection_test', $request->user()->id, null,
                ['feature' => $feature, 'code' => $code], 'Administrator tested saved resume extraction connection');
            $message = match ($code) {
                'OPERATION_VERIFIED' => 'Saved extraction connection and sample résumé verified. Member imports also require available credits and a running AI worker.',
                'PROVIDER_AUTH_FAILED' => 'The saved API key is invalid or no longer accepted. Replace or select a valid extraction key, then test again.',
                'PROVIDER_NOT_CONFIGURED' => 'Select and save a valid extraction model and API key first.',
                'FEATURE_DISABLED' => 'Enable the AI gateway before testing.',
                'TEST_PENDING' => 'A connection test is already running. Check again shortly.',
                default => \App\Domain\AI\Services\AiCredentialDiagnostic::message($code),
            };
            return response()->json(['connected' => $code === 'OPERATION_VERIFIED', 'pending' => false, 'code' => $code, 'message' => $message]);
        }
        $model = match ($feature) {
            'daily-challenge' => DB::table('ai_features')->where('code', 'scenario_generate')->value('model'),
            'daily-challenge-review' => DB::table('ai_features')->where('code', 'daily_challenge_review')->value('model'),
            'pmp' => DB::table('ai_features')->where('code', 'pmp_explain')->value('model'),
            'pmp-followup' => DB::table('ai_features')->where('code', 'pmp_followup')->value('model'),
            default => DB::table('ai_features')->where('code', $feature)->value('model'),
        };
        $result = $connection->test($feature, $model, $request->user()->id);
        $access->audit($request->user()->id, 'feature.connection.test', 'ai_connection_test', $request->user()->id, null,
            ['feature' => $feature, 'code' => $result['code']], 'Administrator tested feature AI connection');
        return response()->json($result);
    }

    public function connectionStatus(Request $request, string $feature, string $uuid, AiAdminAccess $access, FeatureConnectionStatus $connection): JsonResponse
    {
        $access->authorize($request->user(), in_array($feature, ['daily-challenge', 'daily-challenge-review'], true) ? 'ai.manage_editorial' : 'ai.manage_features');
        return response()->json($connection->testStatus($feature, $uuid, $request->user()->id));
    }
}
