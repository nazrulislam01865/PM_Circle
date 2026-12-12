<?php

namespace App\Domain\DailyChallenge\Services;

use Illuminate\Support\Facades\DB;

/** Database-backed admin policy; only non-secret controls are editable in the browser. */
final class DailyChallengeSettings
{
    public function get(): object
    {
        return DB::table('daily_challenge_settings')->where('id', 1)->firstOrFail();
    }

    public function isReady(): bool
    {
        return (bool) config('pm-ai.enabled') && (bool) config('pm-ai.editorial_enabled')
            && app(\App\Domain\AI\Services\AiFeatureRouting::class)->configured('scenario_generate', app(\App\Domain\AI\Services\AiFeatureRouting::class)->configuredSlot('scenario_generate'));
    }

    public function isReviewReady(): bool
    {
        return (bool) config('pm-ai.enabled')
            && app(\App\Domain\AI\Services\AiFeatureRouting::class)->configured('daily_challenge_review', app(\App\Domain\AI\Services\AiFeatureRouting::class)->configuredSlot('daily_challenge_review'));
    }

    public function closeExpired(): int
    {
        return DB::table('scenarios')->whereNotNull('daily_slot')
            ->where('status', 'published')->whereNotNull('expires_at')
            ->where('expires_at', '<=', now())->update(['status' => 'closed', 'updated_at' => now()]);
    }
}
