import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const header = read('resources/js/components/dashboard/MemberTopHeader.tsx');
const layout = read('resources/js/layouts/pm/MemberDashboardLayout.tsx');
const accountMenu = read('resources/js/components/dashboard/DashboardHeader.tsx');
const css = read('resources/css/pm-member-top-header.css');

test('member header reuses the public home header markup, in the prototype order, with no role chip or reminder strip', () => {
    assert.match(header, /className="pm-page-shell pm-home-v2-shell pm-member-top-host"/);
    assert.match(header, /className="pm-v2-header pmw-head growth-nav pm-member-compact-header pm-member-top-header"/);
    assert.match(header, /className="pm-v2-container pm-v2-header-inner"/);
    const labels = [...header.matchAll(/label: '([^']+)'/g)].map(match => match[1]);
    assert.deepEqual(labels, ['Home', 'Daily Challenge', 'News & Insights', 'Community', 'Courses', 'AI at PMwaypoint']);
    assert.match(header, /\{exploreCopy\.headerLabel\} <ChevronDown/);
    assert.doesNotMatch(header, /Role:|growth-role/);
    assert.doesNotMatch(header, /MemberHeaderSlider|Welcome back/);
    assert.match(header, /<DashboardHeader /, 'language switch, notifications and avatar come from DashboardHeader');
    assert.match(accountMenu, /<LanguageSwitcher\/>\s*<NotificationBell\/>/);
    assert.match(header, /className="pm-v2-menu-toggle"[^>]*aria-expanded=\{menuOpen\} aria-controls=\{navId\}/);
});

test('Explore and the phone bar are the public components, under the same visibility and plan rules', () => {
    assert.match(header, /<PublicExploreDialog id=\{exploreId\} member opener=\{exploreOpener\}/);
    assert.doesNotMatch(header, /pm-member-explore-panel/);
    assert.match(header, /<MobileNavigationRail className="pm-member-top-rail"/);
    assert.match(read('resources/js/components/home/v2/HomeHeader.tsx'), /<MobileNavigationRail /, 'the public header uses the same bar');
    assert.match(read('resources/js/pages/exam/Take.tsx'), /authenticatedMemberNavigation/);
    assert.match(read('resources/js/components/pm/SiteHeader.tsx'), /<MemberTopHeader dashboard=\{memberShell\} rail=\{false\}\/>/);
    assert.match(header, /const visible = \(href: string\) => available\(href\) && \(!href\.startsWith\('\/newsroom'\) \|\| newsroomVisible\)/);
    assert.match(header, /!memberRouteAllowed\(access, item\.href\)\) return <MemberAccessLink/);
    assert.match(header, /renderLink=\{\(item, content\) => memberRouteAllowed\(access, item\.href\) \? undefined/);
    const accountDialog = read('resources/js/components/dashboard/MemberAccountDialog.tsx');
    assert.match(accountMenu, /aria-haspopup="dialog" aria-expanded=\{menuOpen\} aria-label="Your account"/);
    assert.match(accountMenu, /<MemberAccountDialog name=\{accountName\} role=\{role\}[^\n]*visible=\{available\}/);
    assert.match(accountDialog, /<MemberModal title="Your account"/);
    const notifications = read('resources/js/components/notifications/NotificationBell.tsx');
    assert.match(notifications, /open && !admin && <MemberModal id="pm-notification-dropdown" title="Notifications"/);
    assert.match(notifications, /View all notifications<\/Link>\s*<\/MemberModal>/);
    assert.match(notifications, /open && admin && <div id="pm-notification-dropdown"/, 'admin keeps its dropdown');
    assert.match(accountMenu, /<MemberModal id="pm-member-search-panel" title="Search PMwaypoint" closeLabel="Close search"/);
    assert.match(accountMenu, /const popularSearches = \['AI', 'Project management', 'Career'\]/);
    assert.match(accountMenu, /className="pm-member-search-submit"[^>]*>Search<\/button>/);
    assert.match(accountDialog, /memberAccountLinks\.filter\(item => visible\(item\.href\)\)/);
    assert.match(accountDialog, />Sign out<\/InertiaLink>/);
    const links = read('resources/js/components/pm/memberAccountLinks.ts');
    assert.deepEqual([...links.matchAll(/label: '([^']+)'/g)].map(m => m[1]), ['My profile', 'My Growth', 'AI Resume Builder', 'AI Interview Prep', 'My Learning', 'AI Usage', 'Saved content', 'Account settings', 'Privacy', 'Compare plans', 'Billing', 'Help & complaints']);
    assert.match(read('resources/js/layouts/pm/GrowthLayout.tsx'), /memberAccountLinks\.map/, 'Growth pages use the same account list');
    const explore = read('resources/js/components/pm/explore-menu.ts');
    for (const href of ['/dashboard/learning/certificates', '/saved-courses', '/dashboard?growth=milestones', '/dashboard/features/achievements', '/members', '/saved-posts', '/activity-log'])
        assert.ok(explore.includes(`href:'${href}'`), `${href} is reachable from the member Explore dialog`);
    assert.match(explore, /concat\(member \? memberOnly/, 'extra cards are member-only');
});

test('member shell has the header on top, the page on the public rail and one full-width footer', () => {
    assert.match(layout, /pm-member-sidebar-layout pm-member-top-layout/);
    assert.doesNotMatch(layout, /DashboardSidebar|MemberCompactHeader/);
    assert.match(layout, /<\/div>\s*<SiteFooter member memberLead=\{help\}\/>\s*<\/div>;/);
    assert.match(css, /\.pm-member-top-layout > \.pm-member-top-host \{ display: contents; \}/);
    assert.match(css, /\.pm-member-top-layout \.pm-member-top-header \{[^}]*position: sticky;/s);
    assert.match(css, /\.pm-app\.pm-member-top-layout \.pm-dash-body \{ --pm-member-body-rail: var\(--pm-member-top-rail\); \}/);
    assert.match(css, /@media \(max-width: 800px\) \{[^}]*:has\(\.pm-member-top-rail\) \.pm-member-top-header \.pm-v2-menu-toggle \{ display: none; \}/);
});

test('the member footer is one bar: Help Centre leads it, with the saved copyright and policy links unchanged', () => {
    const siteFooter = read('resources/js/components/pm/SiteFooter.tsx');
    const memberFooter = read('resources/js/components/pm/MemberFooter.tsx');
    assert.match(layout, /available\('\/help-center'\) \? <MemberAccessLink href="\/help-center" label="Help Centre"/);
    assert.match(layout, /<SiteFooter member memberLead=\{help\}\/>/);
    assert.match(siteFooter, /<MemberFooter content=\{content\} lead=\{memberLead\}\/>/);
    assert.doesNotMatch(siteFooter, /components\/dashboard\//, 'the shared footer stays free of member code for guest pages');
    assert.match(memberFooter, /\{lead \? <div className="pm-member-footer-start">\{lead\}\{copyright\}<\/div> : copyright\}/);
    assert.match(memberFooter, /content\.member_links\.map/);
    assert.match(read('resources/js/pages/admin/SiteFooterEditor.tsx'), /<MemberFooter content=\{data\}\/>/);
});
