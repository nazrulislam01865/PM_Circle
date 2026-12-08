<?php

namespace App\Domain\AI\Support;

/** Shared with the admin UI; only allowlisted descriptions are returned. */
final class AiFailureMessage
{
    /** Translate only the known historical notification formats, without rewriting stored history. */
    public static function notification(string $type, string $message): string
    {
        if ($type === 'daily_challenge_failed' && preg_match('/^(Draft #[0-9]+ failed after [0-9]+ attempt\(s\)|Generation for [0-9-]+ could not start): (.+)$/D', $message, $matches)) {
            return $matches[1].'. '.self::describe(str_replace(' · ', ':', $matches[2]));
        }
        if ($type === 'ai_health' && preg_match('/^(.+ requires attention): ([A-Z][A-Z0-9_]+)$/D', $message, $matches)) {
            return $matches[1].'. '.self::describe($matches[2]);
        }
        return $message;
    }

    public static function describe(?string $code, ?string $stored = null): string
    {
        static $catalogue;
        $catalogue ??= json_decode(file_get_contents(dirname(__DIR__, 4).'/resources/js/lib/ai-failure-messages.json'), true, 512, JSON_THROW_ON_ERROR);
        $parts = explode(':', $code ?? '');
        $details = json_decode($stored ?? '', true);
        $stage = null;
        if (is_array($details)) {
            if (is_string($details['stage'] ?? null)) $stage = $catalogue['stages'][$details['stage']] ?? null;
            if (is_array($details['issues'] ?? null)) $parts = array_merge($parts, $details['issues']);
            $parts[] = $details['stop'] ?? null;
        }
        $messages = [];
        foreach ($parts as $part) {
            if (is_string($part) && isset($catalogue['messages'][$part])) $messages[] = $catalogue['messages'][$part];
        }
        if (! $messages) $messages[] = $catalogue['messages']['UNKNOWN_CAUSE'];
        if ($stage) array_unshift($messages, $stage);
        return implode(' · ', array_unique($messages));
    }
}
