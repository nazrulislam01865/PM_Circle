import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('public and auth shells share the reference rail and responsive guide gutters', () => {
    const tokens = read('resources/css/pm-design-tokens.css');
    const css = read('resources/css/pm-public-layout-consistency.css');
    assert.match(tokens, /\.pm-app\.pm-page-shell\.pm-guest-public-shell,\s*\.pm-app\.pm-auth-shell\s*\{\s*--pm-v2-container-width: var\(--pm-public-reference-rail\);\s*\}/);
    assert.match(tokens, /--pm-guide-gutter: 1\.5rem/);
    assert.match(tokens, /@media \(max-width: 540px\)[^\n]*--pm-guide-gutter: var\(--pm-guide-gutter-mobile\)/);
    assert.match(css, /\.pm-app\.pm-page-shell\.pm-guest-public-shell > main \.pm-public-compare\s*\{[^}]*max-width: 100%/);
    assert.match(tokens, /\.pm-app\.pm-member-sidebar-layout \.pm-dash-body\s*\{[^}]*--pm-v2-container-width: 100%/);
});

test('Home shows a published scenario outside the community feed and excludes private activity', () => {
    const page = read('resources/js/pages/public/Home.tsx');
    const community = read('resources/js/components/home/v2/HomeCommunity.tsx');
    const controller = read('app/Http/Controllers/PublicSite/HomeController.php');
    assert.match(page, /visible\('scenario'\)/);
    assert.doesNotMatch(community, /DailyScenarioCard|pm-v2-scenario-card|scenario\.slug|visibility\.scenario/);
    assert.match(controller, /Scenario::query\(\)->where\('status', 'published'\)->where\('published_at', '<=', now\(\)\)/);
    assert.match(controller, /orWhere\('expires_at', '>', now\(\)\)/);
    assert.doesNotMatch(controller, /scenario_reactions|scenario_responses/);
    assert.match(page, /\['community', 'members', 'skills'\]/);
    assert.match(community, /<PostCardV2/);
    assert.match(community, /<CommunitySidebar/);
    assert.match(controller, /Post::query\(\)->notHiddenBy\(\$viewerId\)->where\('posts.status', 'published'\)->where\('posts.visibility', 'public'\)/);
});
