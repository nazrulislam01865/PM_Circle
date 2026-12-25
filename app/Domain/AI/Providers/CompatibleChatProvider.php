<?php

namespace App\Domain\AI\Providers;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiProviderRegistry;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use App\Domain\AI\Support\ProviderHttpFailure;
use Illuminate\Http\Client\ConnectionException;

/** Structured Chat Completions transport shared by approved compatible providers. */
final class CompatibleChatProvider implements AiProvider
{
    public function __construct(private readonly string $provider, private readonly ?int $safetyOutputTokens = null) {}

    public static function body(string $provider, string $model, string $instructions, string $input, array $schema, int $limit): array
    {
        $options = AiProviderRegistry::definition($provider)['options'] ?? [];
        // Transport options cannot replace the prompt, model, schema or enable tools/streaming.
        $options = array_intersect_key(is_array($options) ? $options : [], array_flip(['provider']));
        $profile = AiProviderRegistry::chatProfile($provider, $model);
        $format = ['type' => $profile['output_format']];
        if ($profile['output_format'] === 'json_schema') {
            $format['json_schema'] = ['name' => 'pmwaypoint_answer', 'strict' => true, 'schema' => $schema];
        } else {
            // JSON mode guarantees only an object, not its fields. Supply the exact server schema as instructions.
            $instructions .= "\nReturn exactly one JSON object, without Markdown. Follow this required JSON schema (including enums, required fields and types): "
                .json_encode($schema, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        }
        return [...$options, 'model' => $model, 'messages' => [['role' => 'system', 'content' => $instructions], ['role' => 'user', 'content' => $input]],
            $profile['token_parameter'] => $limit, 'stream' => false, 'response_format' => $format,
            ...($profile['reasoning'] === null ? [] : ['reasoning' => $profile['reasoning']])];
    }

    /** Return only verified nonnegative usage. Unexpected cache-write billing is not guessed. */
    public static function usage(array $data): ?array
    {
        $u = $data['usage'] ?? [];
        $in = $u['prompt_tokens'] ?? null; $out = $u['completion_tokens'] ?? null;
        $cached = $u['prompt_tokens_details']['cached_tokens'] ?? 0;
        if (! is_int($in) || ! is_int($out) || ! is_int($cached) || $in < 0 || $out < 0 || $cached < 0 || $cached > $in) return null;
        // The existing price ledger has no cache-write pricing dimension. Fail closed on unexpected paid writes.
        if (($u['prompt_tokens_details']['cache_write_tokens'] ?? 0) > 0) return null;
        return ['input_tokens' => $in, 'output_tokens' => $out, 'cached_tokens' => $cached];
    }

    /** Validate the exact supported schema subset locally, even in JSON Object mode. */
    public static function matchesSchema(mixed $value, array $schema, int $depth = 0): bool
    {
        if ($depth > 12) return false;
        if (isset($schema['enum']) && ! in_array($value, $schema['enum'], true)) return false;
        if (isset($schema['anyOf']) && is_array($schema['anyOf'])) {
            foreach ($schema['anyOf'] as $branch) {
                if (self::matchesSchema($value, $branch, $depth + 1)) return true;
            }
            return false;
        }
        foreach ((array) ($schema['type'] ?? []) as $type) {
            if ($type === 'null' && $value === null) return true;
            if ($type === 'boolean' && is_bool($value)) return true;
            if ($type === 'integer' && is_int($value)) return true;
            if ($type === 'number' && (is_int($value) || is_float($value))) return true;
            if ($type === 'string' && is_string($value)) return true;
            if ($type === 'array' && is_array($value) && array_is_list($value) && count($value) <= 40) {
                foreach ($value as $item) if (! self::matchesSchema($item, $schema['items'], $depth + 1)) return false;
                return true;
            }
            if ($type === 'object' && $value instanceof \stdClass) {
                $fields = get_object_vars($value);
                $properties = $schema['properties'] ?? [];
                if (array_diff($schema['required'] ?? [], array_keys($fields))) return false;
                if (($schema['additionalProperties'] ?? true) === false && array_diff_key($fields, $properties)) return false;
                foreach ($fields as $key => $item) {
                    if (isset($properties[$key]) && ! self::matchesSchema($item, $properties[$key], $depth + 1)) return false;
                }
                return true;
            }
        }
        return false;
    }

    /** Parse only completed responses; known usage is retained on every validation failure. */
    public static function decodeResult(array $data, array $schema, bool $safety = false): array
    {
        $usage = self::usage($data);
        if (! $usage) throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
        $choice = $data['choices'][0] ?? [];
        $finish = $choice['finish_reason'] ?? null;
        if ($finish === 'length') throw new AiFailure($safety ? 'MODERATION_OUTPUT_TRUNCATED' : 'OUTPUT_TRUNCATED', 503, usage: $usage, details: ['reason' => 'max_output_tokens']);
        if ($finish === 'content_filter' || ! empty($choice['message']['refusal'])) throw new AiFailure('CONTENT_REJECTED', 422, usage: $usage, details: ['reason' => 'content_filter']);
        $text = $choice['message']['content'] ?? null;
        $object = is_string($text) ? json_decode($text, false) : null;
        if ($finish !== 'stop' || ! $object instanceof \stdClass || ! self::matchesSchema($object, $schema) || $usage['input_tokens'] < 1 || $usage['output_tokens'] < 1) {
            throw new AiFailure($safety ? 'MODERATION_INVALID_RESPONSE' : 'INVALID_AI_RESPONSE', 503, usage: $usage);
        }
        return [...$usage, 'result' => json_decode($text, true, 512, JSON_THROW_ON_ERROR)];
    }

    public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
    {
        if (! $useExternalModeration && ($context['_ai_feature_code'] ?? null) !== \App\Domain\AI\Services\AiFeatureCatalog::LESSON_ASSISTANT) return $this->response($model, $instructions, $context, $schema, $maxOutputTokens);
        return app(ProviderSafety::class)->generateWithSafety($context, $schema,
            fn () => $this->response($model, $instructions, $context, $schema, $maxOutputTokens),
            fn ($instructions, $input, $schema, $limit) => $this->response($model, $instructions, $input, $schema, max($limit, $this->safetyOutputTokens ?? 512), true));
    }

    private function response(string $model, string $instructions, array $context, array $schema, int $limit, bool $safety = false): array
    {
        $feature = (string) ($context['_ai_feature_code'] ?? '');
        if (! AiFeatureRouting::supportsAdapter($feature, $this->provider) || AiFeatureRouting::providerForModel($model) !== $this->provider) throw new AiFailure('FEATURE_UNAVAILABLE', 503);
        $slot = AiProviderRegistry::slot($this->provider);
        $key = $slot ? app(AiRuntimeSettings::class)->credential($slot) : null;
        if (! $key) throw new AiFailure('PROVIDER_NOT_CONFIGURED', 503, retrySafe: true);
        unset($context['_ai_feature_code'], $context['_connection_diagnostic']);
        if ($feature === 'scenario_generate' && ! $safety) unset($context['context']['editorial_brief']['workspace_template']);
        $input = json_encode($context, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        if (mb_strlen($input) > 100000) throw new AiFailure('MESSAGE_TOO_LONG', 422);
        $profile = AiProviderRegistry::chatProfile($this->provider, $model);
        $timeout = $safety ? $profile['safety_timeout_seconds'] : ($profile['generation_timeout_seconds'] ?? min(35, (int) config('pm-ai.timeout_seconds', 25)));
        try {
            $response = AiHttp::client(feature: $feature, operation: $safety ? 'safety' : 'generation')->withToken($key)->acceptJson()->withoutRedirecting()->connectTimeout(5)->timeout($timeout)->post(AiHttp::endpoint($this->provider, $model), self::body($this->provider, $model, $instructions, $input, $schema, $limit));
        } catch (ConnectionException $error) { throw ProviderHttpFailure::connection($error); }
        if (! $response->successful()) {
            if ($response->status() >= 500 || $response->status() === 408 || $response->status() < 400) throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503, details: ProviderHttpFailure::details($response));
            $code = ProviderHttpFailure::errorCode((array) $response->json());
            throw new AiFailure(ProviderHttpFailure::code($response->status(), $code), 503, retrySafe: in_array($response->status(), [401,402,403,404,429], true), details: ProviderHttpFailure::details($response));
        }
        $data = (array) $response->json();
        // Log only bounded model/request metadata, never prompts, raw responses, reasoning blobs or secrets.
        $actual = $data['model'] ?? null;
        if (is_string($actual) && $actual !== $model && preg_match('~^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,159}$~D', $actual)) {
            try {
                \Illuminate\Support\Facades\Log::info('AI compatible model resolved', ['provider' => $this->provider, 'requested_model' => $model, 'actual_model' => $actual, 'feature' => $feature, 'stage' => $safety ? 'safety' : 'generation']);
            } catch (\Throwable) { /* Observability cannot interrupt usage settlement. */ }
        }
        return ['id' => (string) ($data['id'] ?? ''), 'model' => (string) ($data['model'] ?? $model), ...self::decodeResult($data, $schema, $safety)];
    }
}
