<?php

namespace App\Domain\AI\Providers;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\ProviderHttpFailure;
use Illuminate\Http\Client\ConnectionException;
use App\Domain\AI\Support\AiHttp;

/** Native Gemini structured-text adapter (legacy class name retained). */
final class GeminiTrendProvider implements AiProvider
{
    public function generate(string $model, string $instructions, array $context,
        array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
    {
        if (! $useExternalModeration && ($context['_ai_feature_code'] ?? null) !== \App\Domain\AI\Services\AiFeatureCatalog::LESSON_ASSISTANT) return $this->generateResponse($model, $instructions, $context, $schema, $maxOutputTokens);
        return app(ProviderSafety::class)->generateWithSafety($context, $schema,
            fn () => $this->generateResponse($model, $instructions, $context, $schema, $maxOutputTokens),
            fn ($instructions, $input, $schema, $limit) => $this->generateResponse($model, $instructions, $input, $schema, $limit, true));
    }

    private function generateResponse(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $safetyCall = false): array
    {
        $feature = (string) ($context['_ai_feature_code'] ?? '');
        if (! \App\Domain\AI\Services\AiFeatureRouting::supportsAdapter($feature, 'gemini')) {
            throw new AiFailure('FEATURE_UNAVAILABLE', 503);
        }
        unset($context['_ai_feature_code'], $context['_connection_diagnostic']);
        $key = app(\App\Domain\AI\Services\AiRuntimeSettings::class)->credential('gemini_api_key');
        if (! is_string($key) || trim($key) === '') {
            throw new AiFailure('PROVIDER_NOT_CONFIGURED', 503, retrySafe: true);
        }
        if (! preg_match('/^gemini-[a-zA-Z0-9.-]{1,70}$/D', $model)) {
            throw new AiFailure('MODEL_NOT_ALLOWLISTED', 503);
        }
        if ($feature === 'scenario_generate' && ! $safetyCall) unset($context['context']['editorial_brief']['workspace_template']);
        $message = json_encode($context, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        if (mb_strlen($message) > 100000) throw new AiFailure('MESSAGE_TOO_LONG', 422);
        try {
            $response = AiHttp::client(feature: $feature, operation: $safetyCall ? 'safety' : 'generation')->withHeaders(['x-goog-api-key' => $key])->acceptJson()->withoutRedirecting()
                ->connectTimeout(5)->timeout($safetyCall ? 10 : min(35, (int) config('pm-ai.timeout_seconds')))
                ->post('https://generativelanguage.googleapis.com/v1beta/models/'.rawurlencode($model).':generateContent', [
                    'systemInstruction' => ['parts' => [['text' => $instructions]]],
                    'contents' => [['role' => 'user', 'parts' => [['text' => $message]]]],
                    'generationConfig' => [
                        'responseMimeType' => 'application/json', 'responseJsonSchema' => $schema,
                        'maxOutputTokens' => $maxOutputTokens,
                    ],
                ]);
        } catch (ConnectionException $error) {
            throw ProviderHttpFailure::connection($error);
        }
        if (! $response->successful()) {
            if ($response->status() >= 500 || $response->status() === 408) throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503, details: ProviderHttpFailure::details($response));
            $reason = ProviderHttpFailure::errorCode((array) $response->json());
            throw new AiFailure(ProviderHttpFailure::code($response->status(), $reason), 503, retrySafe: in_array($response->status(), [401, 402, 403, 404, 429], true), details: ProviderHttpFailure::details($response));
        }
        $data = $response->json();
        $answer = collect(data_get($data, 'candidates.0.content.parts', []))
            ->reject(fn ($part) => ! is_array($part) || ($part['thought'] ?? false))
            ->pluck('text')->filter(fn ($text) => is_string($text))->implode('');
        $decoded = json_decode($answer, true);
        $in = data_get($data, 'usageMetadata.promptTokenCount');
        $out = data_get($data, 'usageMetadata.candidatesTokenCount');
        $thoughts = data_get($data, 'usageMetadata.thoughtsTokenCount', 0);
        $cached = data_get($data, 'usageMetadata.cachedContentTokenCount', 0);
        if (! is_int($in) || ! is_int($out) || ! is_int($thoughts) || ! is_int($cached) || $in < 0 || $out < 0 || $thoughts < 0 || $cached < 0 || $cached > $in) throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
        $metered = ['input_tokens' => $in, 'cached_tokens' => $cached, 'output_tokens' => $out + $thoughts];
        $reason = data_get($data, 'candidates.0.finishReason');
        if ($reason !== 'STOP') {
            $code = match ($reason) {
                'MAX_TOKENS' => $safetyCall && $feature === 'trend_draft' ? 'TREND_SAFETY_TRUNCATED' : 'OUTPUT_TRUNCATED',
                'SAFETY' => 'CONTENT_REJECTED',
                default => 'INCOMPLETE_AI_RESPONSE',
            };
            throw new AiFailure($code, 503, usage: $metered, details: ['reason'=>$reason, 'output_tokens'=>$out+$thoughts, 'output_limit'=>$maxOutputTokens]);
        }
        if (! is_array($decoded) || $in < 1 || $out < 1) throw new AiFailure('INVALID_AI_RESPONSE', 503, usage: $metered);

        return ['id' => (string) ($data['responseId'] ?? ''), 'model' => (string) ($data['modelVersion'] ?? $model),
            'result' => $decoded, 'input_tokens' => $in, 'cached_tokens' => $cached, 'output_tokens' => $out + $thoughts];
    }

}
