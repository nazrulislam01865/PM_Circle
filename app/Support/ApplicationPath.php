<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** Logical application paths stay independent of the temporary public mount. */
final class ApplicationPath
{
    // Transport names are deliberately separate from logical admin URLs and permission names.
    public const ADMIN_PREFIX = 'pmwayadmin';

    public static function prefix(): string
    {
        return config('launch.enabled') ? '/home' : '';
    }

    public static function isMounted(string $path): bool
    {
        return $path === '/home' || str_starts_with($path, '/home/')
            || str_starts_with($path, '/home?') || str_starts_with($path, '/home#');
    }

    public static function canonical(string $path): string
    {
        if (self::isMounted($path)) {
            $rest = substr($path, 5);
            $path = str_starts_with($rest, '/') ? $rest : '/'.$rest;
        }

        // Existing admin links, permissions, active tabs and stored paths use /admin.
        // Translate only the exact new transport segment, preserving query strings/fragments.
        $prefix = '/'.self::ADMIN_PREFIX;
        if ($path === $prefix || preg_match('~^'.$prefix.'(?=/|[?#])~', $path)) {
            $path = preg_replace('~^'.$prefix.'(?:/dashboard)?/?(?=[?#]|$)~', '/admin', $path);
            $path = preg_replace('~^'.$prefix.'/newsroom(?=/|[?#]|$)~', '/admin/newsletter', $path);

            return preg_replace('~^'.$prefix.'(?=/|[?#]|$)~', '/admin', $path);
        }

        return $path;
    }

    /** Only call for known internal application destinations, never for arbitrary external URLs. */
    public static function url(string $path): string
    {
        if (! str_starts_with($path, '/') || str_starts_with($path, '//')) {
            return $path;
        }
        $path = preg_replace('~^/pm-trends(?=/|[?#]|$)~', '/insights', self::canonical($path));
        // Saved Insights links (menus, notifications) lead to its replacement; article slugs do not carry over.
        if (! config('insights.enabled')) $path = preg_replace('~^/insights(?:/[^?#]*)?(?=[?#]|$)~', '/newsroom', $path);
        $prefix = '/'.self::ADMIN_PREFIX;
        $path = preg_replace('~^/admin/newsletter(?=/|[?#]|$)~', $prefix.'/newsroom', $path);
        $path = preg_replace('~^/admin/?(?=[?#]|$)~', $prefix.'/dashboard', $path);
        $path = preg_replace('~^/admin(?=/|[?#]|$)~', $prefix, $path);
        if (self::prefix() === '') {
            return $path;
        }

        return self::prefix().($path === '/' ? '' : $path);
    }

    public static function requestPath(Request $request): string
    {
        $path = self::canonical('/'.ltrim($request->decodedPath(), '/'));

        return trim($path, '/') ?: '/';
    }

    public static function matches(Request $request, string ...$patterns): bool
    {
        return Str::is($patterns, self::requestPath($request));
    }

    /** Notification links can have been stored in either launch mode. */
    public static function notificationUrl(string $url): string
    {
        $origin = rtrim((string) config('app.url'), '/');
        if ($origin !== '' && str_starts_with($url, $origin.'/')) {
            $url = substr($url, strlen($origin));
        }
        if (str_starts_with($url, '/') && ! str_starts_with($url, '//')) {
            return $origin.self::url($url);
        }

        return $url;
    }
}
