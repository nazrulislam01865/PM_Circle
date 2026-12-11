<?php

namespace App\Domain\AI\Services;

use DateTimeInterface;
use Illuminate\Support\Facades\DB;

/** Bounded reporting over observed transport attempts, separate from credit and cost accounting. */
final class AiProviderUsageReport
{
    public function since(DateTimeInterface $since): array
    {
        $rows = DB::table('ai_provider_calls')->where('created_at', '>=', $since)
            ->select('feature_code', 'operation')
            ->selectRaw('COUNT(*) as calls')
            ->selectRaw('SUM(CASE WHEN http_status = 429 THEN 1 ELSE 0 END) as throttled')
            ->selectRaw('SUM(CASE WHEN http_status IS NULL THEN 1 ELSE 0 END) as unknown_outcomes')
            ->selectRaw('SUM(CASE WHEN input_tokens IS NULL OR output_tokens IS NULL THEN 1 ELSE 0 END) as unknown_usage')
            ->selectRaw('SUM(CASE WHEN http_status >= 200 AND http_status < 300 THEN 1 ELSE 0 END) as successful_http')
            ->selectRaw('SUM(cached_tokens) as cached_tokens')
            ->selectRaw('SUM(latency_ms) as latency_ms')
            ->groupBy('feature_code', 'operation')->orderBy('feature_code')->orderBy('operation')->get();
        $total = (int) $rows->sum('calls');
        $cached = $rows->contains(fn ($row) => $row->cached_tokens !== null) ? (int) $rows->sum('cached_tokens') : null;
        return [
            'calls' => $total,
            'throttled' => (int) $rows->sum('throttled'),
            'unknown_outcomes' => (int) $rows->sum('unknown_outcomes'),
            'unknown_usage' => (int) $rows->sum('unknown_usage'),
            'cached_tokens' => $cached,
            'average_latency_ms' => $total ? (int) round($rows->sum('latency_ms') / $total) : null,
            'by_feature' => $rows->map(static fn ($row) => [
                'feature_code' => $row->feature_code,
                'operation' => $row->operation,
                'calls' => (int) $row->calls,
                'successful_http' => (int) $row->successful_http,
                'throttled' => (int) $row->throttled,
            ])->all(),
        ];
    }
}
