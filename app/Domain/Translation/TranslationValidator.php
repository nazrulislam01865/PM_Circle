<?php

namespace App\Domain\Translation;

/** Checks a machine translation before it is stored. Rules adapted from the ITQAN translation engine. */
final class TranslationValidator
{
    /** @return list<string> problems in plain words; an empty list means the text can be used */
    public static function problems(string $source, string $value, string $locale): array
    {
        if (trim($value) === '') {
            return ['It is empty.'];
        }
        $problems = [];
        $script = config("translation.locales.$locale.script");
        if ($script && self::hasWords($source) && ! preg_match('/\p{'.$script.'}/u', $value)) {
            $problems[] = 'It is not in the target language.';
        }
        $length = mb_strlen($source);
        if ($length >= 20 && (mb_strlen($value) < $length * 0.15 || mb_strlen($value) > $length * 4 + 40)) {
            $problems[] = 'Its length is far from the English.';
        }
        foreach (['/\{\w+\}/', '~https?://[^\s<>"\']+~i', '/<[^>]+>/'] as $pattern) {
            if (self::matches($pattern, $source) !== self::matches($pattern, $value)) {
                $problems[] = 'Placeholders, links and formatting marks must match the English.';
                break;
            }
        }
        foreach (config('translation.glossary') as $term) {
            $pattern = '/(?<![A-Za-z])'.preg_quote($term, '/').'(?![A-Za-z])/';
            if (preg_match($pattern, $source) && ! preg_match($pattern, $value)) {
                $problems[] = "\"$term\" must stay as written.";
            }
        }

        return $problems;
    }

    /** Whether anything is left to translate once protected words, links and placeholders are removed. */
    public static function hasWords(string $text): bool
    {
        $text = preg_replace(['/\{\w+\}/', '~https?://\S+|[\w.+-]+@[\w-]+\.[\w.]+~', '/<[^>]+>/'], ' ', $text);
        foreach (config('translation.glossary') as $term) {
            $text = preg_replace('/(?<![A-Za-z])'.preg_quote($term, '/').'(?![A-Za-z])/', ' ', $text);
        }

        return (bool) preg_match('/[A-Za-z]{2,}/', $text);
    }

    /** @return list<string> */
    private static function matches(string $pattern, string $text): array
    {
        preg_match_all($pattern, $text, $found);
        sort($found[0]);

        return $found[0];
    }
}
