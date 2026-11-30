<?php

namespace App\Support\Home;

final class HomeAiFeaturesContent
{
    /** Keep legacy homepage records compatible without a migration or seeder rerun. */
    public static function withDefaults(array $stored): array
    {
        $defaults = config('home-ai-features');
        $content = array_replace_recursive($defaults, $stored);
        // Four fixed illustration slots match the approved homepage prototype.
        $content['cards'] = array_slice($content['cards'], 0, count($defaults['cards']));

        foreach ($content['cards'] as $index => &$card) {
            if (preg_match('/AI helps keep the feed safe|AI checks every post|AI.assisted community moderation|Support community moderation|Post Check AI/i', ($card['title'] ?? '').' '.($card['description'] ?? ''))) {
                $card = $defaults['cards'][$index] ?? $defaults['cards'][0];
            }
        }
        unset($card);
        return $content;
    }
}
