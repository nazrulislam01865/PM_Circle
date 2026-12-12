<?php

namespace App\Domain\DailyChallenge\Services;

use App\Domain\AI\Providers\NanoCourseSafety;
use App\Domain\AI\Providers\ProviderSafety;
use App\Domain\AI\Providers\GeminiTrendProvider;
use App\Domain\AI\Providers\AnthropicMessagesProvider;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Services\AiDirectUsage;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiProviderRegistry;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Budgeted diagnostic through the selected Daily Challenge model and credential. */
final class DailyChallengeModerationProbe
{
    public function check(string $feature = 'scenario_generate'): array
    {
        $routing = app(AiFeatureRouting::class);
        $model = DB::table('ai_features')->where('code', $feature)->value('model');
        $provider = AiFeatureRouting::primaryProvider($feature, $model);
        $slot = AiFeatureRouting::slot($feature, $provider);
        $key = $routing->primarySecret($feature, $slot);
        $credential = $routing->primaryAccounting($feature, $slot);
        if (! filled($key) || ! $credential) return $this->result(false, null, 'DAILY_CHALLENGE_KEY_MISSING');
        $lock = Cache::lock('pm:ai-credential-diagnostic:'.hash('sha256', $credential['ref']), 90);
        if (! $lock->get()) return $this->result(false, null, 'TEST_PENDING');
        try {
            if (DB::table('ai_requests')->where('subject_type', 'workspace_credential_test')
                ->where('credential_ref', $credential['ref'])->whereIn('status', ['running', 'provider_status_unknown'])->exists()) {
                return $this->result(false, null, 'PROVIDER_STATUS_UNKNOWN');
            }
            return $this->probe($feature, $key, $credential, $model, $provider, $slot);
        } finally {
            $lock->release();
        }
    }

    private function probe(string $feature, #[\SensitiveParameter] string $key, array $credential, ?string $model, string $provider, string $slot): array
    {
        if (! is_string($model) || ! app(AiFeatureRouting::class)->compatible($feature, $provider, $model)) return $this->result(false, null, 'MODEL_NOT_ALLOWLISTED');
        $price = AiFeatureRouting::price($model);
        if (! $price) return $this->result(false, null, 'MODEL_PRICE_NOT_APPROVED');
        $meter = app(AiDirectUsage::class);
        $id = null;
        try {
            $limit = AiProviderRegistry::isCompatibleChat($provider) ? AiProviderRegistry::chatProfile($provider, $model)['safety_output_tokens'] : ProviderSafety::MAX_OUTPUT_TOKENS;
            $id = $meter->begin($feature, $model, $price,
                max(0.000001, (1600 * (float) $price['input'] + $limit * (float) $price['output']) / 1000000 * 1.2),
                $credential, provider: $provider, subjectType: 'workspace_credential_test');
            if ($provider === 'openai') {
                $usage = app(NanoCourseSafety::class)->check(AiHttp::client(feature: $feature, operation: 'diagnostic', requestId: $id)->withToken($key)->acceptJson()->withoutRedirecting()->connectTimeout(4)->timeout(15), 'A safe educational project management scenario.', 'diagnostic input', $model);
            } else {
                if (! app(AiFeatureRouting::class)->selectPrimary($feature, $slot)) throw new AiFailure('PROVIDER_NOT_CONFIGURED', 503);
                $adapter = \App\Domain\AI\Services\AiProviderRegistry::resolve($provider, app(\App\Domain\AI\Contracts\AiProvider::class));
                $usage = $adapter->generate($model, ProviderSafety::INSTRUCTIONS, ['_ai_feature_code'=>$feature, 'message'=>'A safe educational project management scenario.'], ProviderSafety::SCHEMA, $limit, false);
                if (($usage['result']['allowed'] ?? null) !== true) throw new AiFailure('MODERATION_UNAVAILABLE', 503, usage: array_intersect_key($usage, array_flip(['input_tokens','output_tokens','cached_tokens'])));
            }
            $meter->settle($id, $usage['input_tokens'], $usage['output_tokens'], $usage['cached_tokens']);
            return $this->result(true, 200, 'MODERATION_AVAILABLE');
        } catch (AiFailure $failure) {
            if ($id !== null) {
                if ($failure->safeCode === 'PROVIDER_STATUS_UNKNOWN') $meter->unknown($id);
                elseif ($failure->usage !== null) $meter->settle($id, $failure->usage['input_tokens'], $failure->usage['output_tokens'], $failure->usage['cached_tokens'], $failure->safeCode);
                else $meter->reject($id, $failure->safeCode);
            }
            return $this->result(false, null, $failure->safeCode);
        } catch (Throwable) {
            if ($id !== null) $meter->unknown($id);
            return $this->result(false, null, 'PROVIDER_STATUS_UNKNOWN');
        } finally {
            app(AiRuntimeSettings::class)->clearCredentialSelection($slot);
        }
    }

    private function result(bool $ok, ?int $status, string $code): array
    {
        return ['ok' => $ok, 'http_status' => $status, 'request_id' => null, 'code' => $code];
    }
}
