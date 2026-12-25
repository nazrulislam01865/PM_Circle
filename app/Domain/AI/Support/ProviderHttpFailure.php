<?php

namespace App\Domain\AI\Support;

/** Never send raw upstream error bodies or credentials to the browser. */
final class ProviderHttpFailure
{
    private const QUOTA_CODES = [
        'insufficient_quota', 'billing_hard_limit_reached', 'billing_not_active', 'quota_exhausted',
        'credit_balance_exhausted', 'organization_spend_limit_exceeded', 'project_spend_limit_exceeded',
        'api_key_spend_limit_exceeded', 'organization_usage_limit_exceeded',
    ];

    public static function isQuotaCode(?string $code): bool
    {
        return in_array(strtolower((string) $code), self::QUOTA_CODES, true);
    }

    public static function errorCode(array $payload): ?string
    {
        $error = $payload['error'] ?? [];
        if (! is_array($error)) return null;
        // Prefer an explicit billing/quota reason over generic error categories.
        foreach (['code', 'type'] as $field) {
            if (is_string($error[$field] ?? null) && self::isQuotaCode($error[$field])) return $error[$field];
        }
        $step = $error['metadata']['failed_routing_step'] ?? null;
        if ($step === 'Filter by Parameters') return 'routing_parameters_unavailable';
        if ($step === 'Filter by Data Policy') return 'routing_privacy_unavailable';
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
        if (self::isQuotaCode($errorCode) || $status === 402) return 'PROVIDER_QUOTA_EXHAUSTED';
        if ($errorCode === 'routing_parameters_unavailable') return 'PROVIDER_PARAMETERS_UNAVAILABLE';
        if ($errorCode === 'routing_privacy_unavailable') return 'PROVIDER_PRIVACY_UNAVAILABLE';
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

    /** Diagnostic UI distinguishes local admission from an actual upstream rejection. */
    public static function diagnosticCode(int $status, ?string $errorCode, ?string $localReason = null): string
    {
        $code = self::code($status, $errorCode);
        if ($code !== 'PROVIDER_RATE_LIMITED') return $code;

        return match ($localReason) {
            'capacity' => 'LOCAL_AI_CAPACITY_BUSY',
            'admission_store' => 'LOCAL_AI_ADMISSION_UNAVAILABLE',
            'cooldown' => 'PROVIDER_COOLDOWN_ACTIVE',
            default => $code,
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

    /**
     * The connection was never established, so the provider cannot have received or charged the request.
     * Every other transport failure (such as a timeout while waiting for the reply) stays unknown.
     */
    public static function neverSent(\Illuminate\Http\Client\ConnectionException $error): bool
    {
        return $error->getPrevious() instanceof \GuzzleHttp\Exception\ConnectException;
    }

    public static function connection(\Illuminate\Http\Client\ConnectionException $error, array $details = []): AiFailure
    {
        return self::neverSent($error)
            ? new AiFailure('PROVIDER_UNAVAILABLE', 503, details: [...$details, 'cause' => 'CONNECTION_NOT_ESTABLISHED'])
            : new AiFailure('PROVIDER_STATUS_UNKNOWN', 503, details: $details);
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
