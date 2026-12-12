<?php

namespace App\Domain\AI\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Psr\Http\Message\ResponseInterface;
use Throwable;

/** Operational telemetry only. The existing wallet and budget ledgers remain authoritative. */
final class AiProviderCallMetrics
{
    public static function record(string $feature, string $operation, ?int $requestId, ?string $model, string $host, int $started, ?ResponseInterface $response): void
    {
        try {
            $latency = min(2147483647, max(0, (int) ((hrtime(true) - $started) / 1000000)));
            $provider = \App\Domain\AI\Services\AiProviderRegistry::forHost($host);
            $status = $response?->getStatusCode();
            $reference = $response?->getHeaderLine('x-request-id') ?: $response?->getHeaderLine('request-id');
            try { $usage = self::responseUsage($provider, $response); }
            catch (Throwable) { $usage = self::usage($provider, []); }
            $row = [
                'ai_request_id' => $requestId,
                'feature_code' => self::identifier($feature, 64) ?? 'unclassified',
                'operation' => in_array($operation, ['generation', 'safety', 'research', 'image', 'diagnostic'], true) ? $operation : 'other',
                'provider' => $provider,
                'model' => self::identifier($model, 128),
                'http_status' => $status,
                'latency_ms' => $latency,
                'provider_request_id' => self::identifier($reference, 160),
                ...$usage,
                'created_at' => now(),
            ];
            $connection = DB::connection();
            $insert = static fn () => $connection->table('ai_provider_calls')->insert($row);
            // Normally one INSERT outside a transaction. A nested transaction isolates a
            // telemetry error from an existing PostgreSQL transaction (including tests).
            if ($connection->transactionLevel() > 0) $connection->transaction($insert);
            else $insert();
        } catch (Throwable) {
            // A telemetry/storage failure must never turn a successful AI reply into a retry.
            try { Log::warning('AI provider call telemetry could not be recorded'); } catch (Throwable) {}
        }
    }

    /** Read bounded metadata only; do not retain raw responses or consume their streams. */
    private static function responseUsage(string $provider, ?ResponseInterface $response): array
    {
        if ($response === null) return self::usage($provider, []);
        $body = $response->getBody();
        // Image and large responses remain accounted in the authoritative existing ledger.
        if (! $body->isSeekable() || $body->getSize() === null || $body->getSize() > 262144) return self::usage($provider, []);
        $position = $body->tell();
        try {
            $body->rewind();
            $data = json_decode($body->getContents(), true);
        } finally {
            $body->seek($position);
        }
        return self::usage($provider, is_array($data) ? $data : []);
    }

    /** Nullable usage is intentional: an unknown quantity is not zero. */
    public static function usage(string $provider, array $data): array
    {
        $number = static fn ($value): ?int => is_int($value) && $value >= 0 && $value <= 2147483647 ? $value : null;
        $usage = is_array($data['usage'] ?? null) ? $data['usage'] : [];
        if (\App\Domain\AI\Services\AiProviderRegistry::isCompatibleChat($provider)) {
            $input = $number($usage['prompt_tokens'] ?? null);
            $output = $number($usage['completion_tokens'] ?? null);
            $cached = $number($usage['prompt_tokens_details']['cached_tokens'] ?? 0);
        } elseif ($provider === 'gemini') {
            $meta = is_array($data['usageMetadata'] ?? null) ? $data['usageMetadata'] : [];
            $input = $number($meta['promptTokenCount'] ?? null);
            $output = $number($meta['candidatesTokenCount'] ?? null);
            $thoughts = $number($meta['thoughtsTokenCount'] ?? 0);
            $output = $output !== null && $thoughts !== null ? $number($output + $thoughts) : null;
            $cached = $number($meta['cachedContentTokenCount'] ?? null);
        } else {
            $input = $number($usage['input_tokens'] ?? null);
            $output = $number($usage['output_tokens'] ?? null);
            $cached = $number($usage['input_tokens_details']['cached_tokens'] ?? null);
            if ($provider === 'anthropic' && $input !== null) {
                $read = $number($usage['cache_read_input_tokens'] ?? 0);
                $write = $number($usage['cache_creation_input_tokens'] ?? 0);
                $input = $read !== null && $write !== null ? $number($input + $read + $write) : null;
                $cached = $read;
            }
        }
        if ($input === null || ($cached !== null && $cached > $input)) $cached = null;
        return ['input_tokens' => $input, 'output_tokens' => $output, 'cached_tokens' => $cached];
    }

    private static function identifier(?string $value, int $length): ?string
    {
        return $value !== null && strlen($value) <= $length && preg_match('/^[A-Za-z0-9_.:\/-]+$/D', $value) ? $value : null;
    }
}
