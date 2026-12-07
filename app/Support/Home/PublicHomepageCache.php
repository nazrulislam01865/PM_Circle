<?php

namespace App\Support\Home;

use App\Support\RequestMemo;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Guest-only array projections; database generations are the authoritative invalidation gate. */
final class PublicHomepageCache
{
    private const MEMO = 'pmwaypoint:homepage-cache:generations';

    public static function enabled(): bool
    {
        return (bool) config('homepage-cache.enabled');
    }

    public static function guestRequest(): bool
    {
        return self::enabled() && app()->bound('request') && request()->routeIs('home')
            && request()->user() === null && request()->isMethodSafe();
    }

    private static function generations(): array
    {
        $rows = DB::table('homepage_cache_generations')->useWritePdo()->get(['scope', 'epoch', 'version']);
        $versions = [];
        foreach ($rows as $row) {
            $versions[$row->scope] = $row->epoch.':'.$row->version;
        }
        return $versions;
    }

    private static function scopes(string $scope): array
    {
        return match ($scope) {
            'posts' => ['configuration', 'identity', 'posts'],
            'configuration' => ['configuration'],
            'courses', 'identity', 'events' => ['configuration', $scope],
            default => throw new \InvalidArgumentException('Unknown homepage cache scope.'),
        };
    }

    private static function version(array $generations, string $scope): string
    {
        $values = [];
        foreach (self::scopes($scope) as $dependency) {
            $values[] = $generations[$dependency] ?? throw new \RuntimeException('Missing homepage cache generation.');
        }
        return implode(':', $values);
    }

    /** Non-sensitive configuration may use a direct read on cache failure. */
    public static function configuration(string $name, int $ttl, callable $loader): array
    {
        if (! self::guestRequest()) {
            if ((self::enabled() || config('homepage-cache.live_visibility')) && app()->bound('request') && request()->attributes->get('page_unavailable')) {
                return $loader(); // Render the existing denial page even during a Redis outage.
            }
            return Cache::remember($name, $ttl, $loader);
        }
        return RequestMemo::remember($name.':phase3', fn () => self::remember('configuration', [$name], $loader, true, $ttl));
    }

    /** Legacy keys still serve non-home routes; failures must not undo committed settings. */
    public static function forgetLegacy(string $key): void
    {
        RequestMemo::forget($key.':phase3');
        try {
            Cache::forget($key);
        } catch (Throwable $e) {
            if (! self::enabled() && ! config('homepage-cache.live_visibility')) {
                throw $e;
            }
            self::failure('configuration', 'legacy_invalidation', $e);
        }
    }

    /** Variant arguments are server-derived, never arbitrary request input. */
    public static function preview(string $scope, array $variant, callable $loader, ?callable $deadline = null): array
    {
        $max = match ($scope) { 'courses' => 12, 'posts' => 8, 'events' => 6, default => null };
        if ($max !== null && (! is_int($variant[0] ?? null) || $variant[0] < 1 || $variant[0] > $max)) {
            return $loader(); // Preserve existing legacy configuration without caching an unbounded variant.
        }
        return self::remember($scope, $variant, $loader, false, null, $deadline);
    }

    private static function remember(string $scope, array $variant, callable $loader, bool $configuration, ?int $ttl = null, ?callable $deadline = null): array
    {
        // Never publish data from an uncommitted transaction (including rolled-back versions).
        if (! self::guestRequest() || DB::transactionLevel() > 0) {
            return $loader();
        }
        $fallback = static fn (): array => $configuration ? $loader() : [];
        if (config('cache.default') !== 'redis' && ! (app()->environment('testing') && config('cache.default') === 'array')) {
            return $fallback();
        }
        try {
            $generation = self::version(RequestMemo::remember(self::MEMO, self::generations(...)), $scope);
            $key = 'pmwaypoint:home-preview:v1:'.hash('sha256', json_encode([
                app()->environment(), app()->getLocale(), config('app.url'), config('pmwaypoint.email_verification_required'), $scope, $variant, $generation,
            ], JSON_THROW_ON_ERROR));
            $cache = Cache::store(config('cache.default') === 'redis' ? 'homepage' : 'array');
            $started = hrtime(true);
            $read = static function () use ($cache, $key): ?array {
                $entry = $cache->get($key);
                return is_array($entry) && isset($entry['payload'], $entry['until']) && is_array($entry['payload'])
                    && $entry['until'] > now()->getTimestamp() ? $entry['payload'] : null;
            };
            if (($hit = $read()) !== null) {
                self::metric($scope, 'hit', $started);
                return $hit;
            }
            $lock = $cache->lock($key.':lock', max(5, (int) config('homepage-cache.lease_seconds')));
            $end = hrtime(true) + max(0, min(150, (int) config('homepage-cache.wait_ms'))) * 1000000;
            while (! $lock->get()) {
                if (($hit = $read()) !== null) {
                    self::metric($scope, 'wait_hit', $started);
                    return $hit;
                }
                if (hrtime(true) >= $end) {
                    self::metric($scope, 'timeout', $started);
                    // Optional previews degrade rather than letting every waiter hit PostgreSQL.
                    return $fallback();
                }
                usleep(10000);
            }
        } catch (Throwable $e) {
            self::failure($scope, 'cache_read', $e);
            return $fallback();
        }
        $loadingConfiguration = false;
        try {
            if (($hit = $read()) !== null) {
                self::metric($scope, 'hit_after_lock', $started);
                return $hit;
            }
            try {
                $loadingConfiguration = $configuration;
                $payload = $loader();
                $loadingConfiguration = false;
            } catch (Throwable $e) {
                if ($configuration) {
                    throw $e;
                }
                self::failure($scope, 'data_read', $e);
                return [];
            }
            // A conflicting committed write cannot publish a payload under the current generation.
            if (self::version(self::generations(), $scope) !== $generation) {
                self::metric($scope, 'generation_changed', $started);
                // Keep this request on its initial generation; never mix old configuration with a new key.
                return $fallback();
            }
            $seconds = max(1, $ttl ?? (int) config('homepage-cache.ttl.'.$scope));
            $seconds -= random_int(0, min(5, intdiv($seconds, 10)));
            $until = now()->getTimestamp() + $seconds;
            if ($deadline !== null) {
                $until = min($until, (int) ($deadline($payload) ?? $until));
            }
            if ($until <= now()->getTimestamp()) {
                return $fallback();
            }
            if (! $cache->put($key, ['payload' => $payload, 'until' => $until], $until - now()->getTimestamp())) {
                throw new \RuntimeException('Homepage cache write failed.');
            }
            self::metric($scope, 'rebuilt', $started);
            return $payload;
        } catch (Throwable $e) {
            if ($loadingConfiguration) {
                throw $e;
            }
            self::failure($scope, 'rebuild', $e);
            return $fallback();
        } finally {
            try {
                $lock->release(); // ownership-aware release, never forceRelease
            } catch (Throwable $e) {
                self::failure($scope, 'lock_release', $e);
            }
        }
    }

    private static function metric(string $scope, string $outcome, int $started): void
    {
        if (config('homepage-cache.metrics')) {
            $attributes = request()->attributes;
            $counts = $attributes->get('homepage_cache_metrics', []);
            $counts[$outcome] = ($counts[$outcome] ?? 0) + 1;
            $attributes->set('homepage_cache_metrics', $counts);
            Log::info('Homepage cache', ['scope' => $scope, 'outcome' => $outcome, 'ms' => round((hrtime(true) - $started) / 1000000, 2)]);
        }
    }

    private static function failure(string $scope, string $operation, Throwable $e): void
    {
        Log::warning('Homepage cache unavailable', ['scope' => $scope, 'operation' => $operation, 'exception' => $e::class]);
    }
}
