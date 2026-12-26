<?php

namespace App\Domain\AI\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Guided setup orchestrates the existing encrypted registry, metered probes and route writer. */
final class AiGuidedConnection
{
    public const MODULES = [
        'course' => ['label' => 'Course AI Assistant', 'operations' => ['lesson_ai_assistant']],
        'trends' => ['label' => 'Career Trends', 'operations' => ['trend_draft']],
        'daily' => ['label' => 'Daily Challenge', 'operations' => ['scenario_generate', 'daily_challenge_review']],
        'pmp' => ['label' => 'PMP Exam Simulator', 'operations' => ['pmp_explain', 'pmp_followup']],
        // Saving the writing route also updates the news scan.
        'newsletter' => ['label' => 'Newsletter', 'operations' => ['newsletter_write']],
        'translation' => ['label' => 'Website translation', 'operations' => ['content_translate']],
        'course_authoring' => ['label' => 'AI Course Authoring', 'operations' => [AiFeatureCatalog::COURSE_OUTLINE, AiFeatureCatalog::COURSE_LESSON]],
        'resume' => ['label' => 'AI Resume Assistant', 'operations' => ['resume_analyze', 'resume_rewrite', 'resume_extract']],
        'interview' => ['label' => 'AI Interview Preparation', 'operations' => ['interview_answer_review']],
    ];

    public function __construct(private readonly AiWorkspaceCredentials $credentials, private readonly AiFeatureRouting $routing, private readonly AiAdminAccess $access) {}

    public function options(): array
    {
        $compatible = [];
        foreach (AiWorkspaceProviders::supported() as $adapter) {
            foreach (self::modules() as $code => $module) {
                // A module may have independently routed operations (e.g. resume extraction).
                $operations = array_values(array_filter($module['operations'], fn ($feature) => AiFeatureRouting::supportsAdapter($feature, $adapter)));
                if ($operations) {
                    $compatible[$adapter][$code] = $operations;
                }
            }
        }

        return ['modules' => array_map(fn ($module) => $module['label'], self::modules()), 'compatible_operations' => $compatible];
    }

    /** The retired Insights module is not offered for new connections. */
    public static function modules(): array
    {
        return config('insights.enabled') ? self::MODULES : array_diff_key(self::MODULES, ['trends' => true]);
    }

    private function key(int $actor, string $token): string
    {
        return 'pm:ai-guided:'.$actor.':'.$token;
    }

    private function current(string $code, bool $lock = false): array
    {
        $row = DB::table('ai_features')->where('code', $code)->when($lock, fn ($q) => $q->lockForUpdate())->first(['model']);
        $route = DB::table('ai_workspace_feature_routes')->where('feature_code', $code)->when($lock, fn ($q) => $q->lockForUpdate())->first();
        $provider = AiFeatureRouting::primaryProvider($code, $row?->model);
        abort_unless($row || $code === 'resume_extract', 422, 'The AI feature catalog is incomplete. Run the existing project migrations.');
        $model = match (true) {
            $code === 'resume_extract' => $route?->primary_model ?? config('pm-ai.resume_extract_model'),
            $code === 'trend_draft' => app(TrendAiConnection::class)->model($provider, $row?->model),
            default => $row?->model,
        };

        return ['provider' => $provider, 'model' => $model, 'route' => (array) $route];
    }

    public function prepare(#[\SensitiveParameter] array $data, int $actor): array
    {
        $profile = DB::table('ai_workspace_providers')->where('id', $data['provider_id'])->where('status', 'Active')->first();
        abort_unless($profile && in_array($profile->adapter, AiWorkspaceProviders::supported(), true), 422, 'Choose an active supported provider.');
        $operations = [];
        $tests = [];
        foreach ($data['modules'] as $module) {
            $supported = array_values(array_filter(self::MODULES[$module]['operations'], fn ($code) => AiFeatureRouting::supportsAdapter($code, $profile->adapter)));
            abort_unless($supported, 422, 'This provider does not support the selected module.');
            foreach ($supported as $code) {
                $current = $this->current($code);
                $label = self::MODULES[$module]['label'];
                $model = $current['model'];
                // The explicit selection must be compatible with every selected operation.
                if (filled($data['selected_model'] ?? null)) {
                    $model = $data['selected_model'];
                    if (! $this->routing->compatible($code, $profile->adapter, $model) || ! AiFeatureRouting::price($model)) {
                        throw ValidationException::withMessages(['selected_model' => $label.' requires a compatible model with approved pricing.']);
                    }
                }
                if (! is_string($model) || ! $this->routing->compatible($code, $profile->adapter, $model) || ! in_array($model, app(AiRuntimeSettings::class)->allowedModels(), true) || ! AiFeatureRouting::price($model)) {
                    $model = $data['fallback_model'] ?? null;
                    if (! is_string($model) || ! $this->routing->compatible($code, $profile->adapter, $model) || ! AiFeatureRouting::price($model)) {
                        throw ValidationException::withMessages(['fallback_model' => $label.' needs an approved, priced model. Choose a model for unconfigured features or review Models & prices.']);
                    }
                    abort_unless(in_array($model, app(AiRuntimeSettings::class)->allowedModels(), true), 422, $label.' requires an approved model.');
                }
                $slot = AiFeatureRouting::slot($code, $profile->adapter);
                $operations[$code] = ['slot' => $slot, 'model' => $model, 'expected' => $current];
                // One metered capability test per internal credential and distinct model.
                $tests[$slot.':'.$model] ??= ['slot' => $slot, 'code' => $code, 'model' => $model, 'label' => $label, 'verified_at' => null];
            }
        }
        ksort($operations);
        $slots = array_values(array_unique(array_column($operations, 'slot')));
        sort($slots);
        $ids = DB::transaction(function () use ($slots, $data, $actor, $profile): array {
            $ids = [];
            foreach ($slots as $slot) {
                $ids[$slot] = $this->credentials->save([
                    'name' => $data['name'], 'slot' => $slot, 'provider_id' => $profile->id,
                    'enabled' => true, 'secret' => $data['secret'],
                ], null, $actor, $this->access);
            }

            return $ids;
        }, 3);
        $token = (string) Str::uuid();
        $plan = ['ids' => $ids, 'operations' => $operations, 'tests' => array_values($tests), 'done' => false];
        // Cache only non-secret plan metadata. The registry stores encrypted keys.
        Cache::put($this->key($actor, $token), $plan, now()->addMinutes(30));

        return ['token' => $token, 'tests' => array_map(fn ($test) => ['label' => $test['label'], 'model' => $test['model']], $plan['tests'])];
    }

    private function plan(string $key): array
    {
        $plan = Cache::get($key);
        abort_unless(is_array($plan), 409, 'This setup expired. No feature connections were changed. Your saved keys are available under API keys.');

        return $plan;
    }

    private function recent(?int $timestamp): bool
    {
        return $timestamp !== null && $timestamp > now()->subMinutes(15)->timestamp;
    }

    public function verify(string $token, int $step, int $actor): array
    {
        $key = $this->key($actor, $token);
        $lock = Cache::lock($key.':lock', 90);
        abort_unless($lock->get(), 409, 'This connection setup is already running.');
        try {
            $plan = $this->plan($key);
            abort_unless(isset($plan['tests'][$step]), 404);
            $test = $plan['tests'][$step];
            if ($plan['done']) {
                return ['code' => 'OPERATION_VERIFIED', 'message' => 'Connection already verified.'];
            }
            $id = $plan['ids'][$test['slot']];
            $row = DB::table('ai_workspace_credentials')->where('id', $id)->first(['revision', 'enabled', 'health_code', 'checked_at']);
            abort_unless($row && (int) $row->revision === 1 && $row->enabled, 409, 'The saved key changed. Start a new setup.');
            if ($this->recent($test['verified_at']) && $row->health_code === 'OPERATION_VERIFIED' && $row->checked_at && $this->recent(Carbon::parse($row->checked_at)->timestamp)) {
                return ['code' => 'OPERATION_VERIFIED', 'message' => 'Connection already verified.'];
            }
            $code = $this->credentials->test($id, $actor, $this->access, [$test['code'], $test['model']]);
            $plan['tests'][$step]['verified_at'] = $code === 'OPERATION_VERIFIED' ? now()->timestamp : null;
            Cache::put($key, $plan, now()->addMinutes(30));

            return ['code' => $code, 'message' => AiCredentialDiagnostic::message($code)];
        } finally {
            $lock->release();
        }
    }

    public function finish(string $token, int $actor): void
    {
        $key = $this->key($actor, $token);
        $lock = Cache::lock($key.':lock', 90);
        abort_unless($lock->get(), 409, 'This connection setup is already running.');
        try {
            $plan = $this->plan($key);
            if ($plan['done']) {
                return;
            }
            foreach ($plan['tests'] as $test) {
                abort_unless($this->recent($test['verified_at']), 422, 'Verify every selected connection before saving. Retry Test & connect.');
            }
            DB::transaction(function () use ($plan, $actor): void {
                foreach ($plan['operations'] as $code => $operation) {
                    $current = $this->current($code, true);
                    // Detect edits made by another administrator while diagnostics were running.
                    abort_unless($current === $operation['expected'], 409, 'Feature settings changed during setup. Review the current settings before reconnecting.');
                }
                $keys = DB::table('ai_workspace_credentials')->whereIn('id', array_values($plan['ids']))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
                foreach ($keys as $row) {
                    abort_unless((int) $row->revision === 1 && $row->enabled && $row->health_code === 'OPERATION_VERIFIED' && $row->checked_at && $this->recent(Carbon::parse($row->checked_at)->timestamp), 422, 'A key changed or its test expired. No connections were changed.');
                }
                foreach ($plan['operations'] as $code => $operation) {
                    $route = $operation['expected']['route'];
                    $this->routing->save($code, [
                        'primary_model' => $operation['model'], 'primary_credential_id' => $plan['ids'][$operation['slot']],
                        'backup_credential_id' => $route['backup_credential_id'] ?? null,
                        'backup_model' => $route['backup_model'] ?? null,
                        'strategy' => $route['strategy'] ?? 'primary_only',
                    ], $actor, $this->access);
                }
            }, 3);
            $plan['done'] = true;
            Cache::put($key, $plan, now()->addMinutes(30));
        } finally {
            $this->routing->forget();
            $lock->release();
        }
    }
}
