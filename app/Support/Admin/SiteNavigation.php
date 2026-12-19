<?php

namespace App\Support\Admin;

use App\Models\MasterDataOption;
use Illuminate\Support\Facades\Cache;

final class SiteNavigation
{
    private const CACHE_KEY = 'pmwaypoint:site-navigation';

    /** Saved destinations of the retired Insights module, under each of its former addresses. */
    public const REPLACED_BY_NEWSROOM = ['/insights', '/home/insights', '/pm-trends', '/home/pm-trends'];

    private const DEFAULTS = [
        'header' => [
            ['href' => '/daily-challenge', 'label' => 'Daily Challenge'],
            ['href' => '/community', 'label' => 'Community Feed'],
            ['href' => '/learning', 'label' => 'Learn & Practice'],
            ['href' => '/members', 'label' => 'Members'],
            ['href' => '/newsroom', 'label' => 'Newsroom'],
        ],
        'footer' => [
            ['href' => '/about', 'label' => 'About'],
            ['href' => '/community', 'label' => 'Community guidelines'],
            ['href' => '/privacy', 'label' => 'Privacy'],
            ['href' => '/terms', 'label' => 'Terms'],
        ],
    ];

    /** Menu-only data. Never expose other master-data categories publicly. */
    public static function links(): array
    {
        $links = \App\Support\Home\PublicHomepageCache::configuration(self::CACHE_KEY, 300, static function (): array {
            $items = MasterDataOption::query()
                ->whereIn('category', ['header_menu', 'footer_menu'])
                ->orderBy('sort_order')->orderBy('id')
                ->get(['category', 'value', 'label', 'is_active']);
            $links = [];
            foreach (['header' => 'header_menu', 'footer' => 'footer_menu'] as $group => $category) {
                $rows = $items->where('category', $category);
                $links[$group] = $rows->isEmpty() ? self::DEFAULTS[$group]
                    : $rows->where('is_active', true)->map(fn (MasterDataOption $item) => [
                        'href' => $item->value, 'label' => $item->label,
                    ])->values()->all();
            }

            return $links;
        });

        foreach ($links as &$group) {
            foreach ($group as &$link) {
                if (in_array($link['href'], self::REPLACED_BY_NEWSROOM, true)) {
                    $link['href'] = '/newsroom';
                    $link['label'] = 'Newsroom';
                }
            }
            unset($link);
            // A menu that already lists Newsroom must not show it twice.
            $group = collect($group)->unique('href')->values()->all();
        }
        unset($group);
        // Also filter previously cached and administrator-configured Careers destinations.
        return array_map(static fn (array $group): array => array_values(array_filter(
            $group,
            static function (array $link): bool {
                $path = rtrim((string) parse_url($link['href'], PHP_URL_PATH), '/');

                return $path !== '/careers' && ! str_starts_with($path, '/careers/');
            },
        )), $links);
    }

    public static function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
