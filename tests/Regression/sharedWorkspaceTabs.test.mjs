import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const css = read('resources/css/pm-workspace-tabs.css');
const pages = [
    'components/learning/CourseDetail.tsx',
    'components/exam/PmpWorkspacePanels.tsx',
    'components/exam/PmpReviewExplanation.tsx',
    'components/exam/ExamShared.tsx',
    'pages/scenarios/Index.tsx',
    'components/profile/ProfileWorkspaceHeader.tsx',
    'components/community/FeedScopeTabs.tsx',
    'pages/community/Feed.tsx',
    'pages/members/Directory.tsx',
    'pages/members/Show.tsx',
    'pages/settings/account.tsx',
    'components/dashboard/MemberSettingsPage.tsx',
    'components/home/v2/HomeHero.tsx',
    'pages/account/Achievements.tsx',
];
for (const file of pages) test(`${file} uses the shared tab contract`, () => {
    const source = read(`resources/js/${file}`);
    assert.match(source, /pm-workspace-tabs/);
    assert.match(source, /pm-workspace-tab(?:\W|$)/);
    assert.match(source, /aria-hidden="true"/);
    assert.match(source, /aria-current|aria-selected|aria-pressed/);
});

test('the central contract uses course typography, icons, focus and a local scroll rail', () => {
    assert.match(css, /gap: var\(--s5\)/);
    assert.match(css, /min-height: var\(--control-touch\)/);
    assert.match(css, /font: var\(--pm-guide-weight-control\) var\(--pm-guide-text-control\)\/var\(--pm-guide-line-control\) var\(--pm-guide-font\)/);
    assert.match(css, /border-bottom: 3px solid transparent/);
    assert.match(css, /border-bottom-color: var\(--pm-guide-blue\)/);
    assert.match(css, /width: var\(--icon\); height: var\(--icon\)/);
    assert.match(css, /outline-offset: -3px/);
    assert.match(css, /max-width: 100%/);
    assert.match(css, /overflow-x: auto/);
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
    assert.match(read('resources/css/app.css'), /@import '\.\/pm-workspace-tabs\.css';\s*$/);
    assert.doesNotMatch(read('resources/css/pm-learning-course-detail.css'), /\.pm-course-detail-tab\s*\{/);
});

test('member home and community use shared feed scopes without extra requests or visibility changes', () => {
    const feed = read('resources/js/components/community/FeedScopeTabs.tsx');
    assert.match(feed, /counts\.saved > 0/);
    assert.match(feed, /counts\.hidden > 0/);
    assert.match(feed, /showPrivate \?/);
    assert.match(feed, /href=\{hrefFor\(scope.value\)\}/);
    assert.match(feed, /preserveScroll\s+only=\{only\}/);
    assert.match(read('resources/js/components/dashboard/DashboardFeed.tsx'), /<FeedScopeTabs/);
    assert.match(read('resources/js/pages/community/Feed.tsx'), /<FeedScopeTabs/);
});

test('achievements uses tabs for views but preserves normal action buttons', () => {
    const page = read('resources/js/pages/account/Achievements.tsx');
    const nav = page.split('<nav ref={tabsRef}')[1].split('</nav>')[0];
    assert.match(nav, /onClick=\{\(\) => navigate\(key\)\}/);
    assert.match(nav, /aria-current=\{view === key/);
    assert.doesNotMatch(nav, /pm-button/);
    assert.match(page, /const outline = 'pm-button pm-button-sm pm-button-outline'/);
});

test('PMP tabs keep keyboard navigation and settings keep save-state protection', () => {
    const pmp = read('resources/js/components/exam/PmpWorkspacePanels.tsx');
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) assert.ok(pmp.includes(key));
    assert.match(pmp, /aria-controls="pmp-dashboard-content"/);
    assert.match(pmp, /tabIndex=\{active === tab.id \? 0 : -1\}/);
    assert.match(pmp, /items\?\.\[nextIndex\]\?\.focus\(\)/);
    assert.doesNotMatch(pmp, /pm-pmp-tab-divider/);
    const settings = read('resources/js/pages/settings/account.tsx');
    assert.match(settings, /disabled=\{saving\} onClick=\{\(\) => selectSection\(index\)\}/);
    assert.match(settings, /sectionIcons\[icon\] \?\? Settings/);
});
