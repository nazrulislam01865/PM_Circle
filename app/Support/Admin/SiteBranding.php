<?php

namespace App\Support\Admin;

use App\Models\HomePageContent;
use App\Support\RequestMemo;
use Illuminate\Support\Facades\Cache;

/** Single cached identity for every public, member and administration surface. */
final class SiteBranding
{
    public const KEY = 'site_branding';

    public const ASSET_FIELDS = ['logo', 'favicon', 'footer_logo', 'login_artwork', 'signup_artwork'];

    private const CACHE_KEY = 'pmwaypoint:site-branding:v5';

    public const NAME = 'PMwaypoint';

    public static function load(): array
    {
        return RequestMemo::remember(self::CACHE_KEY, fn () => \App\Support\Home\PublicHomepageCache::configuration(self::CACHE_KEY, 300, function (): array {
            $record = HomePageContent::query()->where('key', self::KEY)->first(['content', 'revision']);
            $content = $record?->content ?? [];
            $footerLogo = self::url($content['footer_logo_path'] ?? null, '');

            return [
                'name' => self::NAME,
                'logo_url' => self::url($content['logo_path'] ?? null, '/images/branding/pmwaypoint.png'),
                'footer_logo_url' => $footerLogo,
                'custom_footer_logo' => $footerLogo !== '',
                'login_artwork_url' => self::url($content['login_artwork_path'] ?? null, ''),
                'signup_artwork_url' => self::url($content['signup_artwork_path'] ?? null, ''),
                'favicon_url' => self::url($content['favicon_path'] ?? null, '/favicon.svg?v=pmwaypoint-1'),
                'apple_icon_url' => self::url($content['favicon_path'] ?? null, '/apple-touch-icon.png?v=pmwaypoint-1'),
                // An uploaded logo is complete artwork, never a symbol plus generated copy.
                'logo_mode' => ! empty($content['logo_path']) ? 'wordmark' : 'symbol',
                'custom_logo' => ! empty($content['logo_path']),
                'custom_favicon' => ! empty($content['favicon_path']),
                'revision' => (int) ($record?->revision ?? 0),
            ];
        }));
    }

    private static function url(?string $path, string $fallback): string
    {
        return $path && preg_match('#^branding/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|svg)$#D', $path)
            ? '/storage/'.$path : $fallback;
    }

    public static function clearCache(): void
    {
        RequestMemo::forget(self::CACHE_KEY);
        Cache::forget(self::CACHE_KEY);
    }
}
