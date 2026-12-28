<?php

namespace App\Domain\Newsletter\Services;

/**
 * How an article's details page is arranged. The AI chooses from these building blocks only; it never supplies
 * HTML, CSS or links. The article body is never lost; other editorial presentation blocks are optional. Headline and source transparency remain page chrome.
 */
final class NewsletterPresentation
{
    public const LAYOUTS = ['feature', 'briefing', 'guide'];

    public const BLOCKS = ['summary', 'hero', 'takeaways', 'contents', 'highlight', 'body'];

    /** Used when the AI may not choose, or chose nothing usable. */
    public const STANDARD = ['layout' => 'standard', 'blocks' => ['summary', 'hero', 'takeaways', 'body'], 'highlight' => null];

    public static function schema(): array
    {
        return ['type' => 'object', 'additionalProperties' => false, 'required' => ['layout', 'blocks', 'highlight'], 'properties' => [
            'layout' => ['type' => 'string', 'enum' => self::LAYOUTS],
            'blocks' => ['type' => 'array', 'items' => ['type' => 'string', 'enum' => self::BLOCKS]],
            'highlight' => ['type' => ['string', 'null']],
        ]];
    }

    /** Turn a model answer into a complete, safe arrangement. No required part of the article can be left out. */
    public static function normalize(mixed $answer): ?array
    {
        if (! is_array($answer) || ! in_array($answer['layout'] ?? null, self::LAYOUTS, true)) {
            return null;
        }
        $blocks = array_values(array_unique(array_filter((array) ($answer['blocks'] ?? []), static fn ($block) => in_array($block, self::BLOCKS, true))));
        // A valid AI arrangement determines which optional blocks appear and where.
        // Preserve only the article body if the provider accidentally omits it.
        if (! in_array('body', $blocks, true)) {
            $blocks[] = 'body';
        }
        $highlight = is_string($answer['highlight'] ?? null) ? trim($answer['highlight']) : '';

        return ['layout' => $answer['layout'], 'blocks' => $blocks, 'highlight' => in_array('highlight', $blocks, true) && $highlight !== '' && mb_strlen($highlight) <= 300 ? $highlight : null];
    }

    /** The arrangement to render. A highlight is shown only while the article still contains that exact sentence. */
    public static function view(?string $stored, string $markdown): array
    {
        $saved = $stored ? json_decode($stored, true) : null;
        $view = self::normalize($saved) ?? self::STANDARD;
        if ($view['highlight'] !== null && ! str_contains(self::plain($markdown), self::plain($view['highlight']))) {
            $view['highlight'] = null;
        }

        return $view;
    }

    /** An editor's choice of layout. "standard" keeps the AI arrangement stored, so it can be chosen again. */
    public static function choose(?string $stored, string $layout): ?string
    {
        $saved = $stored ? json_decode($stored, true) : null;
        if (($saved['layout'] ?? 'standard') === $layout) {
            return $stored;
        }

        return json_encode([...(is_array($saved) ? $saved : ['blocks' => self::STANDARD['blocks'], 'highlight' => null]), 'layout' => $layout], JSON_THROW_ON_ERROR);
    }

    /** Section links for the "contents" block, matching the ids that NewsletterReview::html() writes. */
    public static function contents(string $html): array
    {
        preg_match_all('~<h2 id="([^"]+)">(.*?)</h2>~s', $html, $found, PREG_SET_ORDER);

        return array_map(static fn (array $match): array => ['id' => $match[1], 'text' => trim(html_entity_decode(strip_tags($match[2]), ENT_QUOTES | ENT_HTML5, 'UTF-8'))], $found);
    }

    private static function plain(string $text): string
    {
        return trim(preg_replace('/\s+/u', ' ', preg_replace('/[*_`#>]+/', '', $text) ?? '') ?? '');
    }
}
