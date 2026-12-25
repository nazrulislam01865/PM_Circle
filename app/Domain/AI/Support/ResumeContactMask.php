<?php

namespace App\Domain\AI\Support;

/** Keeps contact details on PMwaypoint. AI providers receive placeholders instead. */
final class ResumeContactMask
{
    private const EMAIL = '/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/iu';
    private const PHONE = '/(?<![\w.\/@\-])\+?\(?\d(?:[ ().\-]{0,3}\d){8,14}(?![\w\/@])/u';

    /** One-way: for reviews, where the provider never needs the original value. */
    public static function redact(string $text, ?string $name = null): string
    {
        $text = self::replace($text, fn (string $kind) => $kind === 'EMAIL' ? '[email]' : '[phone]');
        $name = trim((string) $name);
        if (mb_strlen($name) >= 5 && str_contains($name, ' ')) {
            $pattern = '/(?<!\p{L})'.implode('\s+', array_map(fn ($part) => preg_quote($part, '/'), preg_split('/\s+/u', $name))).'(?!\p{L})/iu';
            $text = preg_replace($pattern, '[name]', $text) ?? $text;
        }

        return $text;
    }

    /**
     * Reversible: for imports, where the member needs the value back in their draft.
     *
     * @return array{0: string, 1: array<string, string>}
     */
    public static function tokenize(string $text): array
    {
        $tokens = [];
        $masked = self::replace($text, function (string $kind, string $value) use (&$tokens): string {
            $existing = array_search($value, $tokens, true);
            if ($existing !== false) {
                return $existing;
            }
            $token = '['.$kind.'_'.(count($tokens) + 1).']';
            $tokens[$token] = $value;

            return $token;
        });

        return [$masked, $tokens];
    }

    /** @param array<string, string> $tokens */
    public static function restore(mixed $value, array $tokens): mixed
    {
        if (is_array($value)) {
            return array_map(fn ($item) => self::restore($item, $tokens), $value);
        }

        return is_string($value) && $tokens !== [] ? strtr($value, $tokens) : $value;
    }

    private static function replace(string $text, callable $with): string
    {
        $text = preg_replace_callback(self::EMAIL, fn ($match) => $with('EMAIL', $match[0]), $text) ?? $text;

        return preg_replace_callback(self::PHONE, function ($match) use ($with) {
            // Employment and study periods such as "2019 - 2021" are not phone numbers.
            return preg_match('/(?:19|20)\d{2}\D{1,3}(?:(?:19|20)\d{2}|\d{1,2})(?!\d)/', $match[0]) ? $match[0] : $with('PHONE', $match[0]);
        }, $text) ?? $text;
    }
}
