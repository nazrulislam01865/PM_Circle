<?php

namespace App\Domain\Newsletter\Services;

/** Short topic tags shown on an article. The model suggests them; this decides what is kept. */
final class NewsletterTags
{
    public const MIN = 3;

    public const MAX = 6;

    public const LENGTH = 30;

    public static function schema(): array
    {
        return ['type' => 'array', 'items' => ['type' => 'string']];
    }

    /** Plain words only: no "#", no markup, trimmed, de-duplicated without regard to case, at most six. */
    public static function normalize(mixed $tags): array
    {
        if (! is_array($tags)) {
            return [];
        }
        $kept = [];
        foreach ($tags as $tag) {
            if (! is_string($tag)) {
                continue;
            }
            $tag = trim(preg_replace('/\s+/u', ' ', preg_replace('/[#<>"`|\[\]{}]+/u', '', strip_tags($tag)) ?? '') ?? '');
            if ($tag === '' || mb_strtolower($tag) === 'evergreen' || mb_strlen($tag) > self::LENGTH) {
                continue;
            }
            $kept[mb_strtolower($tag)] ??= $tag;
        }

        return array_slice(array_values($kept), 0, self::MAX);
    }

    /** Tags are mandatory when the setting is on, so the topic badge is the backstop for an empty list. */
    public static function withFallback(array $tags, string $category): array
    {
        return $tags !== [] ? $tags : self::normalize([$category]);
    }
}
