<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Operation-level routing. Defaults preserve all existing feature settings. */
final class AiFeatureRouting
{
    public const NEWSLETTER = ['newsletter_scan', 'newsletter_write'];

    private array $routes = [];

    public static function codes(): array
    {
        return [...array_keys(AiFeatureCatalog::FEATURES), 'resume_extract'];
    }

    public static function slot(string $feature, string $provider = 'openai'): string
    {
        return match (true) {
            $feature === 'resume_extract' => 'resume_extract_api_key',
            $provider !== 'openai' => AiProviderRegistry::slot($provider) ?? throw new AiFailure('PROVIDER_NOT_CONFIGURED', 503),
            in_array($feature, ['scenario_generate', 'daily_challenge_review'], true) => 'daily_challenge_api_key',
            default => 'api_key',
        };
    }

    /** All credential pools that the implemented adapters can use for this operation. */
    public static function compatibleSlots(string $feature): array
    {
        $slots = [];
        foreach (AiWorkspaceProviders::supported() as $adapter) {
            if (self::supportsAdapter($feature, $adapter)) $slots = [...$slots, ...AiRuntimeSettings::explicitCredentialSlots(self::slot($feature, $adapter))];
        }
        return array_values(array_unique($slots));
    }

    public function route(string $feature): ?object
    {
        if (! array_key_exists($feature, $this->routes)) {
            $this->routes[$feature] = DB::table('ai_workspace_feature_routes')->where('feature_code', $feature)->first();
        }
        return $this->routes[$feature];
    }

    public function forget(): void { $this->routes = []; }

    /** Resolve the explicit primary without replacing any other operation's key. */
    public function selectPrimary(string $feature, string $slot): bool
    {
        $runtime = app(AiRuntimeSettings::class);
        $runtime->clearCredentialSelection($slot);
        $primary = $this->route($feature)?->primary_credential_id;
        return $primary === null ? filled($runtime->credential($slot)) : $runtime->selectCredential($slot, (int) $primary);
    }

    public function primaryConfigured(string $feature, string $slot): bool
    {
        try { return $this->selectPrimary($feature, $slot); }
        finally { app(AiRuntimeSettings::class)->clearCredentialSelection($slot); }
    }

    public function configured(string $feature, string $slot): bool
    {
        if ($this->primaryConfigured($feature, $slot)) return true;
        $route = $this->route($feature);
        if ($route?->strategy !== 'priority_failover' || ! $route->backup_credential_id) return false;
        return DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')->where('c.id', $route->backup_credential_id)->where('c.enabled', true)->where('p.status', 'Active')->exists();
    }

    public function primaryName(string $feature, string $slot): ?string
    {
        try { return $this->selectPrimary($feature, $slot) ? app(AiRuntimeSettings::class)->credentialName($slot) : null; }
        finally { app(AiRuntimeSettings::class)->clearCredentialSelection($slot); }
    }

    public function primarySecret(string $feature, string $slot): ?string
    {
        try { return $this->selectPrimary($feature, $slot) ? app(AiRuntimeSettings::class)->credential($slot) : null; }
        finally { app(AiRuntimeSettings::class)->clearCredentialSelection($slot); }
    }

    /** Daily Challenge diagnostics resolve the selected operation, not a community credential. */
    public function dailyChallengeModerationSecret(string $feature = 'scenario_generate'): ?string
    {
        return $this->primarySecret($feature, $this->configuredSlot($feature));
    }

    public function configuredSlot(string $feature): string
    {
        $model = DB::table('ai_features')->where('code', $feature)->value('model');
        return self::slot($feature, self::primaryProvider($feature, $model));
    }

    public function primaryAccounting(string $feature, string $slot): ?array
    {
        try { return $this->selectPrimary($feature, $slot) ? app(AiRuntimeSettings::class)->credentialAccounting($slot) : null; }
        finally { app(AiRuntimeSettings::class)->clearCredentialSelection($slot); }
    }

    /** Yield one credential at a time; no secret is retained in a routing snapshot. */
    public function directCandidates(string $feature, string $slot): \Generator
    {
        $runtime = app(AiRuntimeSettings::class);
        $route = $this->route($feature);
        $ids = [$route?->primary_credential_id];
        if ($route?->strategy === 'priority_failover' && $route->backup_credential_id) $ids[] = $route->backup_credential_id;
        $seen = [];
        foreach ($ids as $id) {
            $runtime->clearCredentialSelection($slot);
            try {
                if ($id !== null && ! $runtime->selectCredential($slot, (int) $id)) continue;
                $key = $runtime->credential($slot); $account = $runtime->credentialAccounting($slot);
                if (! $key || ! $account || isset($seen[$account['ref']])) continue;
                $seen[$account['ref']] = true;
                yield ['key' => $key, 'account' => $account];
            } finally { $runtime->clearCredentialSelection($slot); }
        }
    }

    /** Primary, then the approved backup with its own provider, model and price. One credential is selected at a time. */
    public function directRoutes(string $feature, string $model, bool $primaryOnly = false): \Generator
    {
        $runtime = app(AiRuntimeSettings::class);
        $route = $this->route($feature);
        $plan = [[self::primaryProvider($feature, $model), $model, $route?->primary_credential_id]];
        if (! $primaryOnly && $route?->strategy === 'priority_failover' && $route->backup_credential_id) {
            $adapter = DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')->where('c.id', $route->backup_credential_id)->value('p.adapter');
            $backup = $route->backup_model ?: $model;
            if ($adapter && $this->compatible($feature, $adapter, $backup)) $plan[] = [$adapter, $backup, $route->backup_credential_id];
        }
        $seen = [];
        foreach ($plan as [$provider, $candidate, $id]) {
            if (! $price = self::price($candidate)) continue;
            $slot = self::slot($feature, $provider);
            $runtime->clearCredentialSelection($slot);
            try {
                if ($id !== null && ! $runtime->selectCredential($slot, (int) $id)) continue;
                $account = $runtime->credentialAccounting($slot);
                if (! $runtime->credential($slot) || ! $account || isset($seen[$account['ref'].'|'.$candidate])) continue;
                $seen[$account['ref'].'|'.$candidate] = true;
                yield ['provider' => $provider, 'model' => $candidate, 'price' => $price, 'account' => $account];
            } finally { $runtime->clearCredentialSelection($slot); }
        }
    }

    public static function price(string $model): ?array
    {
        $row = DB::table('ai_model_prices')->where('model', $model)->where('effective_from', '<=', now())->orderByDesc('effective_from')->first();
        return $row ? ['input' => (string) $row->input_usd_per_m, 'cached' => (string) $row->cached_input_usd_per_m, 'output' => (string) $row->output_usd_per_m, 'price_id' => (int) $row->id] : null;
    }

    /** Snapshot routing and prices before dispatch. No secrets are stored in the snapshot. */
    public function snapshot(int $requestId, string $feature, array $prices, ?int $trendAttempt = null, ?string $provider = null, bool $manualTrendRetry = false): array
    {
        $route = $this->route($feature);
        if (! $route || (! $route->primary_credential_id && ! $route->backup_credential_id)) {
            if ($feature === 'trend_draft' && $trendAttempt === 4 && ! $manualTrendRetry) throw new AiFailure('TREND_FALLBACK_NOT_CONFIGURED', 422);
            if ($provider === null || ! AiProviderRegistry::isCompatibleChat($provider)) return $prices;
        }
        $request = DB::table('ai_requests')->where('id', $requestId)->first(['model', 'provider', 'subject_type']);
        $primary = ['id' => $route?->primary_credential_id ? (int) $route->primary_credential_id : null, 'slot' => self::slot($feature, $request->provider), 'model' => $request->model, 'provider' => $request->provider, 'price' => $prices];
        $candidates = [$primary];
        if ($route?->strategy === 'priority_failover' && $route->backup_credential_id && ! in_array($request->subject_type, ['feature_connection_test', 'trend_connection_test'], true)) {
            $backup = DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')->where('c.id', $route->backup_credential_id)->first(['c.slot', 'p.adapter']);
            if ($backup) {
                $model = $route->backup_model ?: $request->model;
                $price = $model === $request->model ? $prices : self::price($model);
                // Disabled or incompatible backups cannot change the original request's safety policy.
                if ($price && in_array($backup->slot, AiRuntimeSettings::explicitCredentialSlots(self::slot($feature, $backup->adapter)), true) && $this->compatible($feature, $backup->adapter, $model)) {
                    $candidates[] = ['id' => (int) $route->backup_credential_id, 'slot' => self::slot($feature, $backup->adapter), 'model' => $model, 'provider' => $backup->adapter, 'price' => $price];
                    foreach (['input', 'output', 'cached'] as $key) $prices[$key] = max((float) $prices[$key], (float) $price[$key]);
                }
            }
        }
        if ($feature === 'trend_draft' && $request->subject_type === 'editorial_draft' && $trendAttempt !== null) {
            $hasBackup = count($candidates) >= 2 && ! empty($route?->backup_model)
                && ($candidates[0]['id'] !== $candidates[1]['id'] || $candidates[0]['model'] !== $candidates[1]['model']);
            if ($trendAttempt === 4 && ! $hasBackup && ! $manualTrendRetry) throw new AiFailure('TREND_FALLBACK_NOT_CONFIGURED', 422);
            // Automatic attempt four requires an approved backup. Explicit admin retry can use primary.
            $candidates = [$candidates[$trendAttempt === 4 && $hasBackup ? 1 : 0]];
        }
        $safetyOutput = 0;
        foreach ($candidates as &$candidate) {
            if (AiProviderRegistry::isCompatibleChat($candidate['provider'])) {
                $candidate['safety_output_tokens'] = AiProviderRegistry::chatProfile($candidate['provider'], $candidate['model'])['safety_output_tokens'];
                $candidate['capability_fingerprint'] = AiProviderRegistry::chatFingerprint($candidate['provider'], $candidate['model']);
                $safetyOutput = max($safetyOutput, $candidate['safety_output_tokens']);
            }
        }
        unset($candidate);
        DB::table('ai_requests')->where('id', $requestId)->update(['routing_snapshot' => json_encode($candidates, JSON_THROW_ON_ERROR)]);
        return [...$prices, 'compatible_safety_output_tokens' => $safetyOutput];
    }

    public static function dailyModelIdentifier(string $model): bool
    {
        return (bool) preg_match('/^gpt-(?:4\.1(?:-mini|-nano)?|4o(?:-mini)?|5(?:\.\d+)?(?:-mini|-nano|-sol|-terra|-luna)?|6(?:\.\d+)?-(?:astra|sol|terra|luna))(?:-\d{4}-\d{2}-\d{2})?$/D', $model);
    }

    /** Registered text model candidates are not restricted to a version/family allowlist.
     * Actual provider access and structured output are verified by operation diagnostics.
     */
    public static function registeredDailyModelIdentifier(string $model): bool
    {
        return (bool) preg_match('/^(?:gpt-|o[1-9])[A-Za-z0-9.-]+$/D', $model)
            && ! preg_match('/(?:image|audio|realtime|transcrib|embedding|tts|moderation|search)/i', $model);
    }

    /** Adapter identity is a transport capability, not a hardcoded model selection. */
    public static function providerForModel(?string $model): ?string
    {
        return app(AiRuntimeSettings::class)->modelProvider($model);
    }

    public static function supportsAdapter(string $feature, string $adapter): bool
    {
        if ($feature === 'resume_extract') return $adapter === 'openai';
        return isset(AiFeatureCatalog::FEATURES[$feature]) && in_array($adapter, AiWorkspaceProviders::supported(), true);
    }

    public static function primaryProvider(string $feature, ?string $model): string
    {
        return $feature === 'trend_draft'
            ? app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get()['ai_provider']
            : (self::providerForModel($model) ?? 'openai');
    }

    public function compatible(string $feature, string $adapter, string $model): bool
    {
        if (! self::supportsAdapter($feature, $adapter) || self::providerForModel($model) !== $adapter
            || ! AiProviderRegistry::validModel($adapter, $model) || ! in_array($model, app(AiRuntimeSettings::class)->allowedModels(), true)) return false;
        if ($adapter !== 'openai') return true;
        if (in_array($feature, [AiFeatureCatalog::LESSON_ASSISTANT, CourseStartingPoint::FEATURE], true)) {
            return \App\Domain\AI\Providers\NanoCourseSafety::supportsModel($model);
        }
        if (in_array($feature, ['scenario_generate', 'daily_challenge_review'], true)) {
            return self::dailyModelIdentifier($model) || (self::registeredDailyModelIdentifier($model)
                && DB::table('ai_workspace_models')->where('code',$model)->where('enabled',true)->whereIn('capability',['Text generation','Vision'])->exists());
        }
        return true;
    }

    /** Update lesson behaviour without replacing the independently managed connection route. */
    public function saveLessonSettings(array $data, int $actor, AiAdminAccess $access): void
    {
        $feature = AiFeatureCatalog::LESSON_ASSISTANT;
        DB::transaction(function () use ($data, $actor, $access, $feature): void {
            $row = DB::table('ai_features')->where('code', $feature)->lockForUpdate()->first();
            if (! $row) {
                throw ValidationException::withMessages(['enabled' => 'Run the course AI feature migration first.']);
            }
            $settings = $this->catalogSettings($row, array_intersect_key($data, array_flip(['enabled', 'min_plan'])));
            if (($settings['enabled'] ?? $row->enabled) && (! $this->compatible($feature, self::primaryProvider($feature, $row->model), $row->model) || ! self::price($row->model))) {
                throw ValidationException::withMessages(['enabled' => 'Assign a compatible approved model with current pricing in AI integration first.']);
            }
            $this->assertPublishedPrompt($feature, $row, $settings);
            $settings = array_filter($settings, fn ($value, $key) => ($value === null) !== ($row->{$key} === null) || $value != $row->{$key}, ARRAY_FILTER_USE_BOTH);
            if (! $settings) return;
            DB::table('ai_features')->where('id', $row->id)->update([...$settings, 'updated_at' => now()]);
            $access->audit($actor, 'feature.settings.update', 'ai_features', $row->id,
                array_intersect_key((array) $row, $settings), $settings, 'Course AI assistant settings updated');
        }, 3);
        $this->forget();
    }

    /** Only an explicit membership administrator action may remove an existing exact-plan restriction. */
    public function adoptPublishedLessonPolicy(string $expectedMinimum, int $expectedRevision, int $actor, AiAdminAccess $access): void
    {
        DB::transaction(function () use ($expectedMinimum, $expectedRevision, $actor, $access): void {
            $policy = DB::table('membership_module_access')->where('id', 1)->lockForUpdate()->first(['published', 'revision']);
            $row = DB::table('ai_features')->where('code', AiFeatureCatalog::LESSON_ASSISTANT)->lockForUpdate()->first(['id', 'min_plan']);
            if (! $policy?->published || (int) $policy->revision !== $expectedRevision || ! $row || $row->min_plan !== $expectedMinimum
                || in_array($row->min_plan, \App\Domain\Billing\Queries\MembershipCatalog::BUILT_INS, true)) {
                throw ValidationException::withMessages(['adopt_published_policy' => 'Plan access changed. Reload and review the current published policy.']);
            }
            // The existing minimum is only a fallback before first publication for standard plans.
            DB::table('ai_features')->where('id', $row->id)->update(['min_plan' => 'plus', 'updated_at' => now()]);
            $access->audit($actor, 'feature.settings.update', 'ai_features', $row->id, ['min_plan' => $row->min_plan],
                ['min_plan' => 'plus'], 'Membership administrator adopted published lesson access for all plans');
        }, 3);
    }

    /** Central usage policy; do not require a working provider to change a safety cap. */
    public function saveUsageLimits(string $feature, array $data, int $actor, AiAdminAccess $access): void
    {
        DB::transaction(function () use ($feature, $data, $actor, $access): void {
            $row = DB::table('ai_features')->where('code', $feature)->lockForUpdate()->first();
            $route = DB::table('ai_workspace_feature_routes')->where('feature_code', $feature)->lockForUpdate()->first();
            if (! $row && $feature !== 'resume_extract') {
                throw ValidationException::withMessages(['feature' => 'Initialize this AI feature first.']);
            }
            $settings = $row && ! in_array($feature, ['daily_challenge_review', 'scenario_generate', 'trend_draft'], true)
                ? $this->catalogSettings($row, $data) : [];
            if ($row && $feature === AiFeatureCatalog::LESSON_ASSISTANT) {
                $settings += array_intersect_key($data, array_flip(['lesson_context_bytes', 'lesson_history_messages']));
            }
            $settings = array_filter($settings, fn ($value, $key) => ($value === null) !== ($row->{$key} === null) || $value != $row->{$key}, ARRAY_FILTER_USE_BOTH);
            $routeValues = array_intersect_key($data, array_flip(['daily_usd']));
            if (AiFeatureCatalog::usesSharedCredits($feature) && array_key_exists('daily_usd', $routeValues)) {
                $routeValues['daily_usd'] = null;
            }
            if ($feature === 'resume_extract' && array_key_exists('request_daily_limit', $data)) {
                $routeValues['request_daily_limit'] = $data['request_daily_limit'];
            }
            $routeValues = array_filter($routeValues, fn ($value, $key) => ($value === null) !== (($route?->{$key}) === null) || $value != ($route?->{$key}), ARRAY_FILTER_USE_BOTH);
            if ($settings) {
                DB::table('ai_features')->where('id', $row->id)->update([...$settings, 'updated_at' => now()]);
            }
            if ($routeValues) {
                DB::table('ai_workspace_feature_routes')->upsert([['feature_code' => $feature, ...$routeValues, 'created_at' => now(), 'updated_at' => now()]], ['feature_code'], [...array_keys($routeValues), 'updated_at']);
            }
            if ($settings || $routeValues) {
                $access->audit($actor, 'feature.usage.update', 'ai_features', $row?->id ?? 0,
                    [...array_intersect_key((array) $row, $settings), ...array_intersect_key((array) $route, $routeValues)],
                    [...$settings, ...$routeValues], 'Central AI usage policy updated: '.$feature);
            }
        }, 3);
        $this->forget();
    }

    private function catalogSettings(object $row, array $data): array
    {
        AiAllowancePolicy::guardLessonMinimum($row->code, $row->min_plan, $data);
        if ((isset($data['credit_tariff']) || ($data['enabled'] ?? false)) && ($data['enabled'] ?? $row->enabled) && AiFeatureCatalog::requiresPositiveCredits($row->code) && (int) ($data['credit_tariff'] ?? $row->credit_tariff) < 1) {
            throw \Illuminate\Validation\ValidationException::withMessages(['credit_tariff' => 'Set a positive shared-wallet credit charge for this AI operation.']);
        }
        $settings = [];
        foreach (['enabled' => 'enabled', 'request_daily_limit' => 'daily_limit', 'output_token_limit' => 'max_output_tokens', 'credit_tariff' => 'credit_tariff', 'min_plan' => 'min_plan'] as $input => $column) {
            if (array_key_exists($input, $data)) $settings[$column] = $data[$input];
        }
        if (AiFeatureCatalog::usesSharedCredits($row->code) && array_key_exists('daily_limit', $settings)) $settings['daily_limit'] = null;
        if (isset($settings['credit_tariff']) && (int) $settings['credit_tariff'] !== (int) $row->credit_tariff) $settings['tariff_version'] = $row->tariff_version + 1;
        return $settings;
    }

    private function assertPublishedPrompt(string $feature, object $row, array $settings): void
    {
        if (($settings['enabled'] ?? $row->enabled) && ! $row->enabled && ! DB::table('ai_prompt_versions')->where('feature_code', $feature)->where('version', $row->prompt_version)->whereNotNull('published_at')->exists()) {
            throw ValidationException::withMessages(['enabled' => 'Publish the feature prompt first.']);
        }
    }

    /** Apply only explicitly changed basic settings as one transaction. */
    public function saveAssistantBasics(array $changes, int $actor, AiAdminAccess $access): void
    {
        // Match the existing route writer's lock order and keep a stable operation order.
        usort($changes, fn ($a, $b) => strcmp($a['code'], $b['code']));
        try {
            DB::transaction(function () use ($changes, $actor, $access): void {
                foreach ($changes as $change) {
                    $feature = $change['code'];
                    $extract = $feature === 'resume_extract';
                    $row = DB::table('ai_features')->where('code', $feature)->lockForUpdate()->first();
                    $route = DB::table('ai_workspace_feature_routes')->where('feature_code', $feature)->lockForUpdate()->first();
                    if (! $extract && ! $row) {
                        throw ValidationException::withMessages(['changes' => 'Initialize the existing AI feature catalog first.']);
                    }
                    $model = $extract ? ($route?->primary_model ?? config('pm-ai.resume_extract_model')) : $row->model;
                    $credential = $route?->primary_credential_id === null ? null : (int) $route->primary_credential_id;
                    $enabled = (bool) ($extract ? ($route?->enabled_override ?? config('pm-ai.resume_extract_enabled', false)) : $row->enabled);
                    $expectedCredential = $change['expected_credential_id'] === null ? null : (int) $change['expected_credential_id'];
                    abort_unless($model === $change['expected_model'] && $credential === $expectedCredential && $enabled === (bool) $change['expected_enabled'], 409, 'Assistant settings changed. Reload this page before saving.');
                    $nextModel = $change['primary_model'] ?? $model;
                    $nextCredential = array_key_exists('primary_credential_id', $change) ? ($change['primary_credential_id'] === null ? null : (int) $change['primary_credential_id']) : $credential;
                    $nextEnabled = array_key_exists('enabled', $change) ? (bool) $change['enabled'] : $enabled;
                    $outputChanged = false;
                    if ($extract && isset($change['output_token_limit'])) {
                        $currentOutput = (int) ($route?->output_token_limit ?? config('pm-ai.resume_extract_max_output_tokens'));
                        abort_unless($currentOutput === (int) $change['expected_output_token_limit'], 409, 'Extraction token settings changed. Reload before saving.');
                        $outputChanged = (int) $change['output_token_limit'] !== $currentOutput;
                    }
                    if ($nextModel === $model && $nextCredential === $credential && $nextEnabled === $enabled && ! $outputChanged) continue;
                    if ($outputChanged && $nextModel === $model && $nextCredential === $credential && ($nextEnabled === $enabled || ! $nextEnabled)) {
                        DB::table('ai_workspace_feature_routes')->upsert([['feature_code' => $feature, 'output_token_limit' => $change['output_token_limit'], 'enabled_override' => $nextEnabled, 'created_at' => now(), 'updated_at' => now()]], ['feature_code'], ['output_token_limit', 'enabled_override', 'updated_at']);
                        $access->audit($actor, 'feature.settings.update', 'ai_features', 0, ['output_token_limit' => $currentOutput, 'enabled' => $enabled], ['output_token_limit' => $change['output_token_limit'], 'enabled' => $nextEnabled], 'Resume extraction output limit updated');
                        continue;
                    }

                    // A misconfigured operation must still be possible to turn off. Do not
                    // change its connection, quotas or backup merely to disable it.
                    if (! $nextEnabled && $nextModel === $model && $nextCredential === $credential && ! $outputChanged) {
                        if ($extract) {
                            DB::table('ai_workspace_feature_routes')->upsert([['feature_code' => $feature, 'enabled_override' => false, 'created_at' => now(), 'updated_at' => now()]], ['feature_code'], ['enabled_override', 'updated_at']);
                        } else {
                            DB::table('ai_features')->where('id', $row->id)->update(['enabled' => false, 'updated_at' => now()]);
                        }
                        $access->audit($actor, 'feature.settings.update', 'ai_features', $row?->id ?? 0, ['enabled' => $enabled], ['enabled' => false], 'AI operation disabled: '.$feature);
                        continue;
                    }
                    try {
                        $this->save($feature, [
                            'primary_model' => $nextModel, 'primary_credential_id' => $nextCredential,
                            'backup_credential_id' => $route?->backup_credential_id, 'backup_model' => $route?->backup_model,
                            'strategy' => $route?->strategy ?? 'primary_only', 'enabled' => $nextEnabled,
                            ...($outputChanged ? ['output_token_limit' => $change['output_token_limit']] : []),
                        ], $actor, $access);
                    } catch (ValidationException $e) {
                        $name = match ($feature) {
                            'resume_analyze' => 'Resume analysis', 'resume_rewrite' => 'Writing suggestions',
                            'resume_extract' => 'Resume extraction',
                            AiFeatureCatalog::LESSON_ASSISTANT => 'Course AI Assistant',
                            AiFeatureCatalog::STARTING_POINT => 'Course Starting Point',
                            default => 'Interview answer review',
                        };
                        throw ValidationException::withMessages(['changes' => $name.': '.implode(' ', array_merge(...array_values($e->errors())))]);
                    }
                }
            }, 3);
        } finally {
            $this->forget();
        }
    }

    /** Newsletter scanning and writing share one connection, so every workspace writer updates both together. */
    public function save(string $feature, array $data, int $actor, AiAdminAccess $access): void
    {
        if (! in_array($feature, self::NEWSLETTER, true)) {
            $this->write($feature, $data, $actor, $access);

            return;
        }
        try {
            DB::transaction(function () use ($feature, $data, $actor, $access): void {
                $data['primary_model'] ??= DB::table('ai_features')->where('code', $feature)->value('model');
                $this->write($feature, $data, $actor, $access);
                // Output limits and daily budgets stay separate for each stage.
                $shared = array_intersect_key($data, array_flip(['primary_model', 'primary_credential_id', 'backup_credential_id', 'backup_model', 'strategy', 'enabled']));
                foreach (array_diff(self::NEWSLETTER, [$feature]) as $other) $this->write($other, $shared, $actor, $access);
            }, 3);
        } finally {
            $this->forget();
        }
    }

    private function write(string $feature, array $data, int $actor, AiAdminAccess $access): void
    {
        DB::transaction(function () use ($feature, $data, $actor, $access): void {
            // Serialize PMP toggles with the dedicated settings page in the same lock order.
            $pmp = in_array($feature, ['pmp_explain', 'pmp_followup'], true) && array_key_exists('enabled', $data);
            $pmpRows = $pmp ? DB::table('ai_features')->whereIn('code', ['pmp_explain', 'pmp_followup'])->orderBy('code')->lockForUpdate()->get()->keyBy('code') : null;
            $row = $pmp ? $pmpRows->get($feature) : DB::table('ai_features')->where('code', $feature)->lockForUpdate()->first();
            if ($pmp && (($feature === 'pmp_explain' && ! $data['enabled'] && $pmpRows->get('pmp_followup')?->enabled)
                || ($feature === 'pmp_followup' && $data['enabled'] && ! $pmpRows->get('pmp_explain')?->enabled))) {
                throw ValidationException::withMessages(['enabled' => 'Enable question explanations before follow-up tutoring. Disable follow-up tutoring first.']);
            }
            $previousProvider = $provider = self::primaryProvider($feature, $row?->model);
            $model = match ($feature) {
                'resume_extract' => $data['primary_model'] ?? app(ResumeExtractionSettings::class)->model(),
                default => $data['primary_model'] ?? ($feature === 'trend_draft' ? app(TrendAiConnection::class)->model($provider, $row?->model) : $row?->model),
            };
            $provider = self::providerForModel($model) ?? $provider;
            if (! is_string($model) || ! $this->compatible($feature, $provider, $model)) throw ValidationException::withMessages(['primary_model' => 'Choose a compatible approved primary model.']);
            if ((isset(AiFeatureCatalog::FEATURES[$feature]) || $feature === 'resume_extract') && ! self::price($model)) throw ValidationException::withMessages(['primary_model' => 'Publish the approved model price before assigning it.']);
            $slot = self::slot($feature, $provider);
            $primary = $data['primary_credential_id'] ?? null;
            if ($provider !== $previousProvider && $primary === null && ! filled(app(AiRuntimeSettings::class)->credential($slot))) {
                throw ValidationException::withMessages(['primary_credential_id' => 'Connect an active credential for the selected provider before switching.']);
            }
            $backup = $data['strategy'] === 'priority_failover' ? ($data['backup_credential_id'] ?? null) : null;
            $backupModel = $backup ? (($data['backup_model'] ?? null) ?: $model) : null;
            if ($feature === 'resume_extract' && $backup && $backupModel !== $model) throw ValidationException::withMessages(['backup_model' => 'Resume extraction failover must use the same model.']);
            if ($data['strategy'] === 'priority_failover' && ! $backup) throw ValidationException::withMessages(['backup_credential_id' => 'Select a distinct backup credential.']);
            $activeSlotId = DB::table('ai_workspace_slots')->where('slot', $slot)->value('credential_id');
            if ($backup && (int) ($primary ?? $activeSlotId) === (int) $backup) throw ValidationException::withMessages(['backup_credential_id' => 'Primary and backup credentials must be different.']);
            $ids = array_values(array_filter([$primary, $backup]));
            $keys = DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')->whereIn('c.id', $ids)->orderBy('c.id')->lockForUpdate()->get(['c.id', 'c.slot', 'c.enabled', 'c.health_code', 'p.adapter', 'p.status as provider_status'])->keyBy('id');
            foreach (['primary_credential_id' => $primary, 'backup_credential_id' => $backup] as $field => $id) {
                if (! $id) continue;
                $key = $keys->get($id);
                $candidateModel = $field === 'primary_credential_id' ? $model : $backupModel;
                if (! $key || ! $key->enabled || $key->provider_status !== 'Active' || $key->health_code !== 'OPERATION_VERIFIED' || ! in_array($key->slot, AiRuntimeSettings::explicitCredentialSlots(self::slot($feature, $key->adapter)), true) || ! $this->compatible($feature, $key->adapter, $candidateModel) || ($field === 'primary_credential_id' && ($key->adapter !== $provider || ! in_array($key->slot, AiRuntimeSettings::explicitCredentialSlots($slot), true)))) {
                    throw ValidationException::withMessages([$field => 'Choose a tested, enabled credential on a compatible active provider.']);
                }
            }
            if ($backup && (isset(AiFeatureCatalog::FEATURES[$feature]) || $feature === 'resume_extract') && ! self::price($backupModel)) throw ValidationException::withMessages(['backup_model' => 'The backup model requires an approved price.']);
            $values = ['primary_credential_id' => $primary, 'backup_credential_id' => $backup, 'backup_model' => $backupModel, 'strategy' => $data['strategy']];
            if (array_key_exists('daily_usd', $data)) $values['daily_usd'] = AiFeatureCatalog::usesSharedCredits($feature) ? null : $data['daily_usd'];
            if ($feature === 'trend_draft') {
                // The selected text provider and route must change atomically. Research and cover
                // settings are independent and are deliberately not changed here.
                $trend = DB::table('career_trend_settings')->where('id', 1)->lockForUpdate()->first();
                abort_unless($trend, 422, 'Initialize Career Trends settings first.');
                $settings = json_decode($trend->settings, true, 512, JSON_THROW_ON_ERROR);
                if (($settings['ai_provider'] ?? 'openai') !== $provider) {
                    $access->authorize(\App\Models\User::findOrFail($actor), 'ai.manage_editorial');
                    $before = $settings['ai_provider'] ?? 'openai';
                    $settings['ai_provider'] = $provider;
                    DB::table('career_trend_settings')->where('id', 1)->update(['settings' => json_encode($settings, JSON_THROW_ON_ERROR), 'updated_at' => now()]);
                    $access->audit($actor, 'career_trends.provider.update', 'career_trend_settings', 1, ['ai_provider'=>$before], ['ai_provider'=>$provider], 'Career Trends text provider changed');
                }
                $values['primary_model'] = $provider === 'openai' ? null : $model;
            }
            if ($feature === 'resume_extract') {
                $values['primary_model'] = $model;
                foreach (['enabled' => 'enabled_override', 'request_daily_limit' => 'request_daily_limit', 'output_token_limit' => 'output_token_limit'] as $input => $column) {
                    if (array_key_exists($input, $data)) $values[$column] = $data[$input];
                }
            }
            if (isset(AiFeatureCatalog::FEATURES[$feature]) && (array_key_exists('enabled', $data) || in_array($feature, ['resume_analyze', 'resume_rewrite', 'interview_answer_review', AiFeatureCatalog::LESSON_ASSISTANT], true))) {
                if (! $row) throw ValidationException::withMessages(['primary_model' => 'Run the AI feature migrations first.']);
                $settings = $this->catalogSettings($row, $data);
                $this->assertPublishedPrompt($feature, $row, $settings);
                $valuesForAudit = $settings;
            }
            $settings = $valuesForAudit ?? [];
            if ($row && ($feature !== 'trend_draft' || $provider === 'openai') && $row->model !== $model) $settings['model'] = $model;
            if ($row) {
                $settings = array_filter($settings, fn ($value, $key) => ($value === null) !== ($row->{$key} === null) || $value != $row->{$key}, ARRAY_FILTER_USE_BOTH);
                if ($settings) DB::table('ai_features')->where('id', $row->id)->update([...$settings, 'updated_at' => now()]);
            }
            DB::table('ai_workspace_feature_routes')->upsert([['feature_code' => $feature, ...$values, 'created_at' => now(), 'updated_at' => now()]], ['feature_code'], [...array_keys($values), 'updated_at']);
            $access->audit($actor, 'feature.route.update', 'ai_features', $row?->id ?? 0, $row ? ['model' => $row->model] : null, [...$values, ...($valuesForAudit ?? []), 'model' => $model], 'AI routing updated: '.$feature);
        }, 3);
        $this->forget();
    }
}
