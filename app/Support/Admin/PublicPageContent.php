<?php

namespace App\Support\Admin;

use App\Models\HomePageContent;
use Illuminate\Support\Facades\Cache;

final class PublicPageContent
{
    public static function defaults(string $page): array
    {
        return match ($page) {
            'compare-plans', 'refund-policy', 'explore-ai', 'ai-resume-assistant' => json_decode(file_get_contents(resource_path('js/data/'.$page.'.json')), true, 512, JSON_THROW_ON_ERROR),
            'about' => [
                'banner' => ['title' => 'About PMwaypoint', 'description' => 'Learn, practise and connect with people who manage projects.'],
                'intro' => ['enabled' => true, 'title' => 'Built around real project work', 'description' => 'PMwaypoint by ITQAN Consulting is a learning and practice community for project professionals in Bangladesh. It brings project management courses, exam practice and peer discussions into one place, whether you are starting out or already leading projects.'],
                'features' => ['enabled' => true, 'title' => 'What you can do on PMwaypoint', 'cards' => [
                    ['title' => 'Learn', 'description' => 'Build practical skills in project planning, communication and delivery.', 'linkLabel' => 'Browse courses', 'href' => '/learning'],
                    ['title' => 'Practise', 'description' => 'Work through realistic scenarios and prepare for certification with timed practice.', 'linkLabel' => 'Browse exam simulators', 'href' => '/simulators'],
                    ['title' => 'Connect', 'description' => 'Discuss how others handle project challenges and join community events.', 'linkLabel' => 'Browse events', 'href' => '/events'],
                ]],
                'company' => ['enabled' => true, 'title' => 'Developed by ITQAN Consulting', 'description' => 'The platform draws on ITQAN’s work in project delivery, consulting and training. AI tools support activities like résumé review and interview practice, while practical examples and peer discussion help members put ideas to work.', 'linkLabel' => 'Visit ITQAN Consulting', 'href' => 'https://www.itqanconsulting.com/'],
            ],
            'trends' => [
                'banner' => ['title' => 'Insights', 'description' => 'AI-curated news, trends, and career insights shaping how we work.'],
                'listing' => ['searchLabel' => 'Search news', 'searchPlaceholder' => 'Search news, trends, or topics', 'topicLabel' => 'Topic', 'allTopics' => 'All topics', 'searchAction' => 'Search', 'clearAction' => 'Clear filters', 'emptyText' => 'No reports match your filters.'],
                'detail' => ['noticeTitle' => 'Note', 'sourceTitle' => 'Source', 'sampleNoticeTitle' => 'AI-generated sample report', 'sampleNoticeText' => 'This article is illustrative. It may contain inaccuracies. Verify claims against current job listings, employer information and original sources before making career decisions.', 'noticeText' => 'This article is provided for learning and information purposes. Please verify key information from the original sources before making career or business decisions.', 'relatedTitle' => 'Related News & Reports', 'allReportsLabel' => 'All career reports', 'relatedEnabled' => true, 'commentsEnabled' => true, 'saveEnabled' => true, 'shareEnabled' => true],
            ],
        };
    }

    public static function key(string $page): string
    {
        return 'public_'.$page;
    }

    public static function resolve(string $page, array $stored): array
    {
        // Replace entire section arrays so removed repeatable cards cannot reappear.
        $defaults = self::defaults($page);
        foreach ($defaults as $section => $fields) {
            if (is_array($stored[$section] ?? null)) $defaults[$section] = array_replace($fields, array_intersect_key($stored[$section], $fields));
        }
        if ($page === 'trends') {
            $defaults['banner']['title'] = 'Insights';
            if ($defaults['banner']['description'] === 'Weekly reports on project management, business analysis, technology, AI and other topics shaping how we work.') $defaults['banner']['description'] = 'AI-curated news, trends, and career insights shaping how we work.';
            if ($defaults['listing']['searchLabel'] === 'Search reports') $defaults['listing']['searchLabel'] = 'Search news';
            if ($defaults['listing']['searchPlaceholder'] === 'Search titles or topics') $defaults['listing']['searchPlaceholder'] = 'Search news, trends, or topics';
        }
        return $defaults;
    }

    public static function load(string $page): array
    {
        return Cache::remember('pmwaypoint:public-page:'.$page, 300, fn () => self::resolve($page,
            HomePageContent::query()->where('key', self::key($page))->first(['content'])?->content ?? []));
    }

    public static function membershipComparison(): array
    {
        $content = self::load('compare-plans');
        $published = app(\App\Domain\Billing\Queries\ModuleAccess::class)->published();
        if ($published === null) return $content;
        $features = array_column(\App\Domain\Billing\Queries\ModuleAccess::definitions(), null, 'name');
        foreach (['community','learning','exams','career','ai-support'] as $section) {
            foreach ($content[$section]['rows'] as &$row) {
                $feature = $features[$row['label']] ?? null;
                if (! $feature) continue;
                foreach (['free','plus','pro'] as $index => $plan) {
                    $value = $published[$feature['key']][$index];
                    $row[$plan] = match ($feature['kind']) {
                        'number' => number_format($value).' '.($index === 0 ? 'once' : '/ month'),
                        'options' => $value === [] ? 'Not Included' : implode(' + ', array_map(fn ($i) => $feature['options'][$i], $value)),
                        default => $value ? $feature['options'][0] : 'Not Included',
                    };
                }
            }
            unset($row);
        }
        return $content;
    }

    public static function clear(string $page): void
    {
        Cache::forget('pmwaypoint:public-page:'.$page);
    }
}
