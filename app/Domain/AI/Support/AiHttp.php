<?php

namespace App\Domain\AI\Support;

use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Response;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Psr\Http\Message\RequestInterface;
use Psr\Http\Message\ResponseInterface;
use Throwable;

/** Shared, non-billable admission for every physical AI HTTP operation. */
final class AiHttp
{
    private static ?int $requestId = null;
    private static bool $diagnostic = false;

    private static bool $recheckModel = false;

    /** Scope correlation to one synchronous provider execution, including its safety calls. */
    public static function forRequest(int $id, bool $diagnostic, callable $execute, bool $recheckModel = false): mixed
    {
        $previous = [self::$requestId, self::$diagnostic, self::$recheckModel];
        self::$requestId = $id;
        self::$diagnostic = $diagnostic;
        self::$recheckModel = $diagnostic && $recheckModel;
        try {
            return $execute();
        } finally {
            [self::$requestId, self::$diagnostic, self::$recheckModel] = $previous;
        }
    }

    public static function client(bool $verification = false, ?string $feature = null, string $operation = 'generation', ?int $requestId = null): PendingRequest
    {
        return Http::withMiddleware(self::middleware($verification, $feature, $operation, $requestId))->withoutRedirecting();
    }

    public static function middleware(bool $verification = false, ?string $feature = null, string $operation = 'generation', ?int $requestId = null): callable
    {
        $requestId ??= self::$requestId;
        if ($verification || self::$diagnostic) $operation = 'diagnostic';
        $recheckModel = self::$recheckModel;
        return static fn (callable $next): callable => static function (RequestInterface $request, array $options) use ($next, $verification, $recheckModel, $feature, $operation, $requestId) {
            $secret = $request->getHeaderLine('Authorization') ?: ($request->getHeaderLine('x-goog-api-key') ?: $request->getHeaderLine('x-api-key'));
            if ($secret === '') {
                // All supported AI adapters authenticate before reaching this transport.
                return Create::promiseFor(self::blocked(['code' => 'invalid_api_key', 'status' => 401]));
            }
            $secret = preg_replace('/^Bearer\s+/i', '', $secret);
            $base = self::credentialKey($request->getUri()->getHost(), $secret);
            $path = $request->getUri()->getPath();
            $model = self::model($request);
            $keys = self::scopeKeys($base, $path, $model);
            // A deliberate course-operation test may recheck an expired model-only
            // rejection. Never open a credential-wide auth, quota or endpoint block.
            $canRecover = static fn (string $key, array $state): bool => $verification
                || ($recheckModel && $key === $keys[2] && ($state['code'] ?? null) === 'model_not_found');
            $now = now()->timestamp;
            try {
                $states = Cache::many($keys);
                $recover = [];
                foreach ($keys as $key) {
                    $state = $states[$key] ?? null;
                    if (! is_array($state)) continue;
                    $permanent = (bool) ($state['permanent'] ?? false);
                    $active = (int) ($state['until'] ?? 0) > $now;
                    if ($active || ($permanent && ! $canRecover($key, $state))) {
                        return Create::promiseFor(self::blocked($state, $now));
                    }
                    if ($permanent) $recover[$key] = $state;
                }
                $capacity = self::capacity($base, $options);
                if ($capacity === null) {
                    return Create::promiseFor(self::blocked(['code' => 'rate_limit_exceeded', 'status' => 429, 'until' => $now + 30], $now, 'capacity'));
                }
                // Recheck after taking capacity: another worker may have just opened a block.
                $states = Cache::many($keys);
                foreach ($keys as $key) {
                    $state = $states[$key] ?? null;
                    if (! is_array($state)) continue;
                    if ((int) ($state['until'] ?? 0) > $now || (! empty($state['permanent']) && (! $canRecover($key, $state) || ($recover[$key] ?? null) !== $state))) {
                        self::release($capacity);
                        return Create::promiseFor(self::blocked($state, $now));
                    }
                }
            } catch (Throwable) {
                if (isset($capacity)) self::release($capacity);
                // A failed admission store must not send unmetered/uncontrolled requests.
                return Create::promiseFor(self::blocked(['code' => 'rate_limit_exceeded', 'status' => 429, 'until' => $now + 30], $now, 'admission_store'));
            }

            $started = hrtime(true);
            // Only explicitly identified adapter operations are observed. No request body, key or URL is stored.
            $observe = static function (?ResponseInterface $response) use ($feature, $operation, $requestId, $model, $request, $started): void {
                if ($feature !== null) AiProviderCallMetrics::record($feature, $operation, $requestId, $model, $request->getUri()->getHost(), $started, $response);
            };
            try {
                return $next($request, $options)->then(
                    static function (ResponseInterface $response) use ($base, $path, $model, $recover, $capacity, $request, $observe): ResponseInterface {
                        try {
                            self::record($response, $base, $path, $model, $recover, $request->getUri()->getHost());
                        } catch (Throwable) {
                            // Preserve the definitive upstream response even if cache/logging fails.
                            try { Log::warning('AI provider admission state could not be stored'); } catch (Throwable) {}
                        } finally {
                            self::release($capacity);
                        }
                        $observe($response);
                        return $response;
                    },
                    static function ($reason) use ($capacity, $base, $path, $model, $request, $observe) {
                        // Protect subsequent calls during a transport outage; the original
                        // rejection remains unknown and its reservation is not refunded.
                        try { self::record(new Response(503), $base, $path, $model, [], $request->getUri()->getHost()); } catch (Throwable) {}
                        finally { self::release($capacity); }
                        $observe(null);
                        // Transport timeouts remain ambiguous; never turn them into safe retries.
                        return Create::rejectionFor($reason);
                    }
                );
            } catch (Throwable $failure) {
                self::release($capacity);
                $observe(null);
                throw $failure;
            }
        };
    }

    public static function endpoint(string $provider, ?string $model, string $operation = '/responses'): string
    {
        if (\App\Domain\AI\Services\AiProviderRegistry::isCompatibleChat($provider)) return \App\Domain\AI\Services\AiProviderRegistry::definition($provider)['endpoint'];
        return match ($provider) {
            'gemini' => 'https://generativelanguage.googleapis.com/v1beta/models/'.rawurlencode((string) $model).':generateContent',
            'anthropic' => 'https://api.anthropic.com/v1/messages',
            'openai' => rtrim((string) config('pm-ai.endpoint'), '/').$operation,
            default => throw new AiFailure('PROVIDER_NOT_CONFIGURED', 503),
        };
    }

    /** Cache-only status lookup; never sends a diagnostic request. */
    public static function status(string $endpoint, #[\SensitiveParameter] ?string $secret, ?string $model = null): ?array
    {
        if (! $secret) return null;
        $host = parse_url($endpoint, PHP_URL_HOST);
        if (! is_string($host)) return null;
        $keys = self::scopeKeys(self::credentialKey($host, $secret), (string) parse_url($endpoint, PHP_URL_PATH), $model);
        try {
            $states = Cache::many($keys);
            foreach ($keys as $key) {
                $state = $states[$key] ?? null;
                if (! is_array($state) || (empty($state['permanent']) && (int) ($state['until'] ?? 0) <= now()->timestamp)) continue;
                $until = (int) ($state['until'] ?? 0);
                return [
                    'code' => ProviderHttpFailure::code((int) ($state['status'] ?? 429), $state['code'] ?? null),
                    'retry_at' => $until > now()->timestamp ? gmdate('c', $until) : null,
                    'remediation_required' => (bool) ($state['permanent'] ?? false),
                ];
            }
        } catch (Throwable) { /* Saved health remains available when the admission store is unavailable. */ }
        return null;
    }

    private static function credentialKey(string $host, #[\SensitiveParameter] string $secret): string
    {
        // Same secret on the same provider shares capacity and quota across all features.
        // No inference that differently named keys share an organization/project limit.
        return 'pm:ai-http-cooldown:v1:'.hash_hmac('sha256', strtolower($host).'|'.$secret, (string) config('app.key'));
    }

    private static function scopeKeys(string $base, string $path, ?string $model): array
    {
        return [$base, $base.':endpoint:'.hash('sha256', $path), $base.':model:'.hash('sha256', $path.'|'.($model ?? ''))];
    }

    private static function model(RequestInterface $request): ?string
    {
        if (preg_match('~/models/([^/:]+):~', $request->getUri()->getPath(), $match)) return rawurldecode($match[1]);
        $body = $request->getBody();
        if (! $body->isSeekable()) return null;
        $position = $body->tell();
        $body->rewind();
        $data = json_decode($body->getContents(), true);
        $body->seek($position);
        return is_string($data['model'] ?? null) ? $data['model'] : null;
    }

    private static function capacity(string $key, array $options): ?Lock
    {
        // Locks are shared by web and queue workers and never sleep while waiting for capacity.
        $limit = max(1, (int) config('pm-ai.provider_max_concurrent', 3));
        $timeout = (int) ceil((float) ($options['timeout'] ?? 0));
        $lease = max(120, $timeout + 30);
        for ($slot = 0; $slot < $limit; $slot++) {
            $lock = Cache::lock($key.':capacity:'.$slot, $lease);
            if ($lock->get()) return $lock;
        }
        return null;
    }

    private static function release(Lock $lock): void
    {
        try { $lock->release(); } catch (Throwable) { /* TTL is the crash recovery boundary. */ }
    }

    private static function blocked(array $state, ?int $now = null, string $reason = 'cooldown'): Response
    {
        $now ??= now()->timestamp;
        $remaining = max(0, (int) ($state['until'] ?? 0) - $now);
        return new Response((int) ($state['status'] ?? 429), [
            'Content-Type' => 'application/json',
            'X-PM-AI-Cooldown' => '1',
            'X-PM-AI-Admission-Reason' => $reason,
            ...($remaining > 0 ? ['Retry-After' => (string) $remaining] : []),
        ], json_encode(['error' => ['code' => $state['code']]], JSON_THROW_ON_ERROR));
    }

    private static function record(ResponseInterface $response, string $base, string $path, ?string $model, array $recover, string $host): void
    {
        $status = $response->getStatusCode();
        if ($status >= 200 && $status < 300) {
            // Only an explicit verified transport response may clear a permanent block.
            // Compare with the observed state so a concurrent rejection is never erased.
            foreach ($recover as $key => $observed) {
                Cache::lock($key.':lock', 5)->block(2, static function () use ($key, $observed): void {
                    if (Cache::get($key) === $observed) Cache::forget($key);
                });
            }
            return;
        }
        if ($status < 400) return;
        $stream = $response->getBody();
        $payload = [];
        if ($stream->isSeekable()) {
            $position = $stream->tell();
            $stream->rewind();
            $decoded = json_decode($stream->read(65536), true);
            $payload = is_array($decoded) ? $decoded : [];
            $stream->seek($position);
        }
        $error = ProviderHttpFailure::errorCode($payload);
        $classification = ProviderHttpFailure::code($status, $error);
        [$global, $endpoint, $modelScope] = self::scopeKeys($base, $path, $model);
        [$key, $code, $blockedStatus, $permanent] = match ($classification) {
            'PROVIDER_QUOTA_EXHAUSTED' => [$global, ProviderHttpFailure::isQuotaCode($error) ? strtolower($error) : 'insufficient_quota', 429, true],
            'PROVIDER_AUTH_FAILED' => [$global, 'invalid_api_key', 401, true],
            'PROVIDER_PERMISSION_DENIED' => [$error === 'missing_scope' ? $endpoint : $modelScope, 'missing_scope', 403, true],
            'PROVIDER_MODEL_NOT_FOUND' => [$modelScope, 'model_not_found', 404, true],
            'PROVIDER_RESOURCE_NOT_FOUND' => [$modelScope, 'resource_not_found', 404, true],
            'PROVIDER_RATE_LIMITED' => [$global, 'rate_limit_exceeded', 429, false],
            // The original 5xx/408 remains an unknown outcome. Later locally rejected calls are safe to defer.
            'PROVIDER_UNAVAILABLE' => [$global, 'provider_unavailable', 429, false],
            default => [null, null, null, false],
        };
        // A malformed individual request must not block unrelated valid requests.
        if ($key === null) return;
        $now = now()->timestamp;
        $seconds = self::retrySeconds($response->getHeaderLine('Retry-After'), $now, $classification === 'PROVIDER_QUOTA_EXHAUSTED');
        $requestId = $response->getHeaderLine('x-request-id') ?: $response->getHeaderLine('request-id');
        Cache::lock($key.':lock', 5)->block(2, static function () use ($key, $now, $seconds, $code, $blockedStatus, $permanent, $requestId, $status, $host): void {
            $previous = Cache::get($key);
            $until = max($now + $seconds, (int) ($previous['until'] ?? 0));
            $wasPermanent = ! empty($previous['permanent']);
            // Temporary errors must not downgrade a permanent billing/auth block.
            $state = [
                'until' => $until, 'code' => $wasPermanent && ! $permanent ? $previous['code'] : $code,
                'status' => $wasPermanent && ! $permanent ? $previous['status'] : $blockedStatus,
                'permanent' => $permanent || $wasPermanent,
            ];
            if ($state['permanent']) Cache::forever($key, $state);
            else Cache::put($key, $state, max(1, $until - $now));
            if (! is_array($previous) || ($previous['until'] ?? 0) <= $now) {
                Log::warning('AI provider admission blocked', [
                    'host' => $host, 'http_status' => $status, 'code' => $state['code'],
                    'retry_at' => gmdate('c', $until), 'remediation_required' => $state['permanent'],
                    'provider_request_id' => preg_match('/^[A-Za-z0-9_-]{1,128}$/D', $requestId) ? $requestId : null,
                ]);
            }
        });
    }

    public static function retrySeconds(string $header, int $now, bool $quota = false): int
    {
        $header = trim($header);
        $default = $quota ? 300 : 60;
        if ($header === '') return $default;
        $date = ctype_digit($header) ? false : strtotime($header);
        $seconds = ctype_digit($header) ? (int) $header : ($date === false ? $default : $date - $now);
        return min(PHP_INT_MAX - $now, max(1, $seconds, $quota ? $default : 1));
    }
}
