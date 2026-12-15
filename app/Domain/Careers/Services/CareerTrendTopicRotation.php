<?php

namespace App\Domain\Careers\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use Illuminate\Support\Facades\DB;

/** Select once at admission; retries retain the same focus and depth. */
final class CareerTrendTopicRotation
{
    public static function pool(array $settings): array
    {
        $pool = WorkspaceRules::list(implode("\n", [...CareerTrendSettings::keywords($settings), ...$settings['topics']]), '/\R/');
        $excluded = WorkspaceRules::list((string) ($settings['excluded_topics'] ?? ''), '/[,\r\n]+/');
        return array_values(array_filter($pool, fn ($topic) => ! WorkspaceRules::matchingKeywords($excluded, [$topic])));
    }

    public static function key(string $topic): string
    {
        return hash('sha256', mb_strtolower(trim($topic)));
    }

    /** Pure selection; deterministic per slot, with a weighted reading-depth distribution. */
    public static function choose(array $settings, string $slot, array $reserved): array
    {
        $pool = self::pool($settings);
        if (! $pool) throw new AiFailure('TOPIC_POOL_EMPTY', 422);
        $index = hexdec(substr(hash('sha256', $slot), 0, 8)) % count($pool);
        for ($step = 0; $step < count($pool); $step++) {
            $topic = $pool[($index + $step) % count($pool)];
            if (in_array(self::key($topic), $reserved, true)) continue;
            $bucket = hexdec(substr(hash('sha256', 'depth:'.$slot), 0, 8)) % 100;
            $depth = $bucket < $settings['beginner'] ? 'Beginner' : ($bucket < $settings['beginner'] + $settings['intermediate'] ? 'Intermediate' : 'Advanced');
            return ['rotation_topic' => $topic, 'rotation_depth' => $depth];
        }
        throw new AiFailure('TOPIC_COOLDOWN', 422);
    }

    /** Caller holds the existing settings-row lock until the draft reservation commits. */
    public function reserve(array $settings, string $slot): array
    {
        $keys = array_map([self::class, 'key'], self::pool($settings));
        $reserved = $settings['topic_cooldown'] > 0 && $keys ? DB::table('ai_editorial_drafts')
            ->where('feature', 'trend_draft')->whereIn('trend_topic_key', $keys)
            ->where('created_at', '>=', now()->subDays($settings['topic_cooldown']))
            ->whereNotIn('status', ['failed', 'cancelled', 'archived', 'deleted'])
            ->distinct()->pluck('trend_topic_key')->all() : [];
        return array_replace($settings, self::choose($settings, $slot, $reserved));
    }
}
