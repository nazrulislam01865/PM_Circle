<?php

namespace App\Support\Admin;

use App\Domain\Billing\Policies\FreeRelease;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Models\HomePageContent;
use Illuminate\Support\Facades\Cache;

final class PublicPageContent
{
    /** Only pages with real public consumers are exposed. */
    public const SECTION_PAGES = [
        'launch-content' => ['title' => 'Coming Soon page sections', 'href' => '/coming-soon'],
        'simulator-catalog' => ['title' => 'Exam simulator catalogue sections', 'href' => '/simulators'],
        'simulator-previews' => ['title' => 'Exam simulator preview sections', 'href' => '/simulators/project'],
        'help-guides' => ['title' => 'Help guide sections', 'href' => '/help-center?view=guides'],
        'explore-menu' => ['title' => 'Explore menu content', 'href' => '/'],
        'daily-challenge' => ['title' => 'Daily Challenge page control', 'href' => '/daily-challenge'],
        'newsroom' => ['title' => 'Newsroom page control', 'href' => '/newsroom'],
        'community-public' => ['title' => 'Community page control', 'href' => '/community'],
        'public-search' => ['title' => 'Public Search control', 'href' => '/search'],
        'member-directory' => ['title' => 'Member Directory page control', 'href' => '/members'],
        'discover-pm-public' => ['title' => 'Discover Project Management control', 'href' => '/discover-pm'],
        'policy-centre' => ['title' => 'Policy Centre control', 'href' => '/terms?view=policies'],
        'browser-data' => ['title' => 'Cookies & local data control', 'href' => '/terms?view=browser-data'],
        'how-to-purchase' => ['title' => 'Payments page control', 'href' => '/how-to-purchase'],
        'public-support' => ['title' => 'Public Help & Complaints control', 'href' => '/help-center'],
    ];

    public static function editorPages(): array
    {
        return [...array_keys(self::SECTION_PAGES), 'about', 'trends', 'insights', 'compare-plans', 'refund-policy', 'explore-ai', 'ai-resume-assistant'];
    }

    public static function defaults(string $page): array
    {
        if (isset(self::SECTION_PAGES[$page])) return self::jsonDefaults($page);
        $defaults = match ($page) {
            'compare-plans', 'refund-policy', 'explore-ai', 'ai-resume-assistant' => json_decode(file_get_contents(resource_path('js/data/'.$page.'.json')), true, 512, JSON_THROW_ON_ERROR),
            'about' => [
                'banner' => ['title' => 'About PMwaypoint', 'description' => 'Learn, practise and connect with people who manage projects.', 'image' => null, 'imageAlt' => null],
                'intro' => ['enabled' => true, 'title' => 'Built around real project work', 'description' => 'PMwaypoint by ITQAN Consulting is a learning and practice community for project professionals in Bangladesh. It brings project management courses, exam practice and peer discussions into one place, whether you are starting out or already leading projects.'],
                'features' => ['enabled' => true, 'title' => 'What you can do on PMwaypoint', 'cards' => [
                    ['title' => 'Learn', 'iconImage' => null, 'description' => 'Build practical skills in project planning, communication and delivery.', 'linkLabel' => 'Browse courses', 'href' => '/learning'],
                    ['title' => 'Practise', 'iconImage' => null, 'description' => 'Work through realistic scenarios and prepare for certification with timed practice.', 'linkLabel' => 'Browse exam simulators', 'href' => '/simulators'],
                    ['title' => 'Connect', 'iconImage' => null, 'description' => 'Discuss how others handle project challenges and join community events.', 'linkLabel' => 'Browse events', 'href' => '/events'],
                ]],
                'company' => ['enabled' => true, 'title' => 'Developed by ITQAN Consulting', 'description' => 'The platform draws on ITQAN’s work in project delivery, consulting and training. AI tools support activities like résumé review and interview practice, while practical examples and peer discussion help members put ideas to work.', 'linkLabel' => 'Visit ITQAN Consulting', 'href' => 'https://www.itqanconsulting.com/'],
            ],
            'trends' => [
                'banner' => ['title' => 'Insights', 'description' => 'AI-curated news, trends, and career insights shaping how we work.'],
                'listing' => ['searchLabel' => 'Search news', 'searchPlaceholder' => 'Search news, trends, or topics', 'topicLabel' => 'Topic', 'allTopics' => 'All topics', 'searchAction' => 'Search', 'clearAction' => 'Clear filters', 'emptyText' => 'No reports match your filters.'],
                'detail' => ['noticeTitle' => 'Note', 'sourceTitle' => 'Source', 'sampleNoticeTitle' => 'AI-generated sample report', 'sampleNoticeText' => 'This article is illustrative. It may contain inaccuracies. Verify claims against current job listings, employer information and original sources before making career decisions.', 'noticeText' => 'This article is provided for learning and information purposes. Please verify key information from the original sources before making career or business decisions.', 'relatedTitle' => 'Related News & Reports', 'allReportsLabel' => 'All career reports', 'relatedEnabled' => true, 'commentsEnabled' => true, 'saveEnabled' => true, 'shareEnabled' => true],
            ],
        };
    
        return match ($page) {
            'trends' => array_replace_recursive($defaults, self::jsonDefaults('insights-public')),
            'compare-plans' => array_replace($defaults, self::jsonDefaults('growth-membership-public')),
            default => $defaults,
        };
    }

    private static function jsonDefaults(string $name): array
    {
        return json_decode(file_get_contents(resource_path('js/data/'.$name.'.json')), true, 512, JSON_THROW_ON_ERROR);
    }

    public static function scalarSection(string $page, string $section): ?array
    {
        $additionalAi = match ($page) {
            'explore-ai' => in_array($section, ['philosophy', 'journey', 'capabilities', 'experiences', 'trust'], true),
            'ai-resume-assistant' => $section === 'entry',
            default => false,
        };
        if (! isset(self::SECTION_PAGES[$page]) && $page !== 'trends' && ! $additionalAi && ! ($page === 'compare-plans' && str_starts_with($section, 'growth-'))) return null;

        return self::defaults($page)[$section] ?? abort(404);
    }

    public static function hasManagedImage(string $page, string $section): bool
    {
        $shape = self::scalarSection($page, $section);

        foreach ($shape ?? [] as $key => $value) {
            if (self::isMediaField($key, $value)) return true;
        }
        return false;
    }

    public static function isMediaField(string $key, mixed $default): bool
    {
        return $key === 'image' || preg_match('/(?:Image|Icon)$/D', $key) === 1
            || ($key === 'icon' && ($default === null || $default === ''));
    }

    public static function key(string $page): string
    {
        return 'public_'.$page;
    }

    public static function resolve(string $page, array $stored): array
    {
        // Replace entire section arrays so removed repeatable cards cannot reappear.
        if ($page === 'explore-ai') $stored = AiOverviewPresentation::normalizeStored($stored);
        $defaults = self::defaults($page);
        foreach ($defaults as $section => $fields) {
            if (is_array($stored[$section] ?? null)) $defaults[$section] = array_replace($fields, array_intersect_key($stored[$section], $fields));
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
        $published = app(ModuleAccess::class)->published();
        $freeLaunch = FreeRelease::active();
        $features = array_column(ModuleAccess::definitions(), null, 'name');
        $custom = \App\Models\Plan::query()->whereNotIn('code', ModuleAccess::LEGACY_CODES)
            ->whereNotNull('first_published_at')->where('active',true)->where('signup_visible',true)->pluck('code')->all();
        // The editable page predates two policy label changes. Resolve the legacy
        // defaults, but leave truly custom rows and labels under the editor's control.
        $aliases = ['Included AI tokens' => 'Included AI credits', 'Career Trends' => 'Newsroom'];
        foreach (['community','learning','exams','career','ai-support'] as $section) {
            foreach ($content[$section]['rows'] as &$row) {
                // Only approved public plans may leave the server, including in Inertia JSON.
                $cells = array_intersect_key((array)($row['plan_values'] ?? []), array_flip($custom));
                if ($cells === []) unset($row['plan_values']);
                else $row['plan_values'] = $cells;
                $label = $row['label'];
                $feature = $features[$aliases[$label] ?? $label] ?? null;
                if (! $feature) continue;
                $key = $feature['key'];
                if ($label === 'Career Trends') $row['label'] = 'Newsroom';
                foreach (['free','plus','pro'] as $index => $plan) {
                    if (! isset($published[$key][$index])) continue;
                    $value = $published[$key][$index];
                    $row[$plan] = match ($feature['kind']) {
                        'number' => number_format($value).' '.($index === 0 ? 'once' : '/ month'),
                        'options' => $value === [] ? 'Not Included' : implode(' + ', array_map(fn ($i) => $feature['options'][$i], $value)),
                        default => $value ? $feature['options'][0] : 'Not Included',
                    };
                }
                foreach ($custom as $plan) {
                    // Known capability rows always use the published matrix, never editorial claims.
                    $value = $published[$key][$plan] ?? ModuleAccess::unsetValue($feature['kind']);
                    $cell = match ($feature['kind']) {
                        'number' => 'Set by the administrator',
                        'options' => $value === [] ? 'Not Included' : implode(' + ',array_map(fn($i) => $feature['options'][$i], $value)),
                        default => $value ? $feature['options'][0] : 'Not Included',
                    };
                    if ($freeLaunch && (($key === 'refill') || (str_starts_with($key, 'exam_') && ! FreeRelease::permits($plan,'release_pmp')))) $cell = 'Not Included';
                    $row['plan_values'][$plan] = $cell;
                }
                if (! $freeLaunch) continue;
                // The public comparison is not a grant. No prospective credit totals
                // or individual member allowances are published to guests.
                if ($key === 'tokens') {
                    $row['label'] = 'AI allowance';
                    $row['description'] = 'Your available amount and renewal period are shown in Plan & usage.';
                    $row['free'] = $row['plus'] = $row['pro'] = 'Set by the administrator';
                } elseif ($key === 'lesson_ai' && strcasecmp($row['free'], 'Not Included') !== 0) {
                    $row['free'] = 'Subject to individual access and AI allowance';
                } elseif ($key === 'refill') {
                    $row['description'] = 'Refills are not available during this release.';
                    $row['free'] = 'Not Included';
                } elseif ($key === 'resume_ai') {
                    $row['free'] = MemberFeatureAccess::resumeAi('free')
                        ? 'Subject to configured access and AI allowance' : 'Not Included';
                } elseif ($key === 'interview' || $key === 'interview_feedback') {
                    $available = MemberFeatureAccess::interviewCounts('free') !== []
                        && ($key === 'interview' || ModuleAccess::enabled('free', 'interview_feedback', false));
                    $row['free'] = $available ? 'Subject to configured access and AI allowance' : 'Not Included';
                } elseif ($key === 'course_browse' && ! FreeRelease::permits('free', 'release_course_starting_point')) {
                    $row['description'] = 'Search and filter courses.';
                } elseif (in_array($key, ['exam_browse', 'exam_practice', 'exam_mock', 'exam_review', 'exam_analytics', 'exam_ai'], true)) {
                    $examAvailable = FreeRelease::permits('free', 'release_pmp') && ModuleAccess::enabled('free', 'exam_browse')
                        && ($key === 'exam_browse' || MemberFeatureAccess::allowsExamSample('free') || MemberFeatureAccess::allowsExamSimulator('free'));
                    if ($key === 'exam_ai') {
                        $examAvailable = $examAvailable && MemberFeatureAccess::allowsExamSimulator('free')
                            && ModuleAccess::enabled('free', 'exam_review') && ModuleAccess::enabled('free', 'exam_ai', false);
                        if ($examAvailable) $row['free'] = 'Subject to configured access and AI allowance';
                    }
                    if (! $examAvailable) $row['free'] = 'Not Included';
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
