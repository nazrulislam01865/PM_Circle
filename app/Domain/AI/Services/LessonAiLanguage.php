<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;

/** Resolve learner language independently from the editable tutor prompt. */
final class LessonAiLanguage
{
    public static function requested(string $message): ?string
    {
        // Match language directions, not questions about the language itself.
        if (preg_match('/^\s*(?:please\s+)?(bangla|bengali|english)(?:\s+(?:please|only|version|translation))?\s*[.!?]?\s*$/iu', $message, $bare)) {
            return strtolower($bare[1]) === 'english' ? 'en' : 'bn';
        }
        $pattern = '/\b(?:in\s+(?:simple\s+|easy\s+|plain\s+)?(bangla|bengali|english)|(?:translate|switch|respond|reply|answer|explain|write|speak)\s+(?:to\s+|into\s+)?(bangla|bengali|english)|(?:^|[.!?]\s*)(bangla|bengali|english)(?:\s+(?:please|only|version|translation))?\s*[.!?]?\s*$)\b/iu';
        if (preg_match_all($pattern, $message, $matches, PREG_SET_ORDER)) {
            $last = end($matches);
            $language = $last[1] ?: ($last[2] ?? '') ?: ($last[3] ?? '');
            return strtolower($language) === 'english' ? 'en' : 'bn';
        }
        if (preg_match('/\b(?:banglay|bangla\s+te|bangla\s+e)\b/iu', $message)) return 'bn';
        if (preg_match('/(?:বাংলায়|বাংলায়|বাংলাতে|বাংলা\s+(?:ভাষায়|ভাষায়|অনুবাদ)|ইংরেজিতে|ইংরেজি\s+(?:ভাষায়|ভাষায়|অনুবাদ))/u', $message, $match)) {
            return str_starts_with($match[0], 'ইংরেজি') ? 'en' : 'bn';
        }
        return null;
    }

    public static function resolve(string $message, ?string $selected, array $history, string $preference, bool $practice = false): string
    {
        if (! $practice && ($explicit = self::requested($message)) !== null) return $explicit;
        if (in_array($selected, ['en', 'bn'], true)) return $selected;
        if (preg_match('/\p{Bengali}/u', $message)) return 'bn';
        if (! $practice) {
            foreach (array_reverse($history) as $entry) {
                if (($entry['role'] ?? null) !== 'user' || ! is_string($entry['content'] ?? null)) continue;
                if (($explicit = self::requested($entry['content'])) !== null) return $explicit;
                if (preg_match('/\p{Bengali}/u', $entry['content'])) return 'bn';
            }
        }
        return in_array($preference, ['বাংলা', 'bn', 'Bangla', 'Bengali'], true) ? 'bn' : 'en';
    }

    public static function matches(string $answer, string $language): bool
    {
        $bangla = preg_match_all('/\p{Bengali}/u', $answer);
        $latin = preg_match_all('/\p{Latin}/u', $answer);
        // Technical terms may remain English, but an English paragraph with a token
        // Bengali word is not a Bangla answer. Do not charge for that response.
        return $language === 'bn' ? $bangla > 0 && $bangla >= $latin / 4 : $latin > 0 && $latin >= $bangla / 4;
    }

    public static function validateAnswer(string $answer, string $language): void
    {
        if (! self::matches($answer, $language)) throw new AiFailure('COURSE_AI_LANGUAGE_MISMATCH', 503);
    }
}
