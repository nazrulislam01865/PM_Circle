<?php

namespace App\Domain\Dashboard\Queries;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/** People who signed up in the reporting period and how far they got. Names are shown, so only membership staff may read it. */
final class NewMemberOnboarding
{
    private const LIMIT = 8;

    /** @return array{joined: int, completed: int, unfinished: int, members: list<array<string, mixed>>} */
    public function forDays(int $days): array
    {
        // The same UTC days as the other dashboard numbers.
        $start = CarbonImmutable::now('UTC')->startOfDay()->subDays($days - 1);
        $members = fn (): Builder => User::query()->where('is_admin', false)->where('created_at', '>=', $start);
        $joined = $members()->count();
        $completed = $members()->where('onboarding_step', '>=', 3)->count();

        return [
            'joined' => $joined, 'completed' => $completed, 'unfinished' => $joined - $completed,
            'members' => $members()->with('profile:id,user_id,role,editor_details')->orderByDesc('created_at')->orderByDesc('id')->limit(self::LIMIT)
                ->get(['id', 'name', 'onboarding_step', 'created_at'])->map(fn (User $member): array => [
                    'id' => $member->id,
                    'name' => $member->name,
                    'profession' => (string) $member->profile?->role,
                    'company' => (string) ($member->profile?->editor_details['current_organization'] ?? ''),
                    'joinedAt' => (string) $member->created_at?->toIso8601String(),
                    'stage' => match (true) {
                        $member->onboarding_step >= 3 => 'completed',
                        $member->onboarding_step === 2 => 'plan',
                        default => 'profile',
                    },
                ])->all(),
        ];
    }
}
