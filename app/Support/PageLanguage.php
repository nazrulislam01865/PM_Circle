<?php

namespace App\Support;

use Illuminate\Http\Request;

/** The language a visitor reads the website in. The administration area is always English. */
final class PageLanguage
{
    public const COOKIE = 'pm_language';

    public static function current(Request $request): string
    {
        if (ApplicationPath::matches($request, 'admin', 'admin/*')) {
            return self::source();
        }
        // A member's saved choice follows the account; before signing in, the browser remembers it.
        $saved = $request->user()?->account_preferences['language'] ?? null;
        foreach (config('translation.locales') as $code => $locale) {
            if ($saved === $locale['preference']) {
                return $code;
            }
        }
        $cookie = $request->cookie(self::COOKIE);

        return is_string($cookie) && self::supported($cookie) ? $cookie : self::source();
    }

    public static function supported(string $code): bool
    {
        return array_key_exists($code, config('translation.locales'));
    }

    private static function source(): string
    {
        return config('translation.source');
    }
}
