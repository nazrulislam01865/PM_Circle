<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Providers\NanoCourseSafety;
use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiCredentialDiagnostic;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiGuidedConnection;
use App\Domain\AI\Services\AiProviderRegistry;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Services\AiWorkspaceCredentials;
use App\Domain\AI\Services\AiWorkspaceProviders;
use App\Domain\AI\Services\CourseStartingPoint;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\AI\Services\FeatureConnectionStatus;
use App\Domain\AI\Services\ResumeExtractionSettings;
use App\Domain\AI\Services\TrendAiConnection;
use App\Domain\AI\Support\AiHttp;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Domain\Learning\AiCourses\CourseAiSettings;
use App\Domain\Newsletter\Services\NewsletterReadiness;
use App\Http\Controllers\Controller;
use App\Support\Admin\HomepageMasterData;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class AiWorkspaceController extends Controller
{
    public const PAGES = ['overview', 'providers', 'keys', 'models', 'features', 'budget', 'usage', 'health', 'audit', 'course-assistant', 'resume-assistant', 'interview-assistant', 'connections', 'assistants', 'limits', 'advanced'];

    private const FEATURE_SETTINGS = [
        'course-assistant' => [AiFeatureCatalog::LESSON_ASSISTANT, AiFeatureCatalog::STARTING_POINT],
        'resume-assistant' => ['resume_analyze', 'resume_rewrite', 'resume_extract'],
        'interview-assistant' => ['interview_answer_review'],
    ];

    public function interviewSettings(Request $request, AiAdminAccess $access, AiWorkspaceCredentials $credentials, AiRuntimeSettings $runtime)
    {
        return $this->index($request, 'interview-assistant', $access, $credentials, $runtime, interviewContext: true);
    }

    public function index(Request $request, string $section, AiAdminAccess $access, AiWorkspaceCredentials $credentials, AiRuntimeSettings $runtime, bool $interviewContext = false)
    {
        $access->authorize($request->user(), 'ai.view_workspace');
        abort_unless(in_array($section, self::PAGES, true), 404);
        if ($section === 'course-assistant') {
            return redirect()->route('admin.ai.course-assistant-settings.index');
        }
        // Navigation hubs only need the section name; no AI registry or usage queries.
        if (in_array($section, ['connections', 'assistants', 'limits', 'advanced'], true)) {
            return Inertia::render('admin/AiManagementHub', ['section' => $section]);
        }
        $featureSettings = self::FEATURE_SETTINGS[$section] ?? null;
        $data = ['section' => $section, 'initialProvider' => 'all'];
        if ($section === 'features') $data['lessonPlanChoices'] = \App\Domain\AI\Services\AiAllowancePolicy::lessonPlanChoices();
        if ($section === 'health') {
            $view = $request->query('view');
            $data['healthView'] = in_array($view, ['events', 'failures', 'guidance'], true) ? $view : 'connections';
        }
        if ($interviewContext) {
            $data['interviewContext'] = true;
        }
        $target = $request->query('slot');
        if ($section === 'overview' || $featureSettings !== null) {
            $data['gatewayEnabled'] = (bool) config('pm-ai.enabled');
        }
        if ($section === 'keys' && is_string($target) && array_key_exists($target, AiRuntimeSettings::slots())) {
            $data['initialSlot'] = $target;
        }
        $imageKey = $request->query('image_key');
        if ($section === 'keys' && $target === EditorialImageConnection::SLOT && is_string($imageKey) && preg_match('/^[1-9][0-9]{0,18}$/D', $imageKey)) {
            $data['initialImageKey'] = $imageKey;
        }
        if ($featureSettings !== null || in_array($section, ['overview', 'providers', 'keys', 'models', 'features', 'budget', 'usage'], true)) {
            $data['providerProfiles'] = app(AiWorkspaceProviders::class)->rows();
            $data['providerAdapters'] = AiWorkspaceProviders::adapters();
            $filter = $request->query('provider');
            if (is_string($filter)) {
                $profile = collect($data['providerProfiles'])->first(fn ($p) => (string) $p['id'] === $filter || ($p['is_default'] && $p['adapter'] === $filter));
                if ($profile) {
                    $data['initialProvider'] = $section === 'models' ? $profile['adapter'] : (string) $profile['id'];
                }
            }
        }
        if ($featureSettings !== null || in_array($section, ['overview', 'providers', 'keys', 'features', 'budget', 'usage'], true) || ($section === 'health' && $data['healthView'] === 'connections')) {
            // Do not discard saved keys at the database boundary on assistant settings.
            // Show the administrator why a key is unavailable, rather than hiding it.
            $data['credentials'] = $credentials->rows($data['providerProfiles'] ?? null);
            if ($featureSettings !== null) {
                foreach ($data['credentials'] as &$credential) {
                    if ($credential['source'] !== 'registry') {
                        continue;
                    }
                    $credential['selection_issues'] = [];
                    foreach ($featureSettings as $code) {
                        $credential['selection_issues'][$code] = AiWorkspaceCredentials::selectionIssue($credential, $code);
                    }
                }
                unset($credential);
            }
            if (in_array($section, ['overview', 'keys', 'budget', 'usage'], true)) {
                $data['credentials'] = $this->credentialUsage($data['credentials']);
            }
        }
        if ($featureSettings !== null || in_array($section, ['overview', 'features', 'budget', 'keys'], true)) {
            // Show saved assistant models alongside their keys, without running diagnostics on page load.
            $data['features'] = $section === 'keys'
                ? $this->features(array_merge(...array_values(self::FEATURE_SETTINGS)))
                : $this->features($featureSettings);
            if ($featureSettings !== null) {
                // Reuse saved diagnostics; rendering settings never runs a paid test.
                $diagnostics = app(FeatureConnectionStatus::class);
                foreach ($data['features'] as &$feature) {
                    $feature['connection'] = $feature['code'] === 'resume_extract'
                        ? $this->extractionConnectionStatus($feature, $credentials)
                        : $diagnostics->status($feature['code'], $feature['model'], $feature['enabled']);
                }
                unset($feature);
            }
        }
        if (in_array($section, ['keys', 'overview'], true)) {
            $data['guidedConnection'] = app(AiGuidedConnection::class)->options();
        }
        if ($featureSettings !== null || in_array($section, ['providers', 'models', 'features', 'keys', 'overview'], true)) {
            $data['models'] = $this->models();
            if ($section === 'models') {
                $data['canPrices'] = $access->allows($request->user(), 'ai.manage_prices');
            }
        }
        if (in_array($section, ['overview', 'budget', 'usage'], true)) {
            $data['usage'] = $this->usage();
            if ($section !== 'usage') {
                $data['budgets'] = $this->budgets($runtime, $data['usage']);
            }
        }
        if ($featureSettings !== null || in_array($section, ['overview', 'keys', 'features', 'budget'], true)) {
            $data['canBudget'] = $access->allows($request->user(), 'ai.manage_quotas');
        }
        if ($section === 'audit') {
            $data['audit'] = DB::table('ai_audit_events as e')->leftJoin('users as u', 'u.id', '=', 'e.actor_id')
                ->orderByDesc('e.id')->select('e.id', 'e.action', 'e.subject_type', 'e.subject_id', 'e.reason', 'e.created_at', 'u.name as actor_name')
                ->paginate(15);
        }
        if ($section === 'features') {
            $data['featureView'] = $request->query('view') === 'prompts' ? 'prompts' : 'routing';
        }
        if ($section === 'health') {
            if ($data['healthView'] === 'events') {
                $data['healthEvents'] = DB::table('ai_audit_events as e')->leftJoin('ai_workspace_credentials as c', 'c.id', '=', 'e.subject_id')
                    ->where('e.subject_type', 'ai_workspace_credentials')->whereIn('e.action', ['credential.test', 'credential.rotate', 'credential.runtime.failure', 'credential.runtime.recovered'])
                    ->orderByDesc('e.id')->paginate(15, ['e.id', 'e.reason', 'e.created_at', 'c.name'], 'page')->appends(['view' => 'events'])
                    ->through(function ($event) {
                        if ($event->name === null && preg_match('/^Environment credential ([a-z_]+):/', $event->reason, $match)) {
                            $event->name = AiRuntimeSettings::slots()[$match[1]]['name'] ?? 'Environment credential';
                        }

                        return $event;
                    });
            }
            if ($data['healthView'] === 'failures') {
                $data['failures'] = DB::table('ai_requests')->whereIn('status', ['failed', 'provider_status_unknown'])->orderByDesc('id')
                    ->paginate(15, ['feature_code', 'provider', 'status', 'error_code', 'created_at'], 'page')->appends(['view' => 'failures']);
            }
        }

        return Inertia::render('admin/AiWorkspace', $data);
    }

    /** Extraction uses a separate direct credential diagnostic, not the queued text test. */
    private function extractionConnectionStatus(array $feature, AiWorkspaceCredentials $credentials): array
    {
        $routing = app(AiFeatureRouting::class);
        $slot = AiFeatureRouting::slot('resume_extract');
        $account = $routing->primaryAccounting('resume_extract', $slot);
        $health = $credentials->healthFor($account, $slot);
        $configured = $account !== null && filled($feature['model']);
        $code = ! $feature['enabled'] ? 'FEATURE_DISABLED' : (! $configured ? 'PROVIDER_NOT_CONFIGURED' : 'NOT_TESTED');

        $block = $configured && $feature['enabled'] ? AiHttp::status(AiHttp::endpoint('openai', $feature['model']), $routing->primarySecret('resume_extract', $slot), $feature['model']) : null;

        return [...$health, 'operation' => 'resume_extract', 'model' => $feature['model'],
            'credential_name' => $routing->primaryName('resume_extract', $slot), 'configured' => $configured,
            'connected' => false, 'checked_at' => null, 'code' => $code,
            'message' => 'Extraction credential health is shown here. Test the saved extraction operation to verify this model and credential together.',
            ...($block ? [...$block, 'message' => AiCredentialDiagnostic::message($block['code'])] : [])];
    }

    private function features(?array $only = null): array
    {
        $rows = DB::table('ai_features')->when($only !== null, fn ($query) => $query->whereIn('code', $only))->get(['code', 'enabled', 'model', 'daily_limit', 'max_output_tokens', 'credit_tariff', 'min_plan'])->keyBy('code');
        $trends = $only === null ? app(CareerTrendSettings::class)->get()['ai_provider'] : null;
        $dailySettings = $only === null ? app(DailyChallengeSettings::class)->get() : null;
        $result = [];
        foreach (AiFeatureCatalog::FEATURES as $code => $definition) {
            if ($only !== null && ! in_array($code, $only, true)) {
                continue;
            }
            if ($code === 'trend_draft' && ! config('insights.enabled')) {
                continue;
            }
            $row = $rows->get($code);
            $daily = in_array($code, ['scenario_generate', 'daily_challenge_review'], true);
            $provider = $code === 'trend_draft' ? ($trends ?? AiFeatureRouting::primaryProvider($code, $row?->model)) : AiFeatureRouting::primaryProvider($code, $row?->model);
            $slot = AiFeatureRouting::slot($code, $provider);
            $href = $daily ? '/admin/ai/daily-challenge/workspace?section=setup&tab=ai' : (str_starts_with($code, 'pmp_') ? '/admin/ai/pmp-settings' : ($code === 'trend_draft' ? '/admin/ai/insights' : (str_starts_with($code, 'newsletter_') ? '/admin/newsletter/ai-setup' : '/admin/ai/usage-management')));
            if ($code === AiFeatureCatalog::LESSON_ASSISTANT) {
                $href = '/admin/ai/course-assistant-settings';
            }
            if (in_array($code, AiFeatureCatalog::COURSE_AUTHORING, true)) {
                // Course generation is switched on and given its model on Courses → AI settings (same ai_features rows).
                $href = CourseAiSettings::SETUP_HREF;
            }
            if (in_array($code, self::FEATURE_SETTINGS['resume-assistant'], true)) {
                $href = '/admin/ai/workspace/resume-assistant';
            }
            if ($code === 'interview_answer_review') {
                $href = '/admin/ai/workspace/interview-assistant';
            }
            if ($code === AiFeatureCatalog::TRANSLATION) {
                $href = '/admin/ai/translation';
            }
            $result[] = ['code' => $code, 'name' => match ($code) {
                'scenario_generate' => 'Daily Challenge Generation', 'daily_challenge_review' => 'Daily Challenge Review',
                AiFeatureCatalog::LESSON_ASSISTANT => 'Course AI Assistant',
                CourseStartingPoint::FEATURE => 'Find Your Starting Point',
                'interview_answer_review' => 'Interview Preparation · Answer review',
                'resume_analyze' => 'AI Resume Assistant · Analysis', 'resume_rewrite' => 'AI Resume Assistant · Writing suggestions',
                'pmp_explain' => 'PMP Exam Explanation', 'pmp_followup' => 'PMP Exam Follow-up', 'trend_draft' => 'Career Trends',
                'newsletter_scan' => 'Newsletter · News scan', 'newsletter_write' => 'Newsletter · Editorial writing',
                AiFeatureCatalog::COURSE_OUTLINE => 'AI Course Authoring · Outline', AiFeatureCatalog::COURSE_LESSON => 'AI Course Authoring · Lesson drafts', AiFeatureCatalog::TRANSLATION => 'Website translation',
                default => ucwords(str_replace('_', ' ', $code)),
            }, 'category' => ($daily || $definition['min_plan'] === 'staff') ? 'Editorial' : 'Interactive', 'slot' => $slot,
                'model' => $code === 'trend_draft' ? app(TrendAiConnection::class)->model($provider, $row?->model) : $row?->model,
                'configured_enabled' => (bool) $row?->enabled, 'enabled' => (bool) config('pm-ai.enabled') && (bool) $row?->enabled && ($definition['min_plan'] !== 'staff' || (bool) config('pm-ai.editorial_enabled')) && (! $daily || $code === 'daily_challenge_review' || (bool) $dailySettings->enabled) && ($code !== 'daily_challenge_review' || (bool) $dailySettings->auto_review),
                'daily_limit' => $code === 'daily_challenge_review' ? $dailySettings->max_reviews_per_user_daily : (AiFeatureCatalog::usesSharedCredits($code) ? null : $row?->daily_limit), 'output_token_limit' => $row?->max_output_tokens, 'credit_tariff' => $row?->credit_tariff, 'min_plan' => $row?->min_plan, 'href' => $href];
        }
        if ($only === null || in_array('resume_extract', $only, true)) {
            $resumeSettings = app(ResumeExtractionSettings::class);
            $result[] = ['code' => 'resume_extract', 'name' => 'AI Resume Assistant · Extraction', 'category' => 'Interactive', 'slot' => 'resume_extract_api_key',
                'model' => $resumeSettings->model(), 'configured_enabled' => $resumeSettings->configuredEnabled(), 'enabled' => $resumeSettings->enabled(),
                'daily_limit' => $resumeSettings->dailyLimit(), 'output_token_limit' => $resumeSettings->outputLimit(), 'credit_tariff' => $resumeSettings->creditRate(), 'href' => '/admin/ai/workspace/resume-assistant'];
        }
        $routes = DB::table('ai_workspace_feature_routes')->when($only !== null, fn ($query) => $query->whereIn('feature_code', $only))->get()->keyBy('feature_code');

        return array_map(function ($feature) use ($routes) {
            $route = $routes->get($feature['code']);

            return [...$feature, 'compatible_slots' => AiFeatureRouting::compatibleSlots($feature['code']), 'primary_credential_id' => $route?->primary_credential_id, 'backup_credential_id' => $route?->backup_credential_id, 'backup_model' => $route?->backup_model, 'strategy' => $route?->strategy ?? 'primary_only', 'shared_credit_wallet' => $feature['code'] === 'resume_extract' || AiFeatureCatalog::usesSharedCredits($feature['code']), 'daily_usd' => AiFeatureCatalog::usesSharedCredits($feature['code']) || $route?->daily_usd === null ? null : (float) $route->daily_usd, 'supports_failover' => true];
        }, $result);
    }

    private function models(): array
    {
        $environment = array_values(array_unique(array_filter([...config('pm-ai.allowed_models', []), config('pm-ai.gemini_trend_model'), config('pm-ai.resume_extract_model')])));
        $cover = config('pm-ai.daily_cover_model');
        $registry = DB::table('ai_workspace_models')->orderBy('code')->orderBy('capability')->get(['id', 'code', 'name', 'enabled', 'availability', 'capability']);
        $entries = $registry->keyBy(fn ($row) => $row->code.'|'.$row->capability);
        foreach ($environment as $model) {
            $capability = EditorialImageConnection::directIdentifier($model) ? 'Image generation' : ($model === 'omni-moderation-latest' ? 'Moderation' : (str_contains($model, 'embedding') ? 'Embeddings' : 'Text generation'));
            $key = $model.'|'.$capability;
            if (! $entries->has($key)) {
                $entries->put($key, (object) ['id' => null, 'code' => $model, 'name' => $model, 'enabled' => true, 'availability' => 'Active', 'capability' => $capability]);
            }
        }
        if (is_string($cover) && EditorialImageConnection::directIdentifier($cover) && ! $entries->has($cover.'|Image generation')) {
            $entries->put($cover.'|Image generation', (object) ['id' => null, 'code' => $cover, 'name' => $cover, 'enabled' => true, 'availability' => 'Active', 'capability' => 'Image generation']);
        }
        $models = $entries->pluck('code')->unique()->values()->all();
        $prices = DB::table('ai_model_prices')->whereIn('model', $models)->where('effective_from', '<=', now())
            ->selectRaw('model, MAX(effective_from) as effective_from')->groupBy('model');
        $priced = DB::table('ai_model_prices as p')->joinSub($prices, 'latest', fn ($join) => $join->on('p.model', '=', 'latest.model')->on('p.effective_from', '=', 'latest.effective_from'))
            ->get(['p.model', 'p.input_usd_per_m', 'p.cached_input_usd_per_m', 'p.output_usd_per_m'])->keyBy('model');

        return $entries->values()->map(function ($row) use ($environment, $priced) {
            $model = $row->code;
            $text = in_array($row->capability, ['Text generation', 'Vision'], true);
            $fixed = $row->id === null || ($row->capability === 'Text generation' && in_array($model, $environment, true));
            $enabled = $fixed || (bool) $row->enabled;
            $provider = AiFeatureRouting::providerForModel($model) ?? 'openai';
            $course = $provider !== 'openai' || NanoCourseSafety::supportsModel($model);
            $daily = $provider !== 'openai' || (($fixed && AiFeatureRouting::dailyModelIdentifier($model)) || ((bool) $row->enabled && AiFeatureRouting::registeredDailyModelIdentifier($model)));
            $compatible = $text && $enabled ? array_values(array_filter(AiFeatureRouting::codes(), fn ($feature) => AiFeatureRouting::supportsAdapter($feature, $provider)
                && (! in_array($feature, [AiFeatureCatalog::LESSON_ASSISTANT, CourseStartingPoint::FEATURE], true) || $course)
                && (! in_array($feature, ['scenario_generate', 'daily_challenge_review'], true) || $daily))) : [];

            return ['id' => $row->id, 'code' => $model, 'name' => $row->name,
                'provider' => $provider, 'compatible_features' => $compatible,
                'capability' => $row->capability,
                'enabled' => $enabled, 'fixed' => $fixed, 'price' => $priced->get($model),
                'course_compatible' => $text && $enabled && $course,
                'daily_challenge_compatible' => $text && $enabled && $daily,
                'status' => $fixed ? 'Active' : $row->availability];
        })->all();
    }

    public function saveModel(Request $request, AiAdminAccess $access, ?int $id = null)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $data = $request->validate(['name' => ['required', 'string', 'max:100'], 'code' => ['required', 'string', 'max:80', 'regex:~^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,79}$~D'], 'enabled' => ['required', 'boolean'], 'availability' => ['sometimes', Rule::in(['Active', 'Standby', 'Disabled'])], 'provider' => ['sometimes', Rule::in(AiWorkspaceProviders::supported())], 'capability' => ['sometimes', Rule::in(['Text generation', 'Moderation', 'Embeddings', 'Vision', 'Image generation'])]]);
        $legacy = AiProviderRegistry::legacyModelProvider($data['code']);
        $adapter = $data['provider'] ?? AiFeatureRouting::providerForModel($data['code']);
        abort_unless(is_string($adapter) && AiProviderRegistry::validModel($adapter, $data['code']), 422, 'Choose a configured provider and a valid model identifier.');
        // Existing pricing and routing use globally unique model identifiers. Native identifiers cannot be reassigned.
        abort_if($legacy !== null && $legacy !== $adapter, 422, 'This identifier is reserved for the native provider. Use a distinct provider model identifier.');
        $existingProvider = AiFeatureRouting::providerForModel($data['code']);
        abort_if($existingProvider !== null && $existingProvider !== $adapter, 422, 'This model identifier already belongs to another provider.');
        $cap = $data['capability'] ?? ($data['code'] === 'omni-moderation-latest' ? 'Moderation' : 'Text generation');
        $embedding = str_contains($data['code'], 'embedding');
        abort_if(($cap === 'Image generation' && ! EditorialImageConnection::supportsIdentifier($data['code'])) || ($cap !== 'Image generation' && EditorialImageConnection::directIdentifier($data['code'])), 422, 'Model identifier must match the selected capability and supported provider API.');
        $request->validate(['code' => [Rule::unique('ai_workspace_models', 'code')->where('capability', $cap)->ignore($id)]], ['code.unique' => 'This model is already registered for the selected capability.']);
        abort_if(($cap === 'Moderation') !== ($data['code'] === 'omni-moderation-latest') || ($cap === 'Embeddings') !== $embedding, 422, 'Model identifier must match the selected capability.');
        abort_unless(in_array($cap, AiProviderRegistry::capabilities($adapter), true), 422, 'The selected provider transport does not support this model capability.');
        $data['capability'] = $cap;
        $data['availability'] ??= $data['enabled'] ? 'Active' : 'Disabled';
        $data['enabled'] = $data['availability'] === 'Active';
        unset($data['provider']);
        $data['provider_adapter'] = $adapter;
        try {
            DB::transaction(function () use ($data, $id, $request, $access) {
                $before = $id ? DB::table('ai_workspace_models')->where('id', $id)->lockForUpdate()->first() : null;
                abort_if(DB::table('ai_workspace_models')->where('code', $data['code'])->whereNotNull('provider_adapter')->where('provider_adapter', '!=', $data['provider_adapter'])->exists(), 422, 'This model identifier already belongs to another provider.');
                if ($id) {
                    abort_unless($before && $before->code === $data['code'] && $before->capability === $data['capability'], 422, 'Model identifiers and capabilities are immutable. Register a new capability entry instead.');
                }
                abort_if(! $data['enabled'] && $data['capability'] === 'Text generation' && in_array($data['code'], [...config('pm-ai.allowed_models', []), config('pm-ai.gemini_trend_model'), config('pm-ai.resume_extract_model')], true), 422, 'This model is managed by the server allowlist and must remain active.');
                if (! $data['enabled']) {
                    abort_if($data['capability'] === 'Image generation' && DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->where('model', $data['code'])->exists(), 422, 'Reassign the image connection before disabling this model.');
                    abort_if(in_array($data['capability'], ['Text generation', 'Vision'], true) && (DB::table('ai_features')->where('model', $data['code'])->where('enabled', true)->exists()
                        || DB::table('ai_workspace_feature_routes')->where(fn ($q) => $q->where('backup_model', $data['code'])->orWhere('primary_model', $data['code']))->exists()
                        || in_array($data['code'], [config('pm-ai.gemini_trend_model'), config('pm-ai.resume_extract_model')], true)), 422, 'Reassign the configured feature before disabling this model.');
                }
                if ($id) {
                    DB::table('ai_workspace_models')->where('id', $id)->update(['name' => $data['name'], 'enabled' => $data['enabled'], 'availability' => $data['availability'], 'capability' => $data['capability'], 'provider_adapter' => $data['provider_adapter'], 'updated_at' => now()]);
                } else {
                    $id = DB::table('ai_workspace_models')->insertGetId([...$data, 'created_at' => now(), 'updated_at' => now()]);
                }
                $access->audit($request->user()->id, 'model.registry.save', 'ai_workspace_models', $id, null, $data, 'Approved model registry metadata saved');
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['code' => 'This model is already registered for the selected capability.']);
        }
        app(AiRuntimeSettings::class)->forget();

        return response()->json(['message' => 'Model saved. Paid gateway use requires an approved model price.']);
    }

    /** Aggregate only the seven-day window; no private prompts or unbounded request rows. */
    private function usage(): array
    {
        $start = now('UTC')->startOfDay()->subDays(6);
        $end = now('UTC')->startOfDay()->addDay();
        $gateway = DB::table('ai_requests')->where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->selectRaw('DATE(created_at) as day, feature_code, provider, COUNT(*) as requests, COALESCE(SUM(input_tokens),0) as input_tokens, COALESCE(SUM(output_tokens),0) as output_tokens, COALESCE(SUM(cost_usd),0) as cost')
            ->groupByRaw('DATE(created_at), feature_code, provider')->get();
        $moderation = collect();
        foreach (['post_check_runs', 'comment_check_runs'] as $table) {
            $moderation = $moderation->concat(DB::table($table)->where('workspace_accounted', false)->where('created_at', '>=', $start)->where('created_at', '<', $end)
                ->selectRaw('DATE(created_at) as day, COUNT(*) as requests, COALESCE(SUM(input_tokens),0) as input_tokens, COALESCE(SUM(output_tokens),0) as output_tokens, COALESCE(SUM(cost_usd),0) as cost')
                ->selectRaw("SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) as running")->groupByRaw('DATE(created_at)')->get()->map(fn ($row) => (object) [...(array) $row, 'feature_code' => 'feed_moderation', 'provider' => 'openai']));
        }
        $rows = $gateway->concat($moderation);
        $today = $rows->where('day', now('UTC')->toDateString());
        $days = collect(range(0, 6))->map(function ($offset) use ($start, $rows) {
            $date = $start->copy()->addDays($offset);
            $group = $rows->where('day', $date->toDateString());
            $editorial = $group->whereIn('feature_code', ['scenario_generate', 'daily_challenge_review', 'trend_draft', 'feed_moderation'])->sum('requests');

            return ['day' => $date->format('D'), 'interactive' => $group->sum('requests') - $editorial, 'editorial' => $editorial];
        });

        return ['today' => ['requests' => $today->sum('requests'), 'input_tokens' => $today->sum('input_tokens'), 'output_tokens' => $today->sum('output_tokens'), 'cost' => $today->sum('cost')],
            'moderation_spent' => $today->where('feature_code', 'feed_moderation')->sum('cost'),
            'moderation_reserved' => (float) (DB::table('ai_budget_usage')->where('scope', 'moderation')->where('utc_day', now('UTC')->toDateString())->value('reserved_usd') ?? 0),
            'days' => $days, 'breakdown' => $today->groupBy(fn ($row) => $row->provider.'|'.$row->feature_code)->map(fn ($group) => [
                'provider' => $group->first()->provider, 'feature' => $group->first()->feature_code, 'requests' => $group->sum('requests'), 'cost' => $group->sum('cost'),
            ])->values()];
    }

    /** Daily recorded spend by actual credential; older unassigned ledger rows are never guessed. */
    private function credentialUsage(array $credentials): array
    {
        $day = now('UTC')->toDateString();
        $buckets = DB::table('ai_budget_usage')->where('utc_day', $day)->where('scope', 'like', 'credential:%')
            ->get(['scope', 'spent_usd', 'reserved_usd'])->keyBy('scope');

        return array_map(function ($row) use ($buckets) {
            $bucket = $buckets->get('credential:'.$row['id']);

            return [...$row, 'spent' => (float) ($bucket?->spent_usd ?? 0), 'reserved' => (float) ($bucket?->reserved_usd ?? 0)];
        }, $credentials);
    }

    private function budgets(AiRuntimeSettings $runtime, array $usage): array
    {
        $day = now('UTC')->toDateString();
        $month = now('UTC')->startOfMonth()->toDateString();
        $buckets = DB::table('ai_budget_usage')->where(function ($query) use ($day, $month) {
            $query->where('utc_day', $day)->orWhere(fn ($q) => $q->where('utc_day', $month)->where('scope', 'global-month'));
        })->whereIn('scope', ['global', 'global-month', 'editorial', 'moderation', ...array_map(fn ($code) => 'feature:'.$code, AiFeatureRouting::codes())])->get()->keyBy('scope');
        $result = collect(AiRuntimeSettings::LIMITS)->map(function ($label, $scope) use ($runtime, $buckets) {
            $row = $buckets->get(match ($scope) {
                'global_daily_budget_usd' => 'global', 'global_monthly_budget_usd' => 'global-month', default => 'editorial'
            });

            return ['label' => $label, 'limit' => $scope === 'global_monthly_budget_usd' ? $runtime->monthlyBudget() : $runtime->budget($scope), 'spent' => (float) ($row?->spent_usd ?? 0), 'reserved' => (float) ($row?->reserved_usd ?? 0)];
        })->all();
        foreach (DB::table('ai_workspace_feature_routes')->whereIn('feature_code', AiFeatureRouting::codes())->get(['feature_code', 'daily_usd']) as $route) {
            $row = $buckets->get('feature:'.$route->feature_code);
            $result['feature:'.$route->feature_code] = ['label' => $route->feature_code, 'limit' => AiFeatureCatalog::usesSharedCredits($route->feature_code) || $route->daily_usd === null ? null : (float) $route->daily_usd, 'spent' => (float) ($row?->spent_usd ?? 0), 'reserved' => (float) ($row?->reserved_usd ?? 0)];
        }

        return $result;
    }

    /** Connection dialogs edit the same workspace route, not a second settings record. */
    public function connectionOptions(Request $request, string $feature, AiAdminAccess $access, AiWorkspaceCredentials $credentials, AiFeatureRouting $routing)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $coursePair = $feature === AiFeatureCatalog::COURSE_OUTLINE;
        if ($coursePair) abort_unless(\App\Support\Admin\StaffAccess::allows($request->user(), 'ai_workspace.manage'), 403);
        $operation = $this->connectionOperation($feature);
        $paired = $coursePair ? $this->pairedCourseState($operation) : null;
        $slot = $operation['slot'];
        $selected = $operation['primary_credential_id'];
        $profiles = app(AiWorkspaceProviders::class)->rows();
        $courseRecovery = $feature === AiFeatureCatalog::LESSON_ASSISTANT || $coursePair;
        $rows = collect($credentials->rows($profiles, $courseRecovery ? null : AiFeatureRouting::compatibleSlots($feature)));
        $default = $rows->first(fn ($row) => $row['slot'] === $slot && $row['slot_active'] && $row['enabled'] && $row['provider_status'] === 'Active' && empty($row['legacy_image_only']));
        $cacheKeys = collect();
        $verifiedModels = [];
        if ($coursePair) {
            $revisions = DB::table('ai_workspace_credentials')->whereIn('id', $rows->where('source', 'registry')->pluck('id'))->pluck('revision', 'id');
            $cacheKeys = $revisions->map(fn ($revision, $id) => $this->courseProbeKey((int) $id, (int) $revision));
            foreach ($cacheKeys->isEmpty() ? [] : Cache::many($cacheKeys->values()->all()) as $receiptKey => $verifiedModel) {
                if (is_string($verifiedModel)) $verifiedModels[$receiptKey] = [$verifiedModel];
            }
        }
        $options = $rows->where('source', 'registry')->map(function ($row) use ($feature, $coursePair, $verifiedModels, $cacheKeys) {
            $issue = AiWorkspaceCredentials::selectionIssue($row, $feature);

            return [
                'id' => (string) $row['id'], 'name' => $row['name'], 'provider' => $row['provider_name'] ?? $row['provider'], 'provider_id' => (string) $row['provider_id'],
                'suffix' => $row['suffix'], 'health_code' => $row['health_code'], 'checked_at' => $row['checked_at'],
                'routing_target' => $row['routing_target'], 'shared' => $issue === null && $row['slot'] !== AiFeatureRouting::slot($feature, $row['provider']),
                'selection_issue' => $issue,
                ...($coursePair ? ['verified_models' => $verifiedModels[$cacheKeys->get((int) $row['id'])] ?? []] : []),
                'eligible' => $issue === null && $row['health_code'] === 'OPERATION_VERIFIED' && $row['checked_at'] && Carbon::parse($row['checked_at'])->gt(now()->subMinutes(15)),
            ];
        })->filter(fn ($row) => $courseRecovery || $row['selection_issue'] === null)->values()->all();
        $providerModels = [];
        foreach (AiWorkspaceProviders::supported() as $adapter) {
            if (AiFeatureRouting::supportsAdapter($feature, $adapter)) {
                $providerModels[$adapter] = $this->connectionModelOptions($feature, AiFeatureRouting::slot($feature, $adapter), $routing);
            }
        }
        $providers = array_map(function ($profile) use ($feature, $rows, $providerModels) {
            $adapter = $profile['adapter'];
            $supported = $profile['supported'] && AiFeatureRouting::supportsAdapter($feature, $adapter);
            $default = $supported ? $rows->first(fn ($row) => (string) $row['provider_id'] === (string) $profile['id'] && $row['slot'] === AiFeatureRouting::slot($feature, $adapter) && $row['slot_active'] && $row['enabled'] && $row['provider_status'] === 'Active' && empty($row['legacy_image_only'])) : null;
            $disabled = ! $supported || $profile['status'] !== 'Active';

            return ['value' => (string) $profile['id'], 'label' => $profile['name'].(! $supported ? ' · Not supported for this operation' : ($profile['status'] !== 'Active' ? ' · '.$profile['status'] : '')),
                'adapter' => $adapter, 'disabled' => $disabled, 'models' => $providerModels[$adapter]['priced'] ?? [], 'unpriced_models' => $providerModels[$adapter]['unpriced'] ?? [], 'default_name' => $default['name'] ?? null];
        }, $profiles);
        $modelOptions = $providerModels[AiRuntimeSettings::slots()[$slot]['provider']] ?? ['priced' => [], 'unpriced' => []];

        return response()->json([
            'feature' => $feature, 'model' => $operation['model'], 'slot' => $slot,
            'models' => $modelOptions['priced'],
            'unpriced_models' => $modelOptions['unpriced'],
            'selected' => $selected === null ? 'default' : (string) $selected,
            'default_provider_id' => isset($default['provider_id']) ? (string) $default['provider_id'] : null, 'default_name' => $default['name'] ?? null, 'credential_name' => $routing->primaryName($feature, $slot),
            ...($coursePair ? ['paired' => $paired] : []),
            'connection' => $feature === AiFeatureCatalog::TRANSLATION ? app(\App\Domain\Translation\TranslationAi::class)->status() : ($coursePair ? $this->courseConnectionStatus($operation, $paired, $routing) : (in_array($feature, AiFeatureRouting::NEWSLETTER, true) ? app(NewsletterReadiness::class)->connectionStatus() : ($feature === 'trend_draft' ? [...app(TrendAiConnection::class)->status(AiRuntimeSettings::slots()[$slot]['provider'], $operation['model'], $operation['enabled']), 'configured' => $routing->primaryConfigured($feature, $slot) && filled($operation['model'])] : app(FeatureConnectionStatus::class)->status(match ($feature) {
                'scenario_generate' => 'daily-challenge', 'daily_challenge_review' => 'daily-challenge-review', 'pmp_explain' => 'pmp', 'pmp_followup' => 'pmp-followup', AiFeatureCatalog::LESSON_ASSISTANT => AiFeatureCatalog::LESSON_ASSISTANT,
            }, $operation['model'], $operation['enabled'])))),
            'credentials' => $options,
            'providers' => array_values($providers), 'current_adapter' => AiRuntimeSettings::slots()[$slot]['provider'],
        ])->header('Cache-Control', 'no-store');
    }

    public function saveConnectionPrimary(Request $request, string $feature, AiAdminAccess $access, AiFeatureRouting $routing)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $coursePair = $feature === AiFeatureCatalog::COURSE_OUTLINE;
        if ($coursePair) abort_unless(\App\Support\Admin\StaffAccess::allows($request->user(), 'ai_workspace.manage'), 403);
        $data = $request->validate(['credential_id' => ['present', 'nullable', 'integer', 'min:1'], 'expected' => ['required', 'string', 'max:30'], 'primary_model' => ['required', 'string', 'max:80'], 'expected_model' => ['present', 'nullable', 'string', 'max:80'],
            ...($coursePair ? [
                'expected_pair' => ['required', 'array:selected,model'],
                'expected_pair.selected' => ['required', 'string', 'max:30'],
                'expected_pair.model' => ['present', 'nullable', 'string', 'max:80'],
            ] : []),
        ]);
        if ($coursePair) {
            $this->saveCoursePair($data, $request, $access, $routing);
            return response()->json(['message' => 'Course outline and lesson drafting connections saved. Test the saved course generation connection.']);
        }
        DB::transaction(function () use ($feature, $data, $request, $access, $routing): void {
            // Serialize with the existing workspace writer for catalog operations.
            $catalog = DB::table('ai_features')->where('code', $feature)->lockForUpdate()->first();
            abort_unless($catalog, 422, 'Initialize the existing feature catalog first.');
            $route = DB::table('ai_workspace_feature_routes')->where('feature_code', $feature)->lockForUpdate()->first();
            $operation = $this->connectionOperation($feature);
            $current = $route?->primary_credential_id === null ? 'default' : (string) $route->primary_credential_id;
            abort_unless($current === $data['expected'] && $operation['model'] === $data['expected_model'], 409, 'The workspace assignment changed. Reopen the connection dialog.');
            $adapter = AiFeatureRouting::providerForModel($data['primary_model']);
            abort_unless($adapter && $routing->compatible($feature, $adapter, $data['primary_model']) && AiFeatureRouting::price($data['primary_model']), 422, 'Choose a compatible approved model with current pricing.');
            $id = $data['credential_id'];
            if ($id !== null && (string) $id !== $current) {
                $key = DB::table('ai_workspace_credentials')->where('id', $id)->lockForUpdate()->first();
                abort_unless($key && $key->health_code === 'OPERATION_VERIFIED' && $key->checked_at && Carbon::parse($key->checked_at)->gt(now()->subMinutes(15)), 422, 'Test this credential successfully in AI Workspace within 15 minutes before selecting it.');
            }
            $routing->save($feature, [
                'primary_model' => $data['primary_model'], 'primary_credential_id' => $id,
                'backup_credential_id' => $route?->backup_credential_id, 'backup_model' => $route?->backup_model,
                'strategy' => $route?->strategy ?? 'primary_only',
            ], $request->user()->id, $access);
        }, 3);

        return response()->json(['message' => 'Workspace connection saved. Test the saved feature connection.']);
    }

    /** A credential may be rotated in place; an old revision must never verify the new secret. */
    private function courseProbeKey(int $id, int $revision): string
    {
        return 'pm:ai-course-outline:credential-probe:'.$id.':'.$revision;
    }

    private function pairedCourseState(array $outline): array
    {
        $lesson = DB::table('ai_features')->where('code', AiFeatureCatalog::COURSE_LESSON)->first(['model']);
        $id = DB::table('ai_workspace_feature_routes')->where('feature_code', AiFeatureCatalog::COURSE_LESSON)->value('primary_credential_id');
        return ['selected' => $id === null ? 'default' : (string) $id, 'model' => $lesson?->model ?: null,
            'divergent' => ! $lesson || $outline['model'] !== ($lesson->model ?: null) || (string) $id !== (string) $outline['primary_credential_id']];
    }

    private function courseConnectionStatus(array $operation, array $pair, AiFeatureRouting $routing): array
    {
        $model = $operation['model'];
        $configured = ! $pair['divergent'] && filled($model) && $routing->primaryConfigured(AiFeatureCatalog::COURSE_OUTLINE, $operation['slot']);
        $state = $pair['divergent'] ? ['status' => 'Different routes', 'message' => 'Outline and lesson drafting have different primary assignments. Review both and save one course generation connection.', 'testedAt' => null]
            : app(CourseAiSettings::class)->connection();
        return ['configured' => $configured, 'connected' => $configured && $state['status'] === 'Ready', 'pending' => false,
            'code' => $pair['divergent'] ? 'COURSE_ROUTES_DIFFER' : ($state['status'] === 'Ready' ? 'OPERATION_VERIFIED' : 'COURSE_CONNECTION_NOT_VERIFIED'),
            'model' => $model, 'message' => $state['message'], 'checked_at' => $state['testedAt']];
    }

    private function saveCoursePair(array $data, Request $request, AiAdminAccess $access, AiFeatureRouting $routing): void
    {
        DB::transaction(function () use ($data, $request, $access, $routing): void {
            $stages = AiFeatureCatalog::COURSE_AUTHORING;
            // Fixed lock order shared with the generation-settings writer. Lock both
            // catalog rows even when the per-operation routing rows don't yet exist.
            $features = DB::table('ai_features')->whereIn('code', $stages)->orderBy('code')->lockForUpdate()->get()->keyBy('code');
            abort_unless($features->count() === count($stages), 422, 'Run the AI course generation migrations first.');
            $routes = DB::table('ai_workspace_feature_routes')->whereIn('feature_code', $stages)->orderBy('feature_code')->lockForUpdate()->get()->keyBy('feature_code');
            $model = $data['primary_model'];
            $id = $data['credential_id'];
            $adapter = AiFeatureRouting::providerForModel($model);
            foreach ($stages as $stage) {
                $row = $features->get($stage);
                $currentId = $routes->get($stage)?->primary_credential_id;
                $expected = $stage === AiFeatureCatalog::COURSE_OUTLINE ? ['selected' => $data['expected'], 'model' => $data['expected_model']] : $data['expected_pair'];
                abort_unless(($currentId === null ? 'default' : (string) $currentId) === $expected['selected'] && ($row->model ?: null) === $expected['model'], 409, 'A course generation assignment changed. Refresh before saving.');
                abort_unless($adapter && $routing->compatible($stage, $adapter, $model) && AiFeatureRouting::price($model), 422, 'Choose a priced model supported by both course generation stages.');
            }
            if ($id !== null) {
                $key = DB::table('ai_workspace_credentials')->where('id', $id)->lockForUpdate()->first();
                abort_unless($key && $key->health_code === 'OPERATION_VERIFIED' && $key->checked_at && Carbon::parse($key->checked_at)->gt(now()->subMinutes(15))
                    && Cache::get($this->courseProbeKey((int) $id, (int) $key->revision)) === $model,
                    422, 'Verify this exact API key and model for course generation within 15 minutes, then save.');
            } else {
                $slot = AiFeatureRouting::slot(AiFeatureCatalog::COURSE_OUTLINE, $adapter);
                $runtime = app(AiRuntimeSettings::class);
                $runtime->clearCredentialSelection($slot);
                abort_unless(filled($runtime->credential($slot)), 422, 'The selected provider has no active default credential. Choose a saved key.');
            }
            foreach ($stages as $stage) {
                $route = $routes->get($stage);
                $routing->save($stage, ['primary_model' => $model, 'primary_credential_id' => $id, 'backup_credential_id' => $route?->backup_credential_id,
                    'backup_model' => $route?->backup_model, 'strategy' => $route?->strategy ?? 'primary_only'], $request->user()->id, $access);
            }
        }, 3);
    }

    private function connectionModels(string $feature, string $slot, ?string $current, AiFeatureRouting $routing): array
    {
        return $this->connectionModelOptions($feature, $slot, $routing)['priced'];
    }

    private function connectionModelOptions(string $feature, string $slot, AiFeatureRouting $routing): array
    {
        $adapter = AiRuntimeSettings::slots()[$slot]['provider'];
        $models = array_values(array_filter(app(AiRuntimeSettings::class)->allowedModels(), fn ($model) => $routing->compatible($feature, $adapter, $model)));
        $priced = DB::table('ai_model_prices')->whereIn('model', $models)->where('effective_from', '<=', now())->distinct()->pluck('model')->all();

        return ['priced' => array_values(array_intersect($models, $priced)), 'unpriced' => array_values(array_diff($models, $priced))];
    }

    private function connectionOperation(string $feature): array
    {
        abort_unless(in_array($feature, ['scenario_generate', 'daily_challenge_review', 'pmp_explain', 'pmp_followup', 'trend_draft', 'newsletter_scan', 'newsletter_write', AiFeatureCatalog::TRANSLATION, AiFeatureCatalog::LESSON_ASSISTANT, AiFeatureCatalog::COURSE_OUTLINE], true), 404);
        $catalog = DB::table('ai_features')->where('code', $feature)->first(['model', 'enabled']);
        $provider = AiFeatureRouting::primaryProvider($feature, $catalog?->model);
        $model = match ($feature) {
            'trend_draft' => app(TrendAiConnection::class)->model($provider, $catalog?->model),
            AiFeatureCatalog::COURSE_OUTLINE => $catalog?->model ?: null,
            default => $catalog?->model,
        };

        return ['slot' => AiFeatureRouting::slot($feature, $provider), 'model' => $model, 'enabled' => (bool) $catalog?->enabled,
            'primary_credential_id' => DB::table('ai_workspace_feature_routes')->where('feature_code', $feature)->value('primary_credential_id')];
    }

    /** Save a module's basic settings together; advanced routing and quotas stay untouched. */
    public function saveAssistantSettings(Request $request, string $section, AiAdminAccess $access, AiFeatureRouting $routing)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $codes = self::FEATURE_SETTINGS[$section] ?? [];
        abort_unless($codes, 404);
        $data = $request->validate([
            'changes' => ['required', 'array', 'list', 'min:1', 'max:'.count($codes)],
            'changes.*' => ['required', 'array:code,expected_model,expected_credential_id,expected_enabled,primary_model,primary_credential_id,enabled,expected_output_token_limit,output_token_limit'],
            'changes.*.code' => ['required', 'distinct', Rule::in($codes)],
            'changes.*.expected_model' => ['present', 'nullable', 'string', 'max:80'],
            'changes.*.expected_credential_id' => ['present', 'nullable', 'integer', 'min:1'],
            'changes.*.expected_enabled' => ['required', 'boolean'],
            'changes.*.primary_model' => ['sometimes', 'required', 'string', 'max:80'],
            'changes.*.primary_credential_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'changes.*.enabled' => ['sometimes', 'boolean'],
            'changes.*.expected_output_token_limit' => ['sometimes', 'required', 'integer', 'between:2000,10000'],
            'changes.*.output_token_limit' => ['sometimes', 'required', 'integer', 'between:2000,10000'],
        ]);
        foreach ($data['changes'] as $change) {
            if (array_key_exists('output_token_limit', $change) && ($change['code'] !== 'resume_extract' || ! isset($change['expected_output_token_limit']))) {
                throw ValidationException::withMessages(['changes' => 'Invalid extraction token settings.']);
            }
        }
        $routing->saveAssistantBasics($data['changes'], $request->user()->id, $access);

        return response()->json(['message' => 'Assistant settings saved.']);
    }

    public function saveFeatureRoute(Request $request, string $feature, AiAdminAccess $access, AiFeatureRouting $routing)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        abort_unless(in_array($feature, AiFeatureRouting::codes(), true), 404);
        $data = $request->validate(['primary_model' => ['required', 'string', 'max:80'], 'primary_credential_id' => ['nullable', 'integer', 'min:1'], 'backup_credential_id' => ['nullable', 'integer', 'min:1'], 'backup_model' => ['nullable', 'string', 'max:80'], 'strategy' => ['required', Rule::in(['primary_only', 'priority_failover'])], 'daily_usd' => AiFeatureCatalog::usesSharedCredits($feature) ? ['prohibited'] : ['sometimes', 'nullable', 'numeric', 'min:0', 'max:100000']]);
        if (array_key_exists('daily_usd', $data)) {
            $access->authorize($request->user(), 'ai.manage_quotas');
        }
        if (isset(AiFeatureCatalog::FEATURES[$feature])) {
            $data += $request->validate(['enabled' => ['sometimes', 'boolean']]);
        }
        if ($feature === 'resume_extract' || (isset(AiFeatureCatalog::FEATURES[$feature]) && ! in_array($feature, ['scenario_generate', 'daily_challenge_review', 'trend_draft'], true))) {
            $extract = $feature === 'resume_extract';
            $data += $request->validate([
                'enabled' => ['sometimes', 'boolean'],
                'request_daily_limit' => $extract ? ['sometimes', 'required', 'integer', 'between:1,20'] : ['prohibited'],
                'output_token_limit' => ['sometimes', 'required', 'integer', $extract ? 'between:2000,10000' : 'between:50,5000'],
                'credit_tariff' => $extract ? ['prohibited'] : ['sometimes', 'required', 'integer', 'between:0,100000'],
            ]);
            if (array_key_exists('request_daily_limit', $data) || array_key_exists('credit_tariff', $data)) {
                $access->authorize($request->user(), 'ai.manage_quotas');
            }
        }
        if ($feature === AiFeatureCatalog::LESSON_ASSISTANT) {
            $data += $request->validate(['min_plan' => ['sometimes', Rule::in(\App\Domain\AI\Services\AiAllowancePolicy::codes(true))]]);
        }
        DB::transaction(function () use ($feature, $data, $request, $access, $routing): void {
            $enabling = in_array($feature, AiFeatureRouting::NEWSLETTER, true) && ($data['enabled'] ?? false)
                && DB::table('ai_features')->whereIn('code', AiFeatureRouting::NEWSLETTER)->where('enabled', false)->exists();
            $routing->save($feature, $data, $request->user()->id, $access);
            // The same rule as in Newsletter AI Setup: only a connection that answered correctly can be switched on.
            if ($enabling && ! app(NewsletterReadiness::class)->connectionStatus()['connected']) {
                $routing->forget();
                throw ValidationException::withMessages(['enabled' => 'Save this route as Disabled, run Test connection in Newsletter AI Setup, then enable it.']);
            }
        });

        return response()->json(['message' => in_array($feature, AiFeatureRouting::NEWSLETTER, true) ? 'Newsletter routing saved for scanning and writing.' : 'Feature routing saved.']);
    }

    public function saveProvider(Request $request, AiAdminAccess $access, AiWorkspaceProviders $providers, ?int $id = null)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('ai_workspace_providers', 'name')->ignore($id)],
            'adapter' => ['required', Rule::in(array_keys(AiWorkspaceProviders::adapters()))],
            'status' => ['required', Rule::in(['Active', 'Standby', 'Disabled'])],
        ]);
        $providers->save($data, $id, $request->user()->id, $access);

        return response()->json(['message' => 'Provider saved.']);
    }

    public function prepareGuidedConnection(Request $request, AiAdminAccess $access, AiGuidedConnection $setup)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        abort_unless($request->expectsJson(), 406);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'provider_id' => ['required', 'integer', 'min:1'],
            'secret' => ['required', 'string', 'min:12', 'max:512', 'regex:/^[!-~]+$/D'],
            'modules' => ['required', 'array', 'list', 'min:1', 'max:'.count(AiGuidedConnection::modules())],
            'modules.*' => ['required', 'string', 'distinct', Rule::in(array_keys(AiGuidedConnection::modules()))],
            'fallback_model' => ['nullable', 'string', 'max:80'],
            'selected_model' => ['nullable', 'string', 'max:80'],
        ]);

        return response()->json($setup->prepare($data, $request->user()->id));
    }

    public function testGuidedConnection(Request $request, string $token, int $step, AiAdminAccess $access, AiGuidedConnection $setup)
    {
        $access->authorize($request->user(), 'ai.manage_features');

        return response()->json($setup->verify($token, $step, $request->user()->id));
    }

    public function finishGuidedConnection(Request $request, string $token, AiAdminAccess $access, AiGuidedConnection $setup)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $setup->finish($token, $request->user()->id);

        return response()->json(['message' => 'Connection verified and assigned to the selected AI features. Feature enablement and other connections are unchanged.']);
    }

    public function imageConnection(Request $request, AiAdminAccess $access, EditorialImageConnection $image)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $slot = DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->first();
        $keys = DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')
            ->whereIn('c.slot', AiRuntimeSettings::explicitCredentialSlots(EditorialImageConnection::SLOT))->where('c.enabled', true)->where('p.status', 'Active')->where('p.adapter', 'openai')
            ->orderBy('c.name')->get(['c.id', 'c.name', 'c.suffix', 'c.slot', 'p.name as provider', 'p.id as provider_id']);
        $textIds = DB::table('ai_workspace_slots')->where('slot', '!=', EditorialImageConnection::SLOT)->whereNotNull('credential_id')->pluck('credential_id')->map(fn ($id) => (int) $id)->all();
        $routes = DB::table('ai_workspace_feature_routes')->whereNotNull('primary_credential_id')->orWhereNotNull('backup_credential_id')->get(['primary_credential_id', 'backup_credential_id']);
        $textIds = array_merge($textIds, $routes->pluck('primary_credential_id')->map(fn ($id) => (int) $id)->all(), $routes->pluck('backup_credential_id')->map(fn ($id) => (int) $id)->all());
        $keys->each(function ($key) use ($textIds) {
            $key->can_move_to_image = $key->slot !== EditorialImageConnection::SLOT && ! in_array((int) $key->id, $textIds, true);
        });
        $ratioCategory = HomepageMasterData::EDITORIAL_IMAGE_RATIO;
        $ratioPresets = array_map(fn ($option) => ['value' => $option['value'], 'label' => $option['label']],
            HomepageMasterData::options(categories: [$ratioCategory])[$ratioCategory] ?? []);
        $state = $image->status();

        return response()->json(['ratio_presets' => $ratioPresets, 'standard_sizes' => EditorialImageConnection::SIZES, 'model' => $image->model(), 'credential_id' => $slot?->credential_id === null ? '' : (string) $slot->credential_id,
            'size' => $image->size(), 'status' => $state, 'connection' => $this->imageConnectionStatus($image, $slot, $state), 'models' => EditorialImageConnection::options(), 'credentials' => $keys])->header('Cache-Control', 'no-store');
    }

    /** A shared legacy text key's diagnostic is not evidence of image verification. */
    private function imageConnectionStatus(EditorialImageConnection $image, ?object $slot, string $state): array
    {
        $key = $slot?->credential_id ? DB::table('ai_workspace_credentials')->where('id', $slot->credential_id)->first(['name', 'slot', 'health_code', 'checked_at']) : null;
        $dedicated = $key?->slot === EditorialImageConnection::SLOT;
        $health = $dedicated && $key->checked_at ? $key->health_code : null;
        $code = match ($state) {
            'Configured' => $health && $health !== 'RUNTIME_RECOVERED' && $health !== 'ACCESS_VERIFIED' ? $health : 'IMAGE_CONFIGURED',
            'AI disabled' => 'FEATURE_DISABLED',
            'Pricing required' => 'MODEL_PRICE_MISSING',
            'Invalid image dimensions' => 'IMAGE_DIMENSIONS_INVALID',
            default => 'PROVIDER_NOT_CONFIGURED',
        };
        $checkedAt = $dedicated && $key->checked_at ? Carbon::parse($key->checked_at)->toIso8601String() : null;
        $model = $image->model();
        $endpoint = AiHttp::endpoint('openai', $model, EditorialImageConnection::directIdentifier($model) ? '/images/generations' : '/responses');
        $block = $state === 'Configured' ? AiHttp::status($endpoint, app(AiRuntimeSettings::class)->credential(EditorialImageConnection::SLOT), $model) : null;

        return ['model' => $model, 'credential_name' => $key?->name, 'configured' => $state === 'Configured',
            'connected' => $code === 'OPERATION_VERIFIED', 'code' => $code, 'checked_at' => $checkedAt,
            'message' => $code === 'OPERATION_VERIFIED' ? 'Saved image credential was verified.' : ($state === 'Configured' && $health ? AiCredentialDiagnostic::message($health) : $state),
            ...($block ? [...$block, 'connected' => false, 'message' => AiCredentialDiagnostic::message($block['code'])] : [])];
    }

    /** Test the exact proposed model and key before changing the shared image route. */
    public function saveImageConnection(Request $request, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $data = $request->validate(['credential_id' => ['required', 'integer', 'min:1'], 'model' => ['required', 'string', 'max:80'], 'expected_model' => ['required', 'string', 'max:80'], 'expected_credential_id' => ['nullable', 'integer', 'min:1'], 'size' => ['required', 'string', 'max:20'], 'ratio' => ['sometimes', 'required', 'string', 'max:20'], 'expected_size' => ['required', 'string', 'max:20'], 'move_to_image' => ['sometimes', 'boolean']]);
        if ($error = EditorialImageConnection::sizeError($data['size'], $data['model'])) {
            throw ValidationException::withMessages(['size' => $error]);
        }
        if (isset($data['ratio']) && ! EditorialImageConnection::ratioMatches($data['size'], $data['ratio'])) {
            throw ValidationException::withMessages(['ratio' => 'The width and height must match the selected aspect ratio exactly.']);
        }
        abort_unless(EditorialImageConnection::priced($data['model']), 422, 'Choose an active image model with approved pricing.');
        $key = DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')->where('c.id', $data['credential_id'])
            ->whereIn('c.slot', AiRuntimeSettings::explicitCredentialSlots(EditorialImageConnection::SLOT))->where('c.enabled', true)->where('p.status', 'Active')->where('p.adapter', 'openai')->first(['c.*']);
        abort_unless($key, 422, 'Choose an enabled OpenAI credential.');
        $slot = DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->first();
        abort_unless($slot && (string) $slot->credential_id === (string) ($data['expected_credential_id'] ?? '') && app(EditorialImageConnection::class)->model() === $data['expected_model'] && app(EditorialImageConnection::class)->size() === $data['expected_size'], 409, 'The image connection changed. Refresh and try again.');
        $move = (bool) ($data['move_to_image'] ?? false) && $key->slot !== EditorialImageConnection::SLOT;
        if ($move) {
            $credentials->assertCanMoveToImage($key);
        }
        $code = $credentials->probe(EditorialImageConnection::SLOT, Crypt::decryptString($key->secret_encrypted), ['ref' => 'credential:'.$key->id, 'limit' => $key->daily_budget_usd === null ? null : (float) $key->daily_budget_usd], ['scenario_generate', $data['model'], $data['size']]);
        // Only a test of the currently assigned dedicated key and exact configuration may
        // update its displayed failure state; a rejected candidate must not change the active key.
        if ($code !== 'OPERATION_VERIFIED' && $code !== 'TEST_PENDING' && $key->slot === EditorialImageConnection::SLOT
            && (int) $slot->credential_id === (int) $key->id && $data['model'] === $data['expected_model'] && $data['size'] === $data['expected_size']) {
            DB::transaction(function () use ($slot, $key, $code): void {
                $current = DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->lockForUpdate()->first();
                if ($current && (int) $current->credential_id === (int) $key->id && $current->model === $slot->model && $current->image_size === $slot->image_size) {
                    DB::table('ai_workspace_credentials')->where('id', $key->id)->where('revision', $key->revision)->update(['health_code' => $code, 'checked_at' => now()]);
                }
            }, 3);
        }
        abort_unless($code === 'OPERATION_VERIFIED', 422, $code === 'PROVIDER_PERMISSION_DENIED' ? ('Image access denied for '.$data['model'].'. Enable Write access to '.(EditorialImageConnection::directIdentifier($data['model']) ? 'Images (/v1/images/generations)' : 'Responses (/v1/responses) and image generation where required').', and check project model access and organization verification. No connection changes were saved. See the server log for the provider request ID.') : AiCredentialDiagnostic::message($code));
        DB::transaction(function () use ($data, $key, $slot, $access, $request, $credentials, $move): void {
            $current = DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->lockForUpdate()->first();
            $fresh = DB::table('ai_workspace_credentials')->where('id', $key->id)->lockForUpdate()->first();
            abort_unless($current && (string) $current->credential_id === (string) $slot->credential_id && $current->model === $slot->model && $current->image_size === $slot->image_size && $fresh && $fresh->enabled && $fresh->revision === $key->revision && DB::table('ai_workspace_providers')->where('id', $fresh->provider_id)->where('status', 'Active')->exists() && EditorialImageConnection::priced($data['model']), 409, 'Configuration changed during testing. Test again.');
            if ($move) {
                $credentials->assertCanMoveToImage($fresh);
                DB::table('ai_workspace_credentials')->where('id', $fresh->id)->update(['slot' => EditorialImageConnection::SLOT, 'pool_label' => 'Editorial cover images', 'revision' => $fresh->revision + 1, 'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'updated_at' => now()]);
                $access->audit($request->user()->id, 'credential.image_only', 'ai_workspace_credentials', $fresh->id, ['slot' => $fresh->slot], ['slot' => EditorialImageConnection::SLOT], 'Moved unused text credential to image-only pool after image verification');
            } elseif ($fresh->slot === EditorialImageConnection::SLOT) {
                DB::table('ai_workspace_credentials')->where('id', $fresh->id)->update(['health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'updated_at' => now()]);
            }
            DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->update(['credential_id' => $key->id, 'model' => $data['model'], 'image_size' => $data['size']]);
            $access->audit($request->user()->id, 'editorial.image.connection', 'ai_workspace_credentials', $key->id, ['model' => $slot->model, 'credential_id' => $slot->credential_id, 'size' => $slot->image_size], ['model' => $data['model'], 'credential_id' => $key->id, 'size' => $data['size']], 'Verified shared editorial image connection');
        }, 3);
        if ($move || $key->slot === EditorialImageConnection::SLOT) {
            Cache::forget('pm:ai-credential-backoff:'.hash('sha256', 'credential:'.$key->id));
        }
        app(AiRuntimeSettings::class)->forget();

        return response()->json(['message' => $move ? 'Image connection verified. The existing key is now image-only.' : 'Image connection verified and saved.']);
    }

    public function deleteKey(Request $request, int $id, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $credentials->delete($id, $request->user()->id, $access);

        return response()->json(['message' => 'Unused API credential deleted.']);
    }

    public function saveKey(Request $request, AiAdminAccess $access, AiWorkspaceCredentials $credentials, ?int $id = null)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        abort_unless($request->expectsJson(), 406);
        $slot = $request->validate(['slot' => ['required', 'string', Rule::in(array_keys(AiRuntimeSettings::slots()))]])['slot'];
        $data = $request->validate(['slot' => ['required', Rule::in(array_keys(AiRuntimeSettings::slots()))],
            'name' => ['required', 'string', 'max:100', Rule::unique('ai_workspace_credentials', 'name')->where('slot', $slot)->ignore($id)],
            'pool_label' => ['sometimes', 'required', 'string', 'max:100'], 'import_environment' => [$id ? 'prohibited' : 'sometimes', 'boolean'],
            'provider_id' => ['nullable', 'integer', 'exists:ai_workspace_providers,id'], 'priority' => ['sometimes', 'integer', 'min:1', 'max:99'], 'daily_budget_usd' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:100000'], 'enabled' => ['required', 'boolean'], 'secret' => [$id || $request->boolean('import_environment') ? 'prohibited' : 'required', 'string', 'min:12', 'max:512', 'regex:/^[!-~]+$/D']]);
        if (array_key_exists('daily_budget_usd', $data)) {
            $access->authorize($request->user(), 'ai.manage_quotas');
        }
        $import = (bool) ($data['import_environment'] ?? false);
        unset($data['import_environment']);
        if ($import) {
            $secret = config('pm-ai.'.$slot);
            abort_unless(is_string($secret) && $secret !== '', 422, 'No environment credential is configured.');
            $data['secret'] = $secret;
        }
        $savedId = $credentials->save($data, $id, $request->user()->id, $access);

        return response()->json(['credential_id' => (string) $savedId, 'message' => $import ? 'Managed copy saved. Test and activate it to replace the environment route.' : 'Credential saved.']);
    }

    public function rotateEnvironment(Request $request, string $slot, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        abort_unless($request->expectsJson(), 406);
        abort_unless(array_key_exists($slot, AiRuntimeSettings::slots()), 404);
        abort_unless(filled(config('pm-ai.'.$slot)), 422, 'No environment credential is configured.');
        abort_unless(DB::table('ai_workspace_providers')->where('adapter', AiRuntimeSettings::slots()[$slot]['provider'])->where('is_default', true)->where('status', '!=', 'Disabled')->exists(), 422, 'Provider is disabled.');
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('ai_workspace_credentials', 'name')->where('slot', $slot)],
            'secret' => ['required', 'string', 'min:12', 'max:512', 'regex:/^[!-~]+$/D'],
        ]);
        $code = $credentials->probe($slot, $data['secret']);
        if ($code !== 'OPERATION_VERIFIED') {
            throw ValidationException::withMessages(['secret' => 'Replacement not saved: '.AiCredentialDiagnostic::message($code)]);
        }
        $credentials->save([...$data, 'slot' => $slot, 'enabled' => true], null, $request->user()->id, $access, verified: true);

        return response()->json(['message' => 'Replacement verified and saved as standby. Activate it to switch from the current credential.']);
    }

    public function testKey(Request $request, int $id, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $data = $request->validate([
            'feature' => ['required_with:model', 'string', 'max:80'],
            'model' => ['required_with:feature', 'string', 'max:80'],
        ]);
        $target = null;
        if (isset($data['feature'], $data['model'])) {
            abort_unless(in_array($data['feature'], AiFeatureRouting::codes(), true), 404);
            $routing = app(AiFeatureRouting::class);
            $key = DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')->where('c.id', $id)->first(['c.slot', 'c.revision', 'p.adapter', 'p.status']);
            abort_unless($key && $key->status === 'Active' && AiFeatureRouting::supportsAdapter($data['feature'], $key->adapter) && in_array($key->slot, AiRuntimeSettings::explicitCredentialSlots(AiFeatureRouting::slot($data['feature'], $key->adapter)), true)
                && $routing->compatible($data['feature'], $key->adapter, $data['model']) && AiFeatureRouting::price($data['model']), 422, 'Choose a compatible credential and a model with approved pricing.');
            if (in_array($data['feature'], AiFeatureCatalog::COURSE_AUTHORING, true)) abort_unless(\App\Support\Admin\StaffAccess::allows($request->user(), 'ai_workspace.manage'), 403);
            $target = [$data['feature'], $data['model']];
        }
        $code = $credentials->test($id, $request->user()->id, $access, $target);
        if (($data['feature'] ?? null) === AiFeatureCatalog::COURSE_OUTLINE) {
            $receiptKey = $this->courseProbeKey($id, (int) $key->revision);
            if ($code === 'OPERATION_VERIFIED') Cache::put($receiptKey, $data['model'], now()->addMinutes(15));
            elseif (Cache::get($receiptKey) === $data['model']) Cache::forget($receiptKey);
        }

        return response()->json(['code' => $code, 'message' => AiCredentialDiagnostic::message($code)]);
    }

    public function testEnvironment(Request $request, string $slot, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        abort_unless(array_key_exists($slot, AiRuntimeSettings::slots()), 404);
        $data = $request->validate([
            'feature' => ['required_with:model', 'string', 'max:80'],
            'model' => ['required_with:feature', 'string', 'max:80'],
        ]);
        $target = null;
        if (isset($data['feature'], $data['model'])) {
            abort_unless(in_array($data['feature'], AiFeatureRouting::codes(), true), 404);
            $adapter = AiRuntimeSettings::slots()[$slot]['provider'];
            abort_unless(AiFeatureRouting::supportsAdapter($data['feature'], $adapter)
                && $slot === AiFeatureRouting::slot($data['feature'], $adapter)
                && app(AiFeatureRouting::class)->compatible($data['feature'], $adapter, $data['model'])
                && AiFeatureRouting::price($data['model']), 422, 'Choose a compatible credential and a model with approved pricing.');
            if (in_array($data['feature'], AiFeatureCatalog::COURSE_AUTHORING, true)) abort_unless(\App\Support\Admin\StaffAccess::allows($request->user(), 'ai_workspace.manage'), 403);
            $target = [$data['feature'], $data['model']];
        }
        $code = $credentials->testEnvironment($slot, $request->user()->id, $access, $target);

        return response()->json(['code' => $code, 'message' => AiCredentialDiagnostic::message($code)]);
    }

    public function rotateKey(Request $request, int $id, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        abort_unless($request->expectsJson(), 406);
        $data = $request->validate(['secret' => ['required', 'string', 'min:12', 'max:512', 'regex:/^[!-~]+$/D']]);
        $credentials->rotate($id, $data['secret'], $request->user()->id, $access);

        return response()->json(['message' => 'Credential rotated.']);
    }

    public function testAndActivateKey(Request $request, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $data = $request->validate(['slot' => ['required', Rule::in(array_keys(AiRuntimeSettings::slots()))], 'id' => ['required', 'integer', 'min:1']]);
        $credentials->testAndActivate($data['slot'], (int) $data['id'], $request->user()->id, $access);

        return response()->json(['message' => 'Connection verified and activated. Explicit feature assignments are unchanged.']);
    }

    public function activateKey(Request $request, AiAdminAccess $access, AiWorkspaceCredentials $credentials)
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $data = $request->validate(['slot' => ['required', Rule::in(array_keys(AiRuntimeSettings::slots()))], 'id' => ['present', 'nullable', 'integer', 'min:1']]);
        $credentials->activate($data['slot'], $data['id'] === null ? null : (int) $data['id'], $request->user()->id, $access);

        return response()->json(['message' => 'Default credential activated. Explicit feature routes remain unchanged; review Feature Configuration.']);
    }

    public function saveBudget(Request $request, AiAdminAccess $access)
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $data = $request->validate(['scope' => ['required', Rule::in(array_keys(AiRuntimeSettings::LIMITS))], 'daily_usd' => ['required', 'numeric', 'min:0', 'max:100000'], 'monthly_usd' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:10000000']]);
        DB::transaction(function () use ($data, $request, $access) {
            DB::table('ai_workspace_limits')->upsert([['scope' => $data['scope'], 'daily_usd' => $data['daily_usd']]], ['scope'], ['daily_usd']);
            if ($data['scope'] === 'global_daily_budget_usd' && array_key_exists('monthly_usd', $data)) {
                if ($data['monthly_usd'] === null) {
                    DB::table('ai_workspace_limits')->where('scope', 'global_monthly_budget_usd')->delete();
                } else {
                    DB::table('ai_workspace_limits')->upsert([['scope' => 'global_monthly_budget_usd', 'daily_usd' => $data['monthly_usd']]], ['scope'], ['daily_usd']);
                }
            }
            $access->audit($request->user()->id, 'budget.update', 'ai_workspace_limits', 0, null, $data, 'Daily budget updated: '.$data['scope'].' = '.$data['daily_usd'].' USD');
        });
        app(AiRuntimeSettings::class)->forget();

        return response()->json(['message' => 'Daily limit saved.']);
    }
}
