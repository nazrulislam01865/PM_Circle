<?php

namespace App\Support\Admin;

/** The single presentation schema for the public and compact member footers. */
final class SiteFooterContent
{
    public const KEY = 'footer_v2';

    public const SOCIAL_ICONS = ['facebook', 'instagram', 'youtube', 'linkedin', 'globe', 'mail', 'link', 'message-circle', 'github', 'twitter'];

    private const PUBLIC_LINK_ADDITIONS = [
        'Company' => [
            ['label' => 'Help & Support', 'href' => '/help-center'],
        ],
        'Learning' => [
            ['label' => 'Discover Project Management', 'href' => '/discover-pm'],
            ['label' => 'AI Resume Assistant', 'href' => '/ai-resume-assistant'],
            ['label' => 'CSM Exam Simulator', 'href' => '/simulators/scrum'],
        ],
        'Community' => [
            ['label' => 'Members', 'href' => '/members'],
        ],
    ];

    /** One-time backfill of existing admin-managed columns; never used on a page request. */
    public static function addMissingPublicLinks(array $footer): array
    {
        $destinations = [];
        $remember = static function (array $links) use (&$destinations): void {
            foreach ($links as $link) {
                $href = $link['href'] ?? '';
                if (is_string($href) && $href !== '') {
                    $destinations[rtrim($href, '/')] = true;
                }
            }
        };
        foreach ($footer['columns'] ?? [] as $column) {
            $remember($column['links'] ?? []);
        }
        $remember($footer['bottom_links'] ?? []);

        foreach (self::PUBLIC_LINK_ADDITIONS as $title => $links) {
            foreach ($footer['columns'] ?? [] as $index => $column) {
                if (strcasecmp(trim($column['title'] ?? ''), $title) !== 0) {
                    continue;
                }
                // Respect intentionally hidden/empty columns and the existing editor limit.
                if (! ($column['visible'] ?? false) || empty($column['links'])) {
                    break;
                }
                foreach ($links as $link) {
                    if (count($footer['columns'][$index]['links']) >= 16) {
                        break;
                    }
                    if (! isset($destinations[$link['href']])) {
                        $footer['columns'][$index]['links'][] = $link;
                        $destinations[$link['href']] = true;
                    }
                }
                break;
            }
        }

        return $footer;
    }

    /** One-time Explore AI link repair; leave custom labels and hidden columns intact. */
    public static function addExploreAiLink(array $footer): array
    {
        $found = false;
        $normalize = static function (array $links) use (&$found): array {
            foreach ($links as &$link) {
                $href = $link['href'] ?? '';
                $label = $link['label'] ?? '';
                if ($label === 'AI Tools' && $href === '/#pm-v2-ai') {
                    $link['href'] = $href = '/explore-ai';
                }
                if (is_string($href) && rtrim($href, '/') === '/explore-ai') {
                    $found = true;
                    if ($label === 'AI Tools') {
                        $link['label'] = 'Explore AI';
                    }
                }
            }
            unset($link);

            return $links;
        };
        foreach ($footer['columns'] ?? [] as $index => $column) {
            if (! empty($column['visible']) && ! empty($column['links'])) {
                $footer['columns'][$index]['links'] = $normalize($column['links']);
            }
        }
        if (! empty($footer['show_legal']) && isset($footer['bottom_links'])) {
            $footer['bottom_links'] = $normalize($footer['bottom_links']);
        }
        if ($found) {
            return $footer;
        }

        // Prefer the standard Learning column, or its administrator-renamed equivalent.
        foreach ([true, false] as $byTitle) {
            foreach ($footer['columns'] ?? [] as $index => $column) {
                $links = $column['links'] ?? [];
                $matches = $byTitle
                    ? strcasecmp(trim($column['title'] ?? ''), 'Learning') === 0
                    : in_array('/learning', array_column($links, 'href'), true);
                if ($matches && ! empty($column['visible']) && $links !== [] && count($links) < 16) {
                    $footer['columns'][$index]['links'][] = ['label' => 'Explore AI', 'href' => '/explore-ai'];

                    return $footer;
                }
            }
        }

        return $footer;
    }

    /** One-time removal of retired footer destinations, preserving all other settings. */
    public static function removeComingSoonLinks(array $footer): array
    {
        $removed = ['/simulators/project', '/simulators/business-analysis', '/simulators/capm', '/simulators/pmi-acp'];
        $filter = static function (array $links) use ($removed): array {
            return array_values(array_filter($links, static function (array $link) use ($removed): bool {
                $href = $link['href'] ?? '';
                $path = is_string($href) ? explode('#', $href, 2)[0] : '';

                return ! in_array(rtrim($path, '/'), $removed, true);
            }));
        };

        foreach ($footer['columns'] ?? [] as $index => $column) {
            if (isset($column['links'])) {
                $footer['columns'][$index]['links'] = $filter($column['links']);
            }
        }
        foreach (['bottom_links', 'member_links'] as $key) {
            if (isset($footer[$key])) {
                $footer[$key] = $filter($footer[$key]);
            }
        }

        return $footer;
    }

    /** Resolve former public-page placeholders in saved footer configurations. */
    public static function resolvePurchaseGuide(array $footer): array
    {
        $rename = static function (array $links): array {
            foreach ($links as &$link) {
                if (in_array($link['href'] ?? '', SiteNavigation::REPLACED_BY_NEWSROOM, true)) {
                    $link['href'] = '/newsroom';
                    $link['label'] = 'Newsroom';
                }
            }
            // Map old URLs without rewriting administrator-saved configuration.
            $seenSupport = false;
            return array_values(array_filter(array_map(static function ($link) {
                if (in_array($link['href'] ?? null, ['/contact', '/contact?view=support'], true)) {
                    $link['href'] = '/help-center';
                    if (in_array(strtolower($link['label'] ?? ''), ['contact', 'contact us'], true)) $link['label'] = 'Help & Support';
                }
                return $link;
            }, $links), static function ($link) use (&$seenSupport) {
                if (($link['href'] ?? null) !== '/help-center') return true;
                if ($seenSupport) return false;
                return $seenSupport = true;
            }));
        };
        foreach ($footer['columns'] ?? [] as $i => $column) {
            if (isset($column['links'])) $footer['columns'][$i]['links'] = $rename($column['links']);
        }
        foreach (['bottom_links','member_links'] as $key) if (isset($footer[$key])) $footer[$key] = $rename($footer[$key]);
        foreach ($footer['columns'] ?? [] as $columnIndex => $column) {
            foreach ($column['links'] ?? [] as $linkIndex => $link) {
                if (($link['label'] ?? null) === 'How to Purchase' && ($link['href'] ?? null) === '/pricing') {
                    $footer['columns'][$columnIndex]['links'][$linkIndex]['href'] = '/how-to-purchase';
                } elseif (($link['label'] ?? null) === 'AI Tools' && ($link['href'] ?? null) === '/#pm-v2-ai') {
                    $footer['columns'][$columnIndex]['links'][$linkIndex]['href'] = '/explore-ai';
                }
            }
        }

        return $footer;
    }

    public static function fromLegacy(array $legacy): array
    {
        $link = static fn (string $label, string $href): array => compact('label', 'href');
        $explore = $legacy['show_explore'] !== false;
        $support = $legacy['show_support'] !== false;
        $legal = $legacy['show_legal'] !== false;
        $columns = [
            ['title' => 'Company', 'visible' => true, 'links' => [
                ...($explore ? [$link('About Us', '/about'), $link('Testimonials', '/exam-simulator/pmp/details#learner-testimonials'), ...($legacy['show_trends'] !== false ? [$link('Newsroom', '/newsroom')] : [])] : []),
                ...($support ? self::PUBLIC_LINK_ADDITIONS['Company'] : []),
            ]],
            ['title' => 'Learning', 'visible' => true, 'links' => $explore ? [$link('Exam Simulator', '/exam-simulator/pmp'), $link('Courses', '/learning'), $link('Explore AI', '/explore-ai'), ...self::PUBLIC_LINK_ADDITIONS['Learning']] : []],
            ['title' => 'Community', 'visible' => true, 'links' => $explore ? [$link('Community Feed', '/community'), $link('Daily Challenge', '/daily-challenge'), $link('Events', '/events'), $link('Community Guidelines', '/terms#community'), ...self::PUBLIC_LINK_ADDITIONS['Community']] : []],
            ['title' => 'Plans & Policies', 'visible' => true, 'links' => [
                ...($legacy['show_membership'] !== false ? [$link('Compare Plans', '/pricing'), $link('How to Purchase', '/how-to-purchase')] : []),
                ...($legal ? [$link('Privacy Policy', '/privacy'), $link('Terms and Conditions', '/terms'), $link('Refund Policy', '/refund-policy')] : []),
            ]],
        ];
        // Preserve the currently rendered prototype and existing working visibility settings.
        // Old unused settings stay in the original footer record for rollback/review.
        $socials = [];
        foreach (['facebook' => 'Facebook', 'instagram' => 'Instagram', 'youtube' => 'YouTube', 'linkedin' => 'LinkedIn'] as $icon => $label) {
            $socials[] = ['label' => $label, 'href' => $legacy['social'][$icon] ?? '', 'icon' => $icon, 'image' => $legacy['social_icons'][$icon] ?? ''];
        }

        return [
            'brand_name' => $legacy['brand_name'], 'brand_tagline' => $legacy['brand_tagline'] ?? '', 'brand_logo' => $legacy['brand_logo'] ?? '', 'brand_href' => '/',
            'show_brand' => $legacy['show_brand'], 'show_about' => $legacy['show_about'], 'show_social' => $legacy['show_social'],
            'description' => 'Learn project management, practise for certification, and connect with peers.',
            'columns' => array_values(array_filter($columns, static fn (array $column): bool => $column['links'] !== [])),
            'socials' => $socials,
            'show_legal' => $legal, 'show_notice' => true, 'notice_label' => 'Trademark notice.',
            'legal_notice' => 'PMP®, CAPM®, PMI-ACP® and PMI-PBA® are marks of Project Management Institute, Inc. Certified ScrumMaster® (CSM) is a certification of Scrum Alliance, Inc. Certification names identify the exams covered by our independent practice materials. PMwaypoint provides community learning and exam preparation and is not affiliated with, sponsored by, or endorsed by PMI or Scrum Alliance.',
            'show_copyright' => true, 'copyright_label' => '© PMwaypoint by ITQAN', 'bottom_links' => [],
            'show_member_footer' => true, 'member_links' => [$link('Terms', '/terms'), $link('Privacy', '/privacy'), $link('Refund Policy', '/refund-policy')],
            'show_member_notice' => true, 'member_notice_label' => 'Trademark Notice',
        ];
    }
}
