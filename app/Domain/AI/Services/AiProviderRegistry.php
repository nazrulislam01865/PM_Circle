<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Providers\CompatibleChatProvider;
use App\Domain\AI\Support\AiFailure;

/** Trusted transport catalogue. DB profiles decide availability; models and keys are independently managed. */
final class AiProviderRegistry
{
    public static function definitions(): array
    {
        $native = config('pm-ai-providers.native', []);
        $definitions = $native;
        foreach (config('pm-ai-providers.compatible', []) as $code => $entry) {
            if (! is_string($code) || ! preg_match('/^[a-z][a-z0-9_]{0,23}$/D', $code) || isset($native[$code]) || ! is_array($entry)) {
                throw new \InvalidArgumentException('Invalid compatible AI provider identifier.');
            }
            $url = $entry['endpoint'] ?? null;
            $parts = is_string($url) ? parse_url($url) : false;
            if (! is_array($parts) || ($parts['scheme'] ?? null) !== 'https' || ! isset($parts['host']) || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment']) || (isset($parts['port']) && $parts['port'] !== 443) || ! str_ends_with($parts['path'] ?? '', '/chat/completions') || ! preg_match('/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/Di', $parts['host'])) {
                throw new \InvalidArgumentException('Compatible AI providers require a trusted HTTPS Chat Completions endpoint.');
            }
            $label = $entry['label'] ?? null;
            if (! is_string($label) || trim($label) === '' || strlen($label) > 100) throw new \InvalidArgumentException('Invalid AI provider label.');
            $definitions[$code] = ['label' => $label, 'class' => CompatibleChatProvider::class, 'slot' => $code.'_api_key', 'capabilities' => ['Text generation'], 'endpoint' => $url, 'options' => $entry['options'] ?? [], 'profile' => $entry['profile'] ?? [], 'models' => $entry['models'] ?? []];
        }
        return $definitions;
    }

    /** Configuration is trusted deployment data, not request-supplied parameters. */
    public static function chatProfile(string $code, string $model): array
    {
        $entry = self::definition($code);
        if (($entry['class'] ?? null) !== CompatibleChatProvider::class) throw new AiFailure('PROVIDER_NOT_CONFIGURED', 503);
        $base = $entry['profile'];
        $models = $entry['models'];
        if (! is_array($base) || ! is_array($models) || ! is_array($models[$model] ?? [])) {
            throw new AiFailure('MODEL_CAPABILITY_INVALID', 503);
        }
        $profile = array_replace([
            'output_format' => 'json_schema', 'token_parameter' => 'max_tokens',
            'reasoning' => null, 'diagnostic_output_tokens' => 512, 'safety_output_tokens' => 512,
            'safety_timeout_seconds' => 10, 'generation_timeout_seconds' => null, 'diagnostic_timeout_seconds' => 25,
        ], $base, $models[$model] ?? []);
        if (! in_array($profile['output_format'], ['json_schema', 'json_object'], true)
            || ! in_array($profile['token_parameter'], ['max_tokens', 'max_completion_tokens'], true)) {
            throw new AiFailure('MODEL_CAPABILITY_INVALID', 503);
        }
        foreach (['diagnostic_output_tokens', 'safety_output_tokens'] as $key) {
            if (! is_int($profile[$key]) || $profile[$key] < 512 || $profile[$key] > 4096) {
                throw new AiFailure('MODEL_CAPABILITY_INVALID', 503);
            }
        }
        // Keep two safety calls plus generation within the existing 65-second minimum job timeout.
        foreach (['safety_timeout_seconds' => [5, 12], 'generation_timeout_seconds' => [8, 35], 'diagnostic_timeout_seconds' => [8, 35]] as $key => [$min, $max]) {
            if ($key === 'generation_timeout_seconds' && $profile[$key] === null) continue;
            if (! is_int($profile[$key]) || $profile[$key] < $min || $profile[$key] > $max) throw new AiFailure('MODEL_CAPABILITY_INVALID', 503);
        }
        $reasoning = $profile['reasoning'];
        if ($reasoning !== null && (! is_array($reasoning) || $reasoning === []
            || array_diff(array_keys($reasoning), ['enabled', 'effort'])
            || (array_key_exists('enabled', $reasoning) && ! is_bool($reasoning['enabled']))
            || (array_key_exists('effort', $reasoning) && ! in_array($reasoning['effort'], ['none', 'minimal', 'low', 'medium', 'high', 'xhigh'], true)))) {
            throw new AiFailure('MODEL_CAPABILITY_INVALID', 503);
        }
        return $profile;
    }

    /** Invalidates saved diagnostic results and queued routes if trusted transport settings change. */
    public static function chatFingerprint(string $code, ?string $model): ?string
    {
        $entry = self::definition($code);
        if (($entry['class'] ?? null) !== CompatibleChatProvider::class || $model === null) return null;
        // Fingerprint raw configuration even if invalid so settings pages still load and show a useful error.
        return hash('sha256', json_encode(['capabilities-v1', $entry['endpoint'], $entry['options'], $entry['profile'],
            is_array($entry['models']) ? ($entry['models'][$model] ?? []) : $entry['models']], JSON_THROW_ON_ERROR));
    }

    public static function labels(): array { return array_map(fn ($entry) => $entry['label'], self::definitions()); }
    public static function capabilities(string $code): array { return self::definition($code)['capabilities'] ?? []; }
    public static function codes(): array { return array_keys(self::definitions()); }
    public static function definition(string $code): ?array { return self::definitions()[$code] ?? null; }
    public static function isCompatibleChat(string $code): bool { return (self::definition($code)['class'] ?? null) === CompatibleChatProvider::class; }
    public static function slot(string $code): ?string { return self::definition($code)['slot'] ?? null; }

    /** Legacy identifiers are resolved only for models without an explicit registry association. */
    public static function legacyModelProvider(?string $model): ?string
    {
        if (! is_string($model)) return null;
        foreach (config('pm-ai-providers.native', []) as $code => $entry) {
            if (preg_match($entry['model_pattern'], $model)) return $code;
        }
        return in_array($model, ['omni-moderation-latest', 'chatgpt-image-latest'], true) || str_starts_with($model, 'text-embedding-') ? 'openai' : null;
    }

    public static function validModel(string $code, string $model): bool
    {
        $entry = self::definition($code);
        if (! $entry) return false;
        if (self::isCompatibleChat($code)) return (bool) preg_match('~^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,79}$~D', $model);
        return self::legacyModelProvider($model) === $code;
    }

    public static function resolve(string $code, AiProvider $default, ?int $safetyOutputTokens = null): AiProvider
    {
        $entry = self::definition($code);
        if (! $entry) throw new AiFailure('PROVIDER_NOT_CONFIGURED', 503);
        // Keep the existing interface binding (including test fakes) for the native OpenAI path.
        if ($code === 'openai') return $default;
        return self::isCompatibleChat($code) ? new CompatibleChatProvider($code, $safetyOutputTokens) : app($entry['class']);
    }

    public static function forHost(string $host): string
    {
        foreach (self::definitions() as $code => $entry) {
            if (isset($entry['endpoint']) && strtolower((string) parse_url($entry['endpoint'], PHP_URL_HOST)) === strtolower($host)) return $code;
        }
        return match (strtolower($host)) {'api.openai.com' => 'openai', 'api.anthropic.com' => 'anthropic', 'generativelanguage.googleapis.com' => 'gemini', default => 'other'};
    }
}
