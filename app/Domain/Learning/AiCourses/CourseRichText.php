<?php

namespace App\Domain\Learning\AiCourses;

/**
 * Turns the small set of marks the model may use into the course library's own text format
 * (resources/js/components/learning/readingFormattingRanges.ts), so generated text opens in the
 * library editor exactly as learners see it. HTML, links and images are never kept.
 */
final class CourseRichText
{
    /** Soft backgrounds that stay readable with dark text: colour, background, border, width, style. */
    private const CALLOUTS = [
        'warning' => 'none,fff4d6,none,0,solid',
        'example' => 'none,e9f7ef,none,0,solid',
        'default' => 'none,eee9fd,none,0,solid',
    ];

    private const HIGHLIGHT = '172033,fff3bf,none,0,solid';

    private const TAGS = '~</?(?:p|br|b|strong|i|em|u|s|ul|ol|li|h[1-6]|div|span|a|mark|code|pre|blockquote|img|table|tr|td|th|thead|tbody|script|style)\b[^>]*>~i';

    /** Subheadings, bullets, numbered steps, bold, highlights and callout boxes. */
    public static function format(string $text, int $limit): string
    {
        $lines = array_map(function (string $line): string {
            if (preg_match('/^>\s*(.+)$/u', $line, $quote)) {
                // The short label of a callout ("Key point:") is bold, so it stands out from the sentence.
                $body = self::inline(preg_replace('/^([^*:：\n]{2,30}[:：])\s*(?=\S)/u', '**$1** ', $quote[1]) ?? $quote[1]);
                $label = mb_strtolower($quote[1]);
                $tone = preg_match('/^\W*(warning|caution|avoid|(?:common |frequent )?mistakes?|সতর্কতা|সাবধান)/u', $label) ? 'warning'
                    : (preg_match('/^\W*(example|উদাহরণ)/u', $label) ? 'example' : 'default');

                return '[box='.self::CALLOUTS[$tone].']'.$body;
            }

            return self::inline($line);
        }, explode("\n", self::lines($text)));

        // A callout has its own spacing; blank lines around it would double the gap.
        $text = preg_replace(['/\n\n(?=\[box=)/', '/^(\[box=[^\n]+)\n\n(?!\[box=)/m'], ["\n", "$1\n"], implode("\n", $lines)) ?? implode("\n", $lines);

        return self::cut($text, $limit);
    }

    /** Bullets and numbered steps only, for fields that are edited as simple text. */
    public static function simple(string $text, int $limit): string
    {
        $text = preg_replace('/^(?:#{1,6}|>)\s*/mu', '', self::lines($text)) ?? $text;

        return self::cut(self::unmark($text), $limit);
    }

    /** One plain passage: no marks at all. */
    public static function plain(string $text, int $limit): string
    {
        $text = preg_replace('/^(?:#{1,6}\s+|>\s*|- )/mu', '', self::lines($text)) ?? $text;

        return self::cut(self::unmark($text), $limit);
    }

    private static function unmark(string $text): string
    {
        return preg_replace(['/\*\*(\S(?:[^*\n]*\S)?)\*\*/u', '/==(\S(?:[^=\n]*\S)?)==/u'], '$1', $text) ?? $text;
    }

    private static function inline(string $line): string
    {
        return preg_replace('/==(\S(?:[^=\n]*\S)?)==/u', '[decor='.self::HIGHLIGHT.']$1[/decor]', $line) ?? $line;
    }

    private static function lines(string $text): string
    {
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $text = preg_replace(self::TAGS, '', $text) ?? $text;
        $text = preg_replace([
            '/!?\[([^\]\n]*)\]\((?:[^)\n]*)\)/u', // Links and images keep their words only.
            '/^[ \t]*#{1,6}[ \t]+/mu',            // "## " would start a new library section, so every heading is a subheading.
            '/^[ \t]*[*•–][ \t]+/mu',
            '/^[ \t]*(\d+)[.)][ \t]+/mu',
            '/^[ \t]+(?=- )/mu',
            '/`+/u',
            '/\n{3,}/u',
        ], ['$1', '### ', '- ', '$1. ', '', '', "\n\n"], $text) ?? $text;

        return trim($text);
    }

    /** Shorten at a line or word boundary so a mark is never cut in half. */
    private static function cut(string $text, int $limit): string
    {
        $text = trim($text);
        if (mb_strlen($text) <= $limit) {
            return $text;
        }
        $kept = '';
        foreach (explode("\n", $text) as $line) {
            if (mb_strlen($kept) + mb_strlen($line) + 1 > $limit) {
                break;
            }
            $kept .= ($kept === '' ? '' : "\n").$line;
        }
        if (trim($kept) !== '') {
            return rtrim($kept);
        }
        $short = mb_substr(preg_replace('/\[\/?(?:box|decor)[^\]]*\]/', '', $text) ?? $text, 0, $limit - 1);

        return rtrim(mb_substr($short, 0, mb_strrpos($short, ' ') ?: $limit - 1)).'…';
    }
}
