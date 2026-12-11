<?php

namespace App\Domain\AI\Support;

use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Response;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Psr\Http\Message\RequestInterface;
use Psr\Http\Message\ResponseInterface;

/** All AI transports share a credential-scoped cooldown, independent of feature or worker. */
final class AiHttp
{
    public static function client(): PendingRequest
    {
        return Http::withMiddleware(self::middleware());
    }

    public static function middleware(): callable
    {
        return static fn (callable $next): callable => static function (RequestInterface $request, array $options) use ($next) {
            $key = self::cacheKey($request);
            if ($key === null) return $next($request, $options);

            $now = now()->timestamp;
            $state = Cache::get($key);
            if (is_array($state) && (int) ($state['until'] ?? 0) > $now) {
                // Definitive local rejection: no upstream request, no provider usage.
                return Create::promiseFor(new Response(429, [
                    'Content-Type' => 'application/json',
                    'Retry-After' => (string) ($state['until'] - $now),
                    'X-PM-AI-Cooldown' => '1',
                ], json_encode(['error' => ['code' => $state['code']]], JSON_THROW_ON_ERROR)));
            }

            return $next($request, $options)->then(static function (ResponseInterface $response) use ($key, $request): ResponseInterface {
                $status = $response->getStatusCode();
                if (! in_array($status, [402, 429], true)) return $response;
                // Read only the error category; preserve the original stream for the caller.
                $stream = $response->getBody();
                $payload = [];
                if ($stream->isSeekable()) {
                    $position = $stream->tell();
                    $stream->rewind();
                    $decoded = json_decode($stream->read(65536), true);
                    $payload = is_array($decoded) ? $decoded : [];
                    $stream->seek($position);
                }
                $error = $payload['error']['code'] ?? $payload['error']['type'] ?? null;
                $quota = ProviderHttpFailure::code($status, is_string($error) ? $error : null) === 'PROVIDER_QUOTA_EXHAUSTED';
                $code = $quota ? 'insufficient_quota' : 'rate_limit_exceeded';
                $now = now()->timestamp;
                $seconds = self::retrySeconds($response->getHeaderLine('Retry-After'), $now, $quota);
                // Serialize only cache updates, never slow provider requests. Keep the longest window.
                try {
                    $lock = Cache::lock($key.':lock', 5);
                    $lock->block(2, static function () use ($key, $now, $seconds, $code, $request, $response, $status): void {
                        $previous = Cache::get($key);
                        $until = max($now + $seconds, (int) ($previous['until'] ?? 0));
                        $category = ($previous['until'] ?? 0) > $now && ($previous['code'] ?? '') === 'insufficient_quota' ? 'insufficient_quota' : $code;
                        Cache::put($key, ['until' => $until, 'code' => $category], max(1, $until - $now));
                        if (($previous['until'] ?? 0) <= $now) {
                            $requestId = $response->getHeaderLine('x-request-id');
                            Log::warning('AI provider cooldown started', [
                                'host' => $request->getUri()->getHost(), 'http_status' => $status,
                                'code' => $category, 'retry_after_seconds' => $until - $now,
                                'provider_request_id' => preg_match('/^[A-Za-z0-9_-]{1,128}$/D', $requestId) ? $requestId : null,
                            ]);
                        }
                    });
                } catch (\Throwable) {
                    // An observed provider rejection must remain a definitive rejection,
                    // even if Redis becomes unavailable after the call.
                    Log::warning('AI provider cooldown could not be stored');
                }
                return $response;
            });
        };
    }

    private static function cacheKey(RequestInterface $request): ?string
    {
        $secret = $request->getHeaderLine('Authorization') ?: ($request->getHeaderLine('x-goog-api-key') ?: $request->getHeaderLine('x-api-key'));
        if ($secret === '') return null;
        $secret = preg_replace('/^Bearer\s+/i', '', $secret);
        return 'pm:ai-http-cooldown:v1:'.hash_hmac('sha256', strtolower($request->getUri()->getHost()).'|'.$secret, (string) config('app.key'));
    }

    public static function retrySeconds(string $header, int $now, bool $quota = false): int
    {
        $header = trim($header);
        $default = $quota ? 300 : 60;
        if ($header === '') return $default;
        $date = ctype_digit($header) ? false : strtotime($header);
        $seconds = ctype_digit($header) ? (int) $header : ($date === false ? $default : $date - $now);
        return min(604800, max(1, $seconds, $quota ? $default : 1));
    }
}
