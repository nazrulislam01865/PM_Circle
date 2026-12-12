<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** A single admission limit for every member operation; the user lock serializes admissions. */
final class AiMemberConcurrency
{
    public const SCOPE = 'all-member-ai';
    public const PLANS = ['free', 'plus', 'pro'];
    public const LEGACY_SCOPES = ['feature:pmp', 'feature:ask_ai'];
    public const PENDING = ['queued', 'reserved', 'running', 'provider_status_unknown'];

    public static function hardLimit(): int
    {
        return max(1, (int) config('pm-ai.hard_chat_concurrent'));
    }

    public static function current(array $plans = self::PLANS): Collection
    {
        $ranked = DB::table('ai_chat_limit_policies')->whereIn('plan_code', $plans)
            ->whereIn('feature_scope', [self::SCOPE, ...self::LEGACY_SCOPES])
            ->where('enabled', true)->where('active_from_utc', '<=', now())->select('*')
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY plan_code, feature_scope ORDER BY active_from_utc DESC, version DESC) AS position');

        return DB::query()->fromSub($ranked, 'policies')->where('position', 1)->get();
    }

    /** Before the first central save, inherit the stricter configured legacy concurrency. */
    public static function planLimit(iterable $rows, int $hard): int
    {
        $legacy = $hard;
        foreach ($rows as $row) {
            if ($row->feature_scope === self::SCOPE) {
                return max(0, min($hard, (int) $row->max_concurrent));
            }
            $legacy = min($legacy, (int) $row->max_concurrent);
        }

        return max(0, $legacy);
    }

    public static function settings(): array
    {
        $rows = self::current();
        $limits = [];
        foreach (self::PLANS as $plan) {
            $limits[$plan] = self::planLimit($rows->where('plan_code', $plan), self::hardLimit());
        }

        return ['limits' => $limits, 'revision' => hash('sha256', json_encode($rows->pluck('id')->sort()->values()->all(), JSON_THROW_ON_ERROR)), 'maximum' => self::hardLimit()];
    }

    public static function limit(int $userId, string $plan, ?int $planLimit = null): int
    {
        $limit = $planLimit ?? self::planLimit(self::current([$plan]), self::hardLimit());
        // Preserve existing explicit concurrency restrictions, not the retired reply/token fields.
        $override = DB::table('ai_chat_user_overrides')->where('user_id', $userId)
            ->whereIn('feature_scope', [self::SCOPE, ...self::LEGACY_SCOPES])
            ->where('status', 'active')->where('starts_at_utc', '<=', now())
            ->where(fn ($q) => $q->whereNull('ends_at_utc')->orWhere('ends_at_utc', '>', now()))
            ->min('max_concurrent');

        return $override === null ? $limit : max(0, min($limit, (int) $override));
    }

    public static function pending(int $userId): int
    {
        return DB::table('ai_requests')->where('user_id', $userId)->whereIn('status', self::PENDING)->count();
    }

    /** Must run before inserting a new request, inside the existing user-lock transaction. */
    public static function assertAvailable(int $userId, string $plan): void
    {
        if (self::pending($userId) >= self::limit($userId, $plan)) {
            throw new AiFailure('AI_CONCURRENT_LIMIT', 409);
        }
    }
}
