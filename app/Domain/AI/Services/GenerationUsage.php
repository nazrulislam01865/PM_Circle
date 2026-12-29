<?php

namespace App\Domain\AI\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Tokens and money used by generated items, read from the metered requests. Providers report both only when a request ends. */
final class GenerationUsage
{
    private const ACTIVE = ['reserved', 'queued', 'running', 'processing'];

    /**
     * @param  list<string>  $types  ai_requests.subject_type values that belong to the same item
     * @param  iterable<int>  $ids
     * @return array<int, array<string, mixed>> keyed by subject id; items without a request are left out
     */
    public static function forSubjects(array $types, iterable $ids): array
    {
        return self::read('subject_id', $ids, $types);
    }

    /**
     * @param  iterable<int>  $ids
     * @return array<int, array<string, mixed>> keyed by request id
     */
    public static function forRequests(iterable $ids): array
    {
        return self::read('id', $ids);
    }

    /** The newest request of a type that has no item of its own, such as a connection test. */
    public static function latest(string $type): ?array
    {
        $id = DB::table('ai_requests')->where('subject_type', $type)->max('id');

        return $id === null ? null : self::forRequests([(int) $id])[(int) $id];
    }

    private static function read(string $key, iterable $ids, ?array $types = null): array
    {
        $ids = collect($ids)->filter()->unique()->values()->all();
        if ($ids === []) {
            return [];
        }
        $rows = DB::table('ai_requests')->whereIn($key, $ids)->when($types, fn ($query) => $query->whereIn('subject_type', $types))
            ->orderBy('id')->get(['id', 'subject_id', 'status', 'input_tokens', 'output_tokens', 'cost_usd', 'model_price_snapshot', 'created_at']);
        $open = $rows->filter(fn (object $row): bool => self::open($row))->pluck('id')->all();
        // One request reserves the same amount in several budgets.
        $held = $open === [] ? collect() : DB::table('ai_request_budget_allocations')->whereIn('request_id', $open)
            ->groupBy('request_id')->selectRaw('request_id, MAX(reserved_usd) AS amount')->pluck('amount', 'request_id');

        return $rows->groupBy($key)->map(fn (Collection $group): array => self::total($group, $held))->all();
    }

    private static function open(object $row): bool
    {
        return in_array($row->status, self::ACTIVE, true) || $row->status === 'provider_status_unknown';
    }

    private static function total(Collection $rows, Collection $held): array
    {
        $active = $rows->first(fn (object $row): bool => in_array($row->status, self::ACTIVE, true));
        $reserved = $rows->filter(fn (object $row): bool => self::open($row))->sum(fn (object $row): float => (float) ($held[$row->id] ?? 0));

        return [
            'inputTokens' => (int) $rows->sum('input_tokens'), 'outputTokens' => (int) $rows->sum('output_tokens'),
            'cost' => round((float) $rows->sum(fn (object $row): float => (float) $row->cost_usd), 6),
            // Some connections do not report the image price, so the reserved amount is recorded instead.
            'estimated' => $rows->contains(fn (object $row): bool => str_contains((string) $row->model_price_snapshot, '"cost_estimated":true')),
            'reserved' => $reserved > 0 ? round($reserved, 6) : null,
            'unconfirmed' => $active === null && $rows->contains('status', 'provider_status_unknown'),
            'startedAt' => $active?->created_at ? \Illuminate\Support\Carbon::parse($active->created_at, 'UTC')->toIso8601String() : null,
        ];
    }
}
