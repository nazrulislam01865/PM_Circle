<?php

namespace App\Services\Learning;

use App\Support\RequestMemo;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

final class CatalogSettings
{
    private const CACHE_KEY = 'pmwaypoint:learning-catalog-settings:v1';

    public const DEFAULTS = [
        'title' => 'Learn & Practice',
        'description' => 'Find project management courses for your role, your goals, and the work you do.',
        'starting_enabled' => true,
        'starting_title' => 'Find Your Starting Point',
        'starting_description' => 'Find courses that match your learning goals, available study time and access preferences.',
        'starting_button' => 'Find my starting point',
        'topics_enabled' => true,
        'search_placeholder' => 'Agile, risk or stakeholder',
        'detail_button' => 'View details',
        'empty_title' => 'No matching courses',
        'empty_description' => 'Try changing your search or filters.',
    ];

    public function get(): array
    {
        return RequestMemo::remember(self::CACHE_KEY, fn () => \App\Support\Home\PublicHomepageCache::configuration(self::CACHE_KEY, 3600, static function (): array {
            $stored = DB::table('learning_catalog_settings')->where('id', 1)->value('content');
            $settings = array_replace(self::DEFAULTS, array_intersect_key(json_decode($stored ?? '{}', true) ?: [], self::DEFAULTS));
            if (in_array($settings['starting_description'], [
                'Answer three questions to get a course recommendation from this catalog.',
                'Get a suggested course based on your goals and available study time.',
                'Find courses that match your career level, topic and access preferences.',
            ], true)) {
                $settings['starting_description'] = self::DEFAULTS['starting_description'];
            }
            return $settings;
        }));
    }

    public function save(array $data): void
    {
        $now = now();
        DB::table('learning_catalog_settings')->upsert([['id' => 1, 'content' => json_encode($data, JSON_THROW_ON_ERROR), 'created_at' => $now, 'updated_at' => $now]], ['id'], ['content', 'updated_at']);
        DB::afterCommit(static function (): void {
            RequestMemo::forget(self::CACHE_KEY);
            Cache::forget(self::CACHE_KEY);
        });
    }
}
