<?php

namespace App\Domain\Billing\Actions;

use App\Domain\AI\Services\AiCreditService;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Notifications\ActivityNotifier;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Membership writes share the existing user lock; never used by ordinary entitlement reads. */
final class MembershipLifecycle
{
    public function __construct(private readonly AiCreditService $credits) {}

    public static function snapshot(?object $term): ?array
    {
        return $term === null ? null : [
            'plan_code' => $term->plan_code, 'months' => $term->months === null ? null : (int) $term->months,
            'starts_at' => $term->starts_at ? Carbon::parse($term->starts_at, 'UTC')->utc()->toDateTimeString() : null,
            'ends_at' => $term->ends_at ? Carbon::parse($term->ends_at, 'UTC')->utc()->toDateTimeString() : null,
            'revision' => (int) $term->revision,
        ];
    }

    /** Caller must hold the member row lock inside its transaction. */
    public function writeComplimentary(int $userId, ?object $before, array $values, ?int $actor, string $action, string $reason): void
    {
        $previous = self::snapshot($before);
        $revision = $before ? (int) $before->revision + 1 : 1;
        $values['revision'] = $revision;
        $after = self::snapshot((object) $values);
        if ($previous !== null && array_diff_assoc($previous, $after) === ['revision' => $previous['revision']]) return;
        $values['updated_at'] = now();
        if ($before) {
            DB::table('temporary_memberships')->where('user_id', $userId)->update($values);
        } else {
            DB::table('temporary_memberships')->insert(['user_id' => $userId, 'created_at' => now(), ...$values]);
        }
        $key = "complimentary:{$userId}:{$revision}";
        $end = $values['ends_at'] ? Carbon::parse($values['ends_at'], 'UTC') : null;
        $start = $values['starts_at'] ? Carbon::parse($values['starts_at'], 'UTC') : null;
        // Do not revive expired credits. Existing paid/purchased allocations are untouched.
        if ($before !== null && ($previous['ends_at'] !== $after['ends_at'] || $previous['starts_at'] !== $after['starts_at'])) {
            $this->credits->reconcileComplimentaryExpiry($userId, $start && $start->lte(now()) ? $end : null, $key);
        }
        $this->record($userId, $actor, $key, 'complimentary', $action, $previous, $after, $reason);
        app(CurrentMemberPlan::class)->forget($userId);
    }

    public function record(int $userId, ?int $actor, string $key, string $source, string $action, ?array $before, ?array $after, string $reason): void
    {
        DB::table('membership_events')->insert([
            'user_id' => $userId, 'actor_id' => $actor, 'event_key' => $key,
            'source' => $source, 'action' => $action,
            'before' => $before === null ? null : json_encode($before, JSON_THROW_ON_ERROR),
            'after' => $after === null ? null : json_encode($after, JSON_THROW_ON_ERROR),
            'reason' => $reason, 'created_at' => now(),
        ]);
        if (\App\Domain\Billing\Queries\MembershipSettings::enabled('notifications')) {
            DB::afterCommit(static fn () => app(ActivityNotifier::class)->forMembership($userId, $key,
                $source === 'subscription' ? 'Your paid membership term was updated. Check Plan & Usage for its dates.' : 'Your complimentary membership was updated. Check Plan & Usage for your current access.'));
        }
    }

    public static function assertRevision(?object $grant, int $expected): void
    {
        if (($grant ? (int) $grant->revision : -1) !== $expected) {
            throw ValidationException::withMessages(['months' => 'The membership term has changed. Refresh before saving.']);
        }
    }
}
