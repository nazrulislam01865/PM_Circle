<?php

namespace App\Domain\AI\Support;

/** Never send raw upstream error bodies or credentials to the browser. */
final class ProviderHttpFailure
{
    public static function errorCode(array $payload): ?string
    {
        $error = $payload['error'] ?? [];
        if (! is_array($error)) return null;
        foreach (is_array($error['details'] ?? null) ? $error['details'] : [] as $detail) {
            if (is_array($detail) && is_string($detail['reason'] ?? null)) return $detail['reason'];
        }
        foreach (['code', 'type', 'status'] as $field) {
            if (is_string($error[$field] ?? null)) return $error[$field];
        }
        return null;
    }

    public static function code(int $status, ?string $errorCode = null): string
    {
        $errorCode = strtolower((string) $errorCode);
        if (in_array($errorCode, ['api_key_invalid', 'invalid_api_key', 'authentication_error'], true)) return 'PROVIDER_AUTH_FAILED';
        if (in_array($errorCode, ['missing_scope', 'api_key_service_blocked', 'permission_denied', 'permission_error'], true)) return 'PROVIDER_PERMISSION_DENIED';
        if (in_array($errorCode, ['insufficient_quota', 'billing_hard_limit_reached', 'billing_not_active', 'quota_exhausted'], true) || $status === 402) return 'PROVIDER_QUOTA_EXHAUSTED';
        if ($errorCode === 'model_not_found') return 'PROVIDER_MODEL_NOT_FOUND';
        if ($errorCode === 'provider_unavailable') return 'PROVIDER_UNAVAILABLE';

        return match ($status) {
            400, 422 => 'PROVIDER_INVALID_REQUEST',
            401 => 'PROVIDER_AUTH_FAILED',
            403 => 'PROVIDER_PERMISSION_DENIED',
            404 => 'PROVIDER_RESOURCE_NOT_FOUND',
            429 => 'PROVIDER_RATE_LIMITED',
            default => $status >= 500 || $status === 408 ? 'PROVIDER_UNAVAILABLE' : 'PROVIDER_REJECTED',
        };
    }

    public static function moderationCode(int $status, ?string $errorCode = null): string
    {
        return match (self::code($status, $errorCode)) {
            'PROVIDER_QUOTA_EXHAUSTED' => 'PROVIDER_QUOTA_EXHAUSTED',
            'PROVIDER_PERMISSION_DENIED' => 'MODERATION_PERMISSION_DENIED',
            'PROVIDER_AUTH_FAILED' => 'MODERATION_AUTH_FAILED',
            'PROVIDER_RATE_LIMITED' => 'MODERATION_RATE_LIMITED',
            default => 'MODERATION_UNAVAILABLE',
        };
    }

    /** Only a configured alternate for non-quota, definitive routing failures is eligible. */
    public static function allowsFallback(AiFailure $failure): bool
    {
        return $failure->retrySafe && $failure->usage === null && in_array($failure->safeCode, [
            'PROVIDER_NOT_CONFIGURED', 'PROVIDER_AUTH_FAILED', 'PROVIDER_PERMISSION_DENIED', 'PROVIDER_MODEL_NOT_FOUND',
        ], true);
    }

    /** A definitive 429 is safe to defer only before any paid stage has succeeded. */
    public static function canDefer(AiFailure $failure): bool
    {
        return $failure->retrySafe && $failure->usage === null && in_array($failure->safeCode, [
            'PROVIDER_RATE_LIMITED', 'PROVIDER_UNAVAILABLE', 'MODERATION_RATE_LIMITED',
        ], true);
    }

    public static function details(\Illuminate\Http\Client\Response $response): array
    {
        $retry = (string) $response->header('Retry-After');
        $id = $response->header('x-request-id') ?: $response->header('request-id');
        return [
            'http_status' => $response->status(),
            ...($retry !== '' ? ['retry_after_seconds' => AiHttp::retrySeconds($retry, now()->timestamp)] : []),
            ...($response->header('X-PM-AI-Cooldown') === '1' ? ['locally_blocked' => true] : []),
            ...(preg_match('/^[A-Za-z0-9_-]{1,120}$/D', (string) $id) ? ['provider_request_id' => $id] : []),
        ];
    }
}
