<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\Learning\AiCourses\CourseAi;
use App\Domain\AI\Services\GenerationUsage;
use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\FeatureConnectionStatus;
use App\Domain\Learning\AiCourses\CourseAiSettings;
use App\Domain\Learning\AiCourses\CourseCoverSettings;
use App\Http\Controllers\Controller;
use App\Services\Exam\PmpExamSettings;
use App\Support\Admin\StaffAccess;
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
        $models = app(\App\Domain\AI\Services\AiRuntimeSettings::class)->allowedModels();
        return Inertia::render('admin/PmpAiSettings', [
            'features' => $features, 'exam' => $exam->get(), 'models' => $models,
            'connection' => $connection->status('pmp', $features->get('pmp_explain')?->model, (bool) $features->get('pmp_explain')?->enabled),
        ]);
    }

    public function updatePmp(Request $request, AiAdminAccess $access): RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $models = app(\App\Domain\AI\Services\AiRuntimeSettings::class)->allowedModels();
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
                if (AiFeatureRouting::providerForModel($before->model) !== AiFeatureRouting::providerForModel($values['model'])) {
                    throw ValidationException::withMessages(["features.$code.model" => 'Change provider and credential together using the connection dialog.']);
                }
                if ($values['enabled'] && (! app(AiFeatureRouting::class)->compatible($code, AiFeatureRouting::primaryProvider($code, $values['model']), $values['model'])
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

    public function courseAssistant(Request $request, AiAdminAccess $access, FeatureConnectionStatus $connection, CourseAiSettings $courseAi): Response
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $code = AiFeatureCatalog::LESSON_ASSISTANT;
        $feature = DB::table('ai_features')->where('code', $code)->first(['enabled', 'model', 'min_plan', 'max_output_tokens']);
        return Inertia::render('admin/CourseAssistantSettings', [
            'feature' => $feature, 'lessonEligibility' => $feature ? \App\Domain\AI\Services\AiAllowancePolicy::lessonEligibility($feature->min_plan) : null,
            'connection' => $connection->status($code, $feature?->model, (bool) $feature?->enabled),
            'gatewayEnabled' => (bool) config('pm-ai.enabled'),
            'canBudget' => $access->allows($request->user(), 'ai.manage_quotas'),
            // AI course generation (course_outline + course_lesson_draft), configured here rather than in AI Setup.
            'courseGeneration' => $this->canConfigureCourseGeneration($request, $access) ? $courseAi->props() : null,
            'testUsage' => ['image' => GenerationUsage::latest(CourseCoverSettings::TEST_SUBJECT), 'text' => GenerationUsage::latest(CourseAi::TEST_SUBJECT)],
        ]);
    }

    public function updateCourseGeneration(Request $request, AiAdminAccess $access, CourseAiSettings $courseAi): RedirectResponse
    {
        abort_unless($this->canConfigureCourseGeneration($request, $access), 403);
        if ($request->input('scope') === 'course_cover') {
            $data = $request->validate([
                'cover_enabled' => ['required', 'boolean'],
                'cover_model' => ['nullable', 'string', 'max:80'],
                'cover_size' => ['nullable', 'string', 'max:20'],
                'cover_credential_id' => ['nullable', 'integer', 'min:1'],
                'cover_guidance' => ['nullable', 'string', 'max:1000'],
            ]);
            app(CourseCoverSettings::class)->save($data, $request->user()->id, $access);
            return back()->with('status', 'Course cover settings saved.');
        }

        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'model' => ['nullable', 'string', 'max:120'],
            'expected_model' => ['sometimes', 'nullable', 'string', 'max:120'],
            'max_lessons' => ['required', 'integer', 'between:2,20'],
            'max_tokens' => ['required', 'integer', 'between:1000,60000'],
            'retries' => ['required', 'integer', 'between:0,2'],
        ]);
        $courseAi->save($data, $request->user()->id, $access);

        return back()->with('status', $data['enabled'] ? 'Course generation settings saved. Generation is on.' : 'Course generation settings saved. Generation is off.');
    }

    public function testCourseGeneration(Request $request, AiAdminAccess $access, CourseAiSettings $courseAi): RedirectResponse
    {
        abort_unless($this->canConfigureCourseGeneration($request, $access), 403);
        if ($request->input('scope') === 'course_cover') {
            $data = $request->validate([
                'cover_model' => ['required', 'string', 'max:80'],
                'cover_size' => ['required', 'string', 'max:20'],
                'cover_credential_id' => ['required', 'integer', 'min:1'],
            ]);
            app(CourseCoverSettings::class)->test($data, $request->user()->id, $access);
            return back()->with('status', 'Exact course-cover image connection verified.');
        }

        $selection = $request->validate(['stage' => ['sometimes', 'required', Rule::in(AiFeatureCatalog::COURSE_AUTHORING)]]);
        $stage = $selection['stage'] ?? AiFeatureCatalog::COURSE_OUTLINE;
        try {
            $tokens = $courseAi->test($stage);
        } finally {
            $access->audit($request->user()->id, 'course_generation.connection.test', 'ai_connection_test', $request->user()->id, null,
                ['feature' => $stage], 'Administrator tested the course generation connection');
        }

        return back()->with('status', "Connection test passed ({$tokens} tokens used).");
    }

    /** Changing course generation changes paid AI usage: it needs AI feature management and, for delegated staff, AI workspace management. */
    private function canConfigureCourseGeneration(Request $request, AiAdminAccess $access): bool
    {
        return $access->allows($request->user(), 'ai.manage_features') && StaffAccess::allows($request->user(), 'ai_workspace.manage');
    }

    public function updateCourseAssistant(Request $request, AiAdminAccess $access, AiFeatureRouting $routing): RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_features');
        if ($request->has('adopt_published_policy')) {
            abort_unless(StaffAccess::allows($request->user(), 'member_access.view')
                && StaffAccess::allows($request->user(), 'member_access.manage'), 403);
            $data = $request->validate(['adopt_published_policy' => ['required', 'string', 'max:12'], 'policy_revision' => ['required', 'integer', 'min:0'],
                'enabled' => ['missing'], 'min_plan' => ['missing']]);
            $routing->adoptPublishedLessonPolicy($data['adopt_published_policy'], (int) $data['policy_revision'], $request->user()->id, $access);
            return back();
        }
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'min_plan' => ['sometimes', 'required', Rule::in(\App\Domain\AI\Services\AiAllowancePolicy::codes(true))],
            'output_token_limit' => ['missing'],
            'lesson_context_bytes' => ['missing'],
            'lesson_history_messages' => ['missing'],
            'request_daily_limit' => ['missing'],
            'credit_tariff' => ['missing'],
        ]);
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
