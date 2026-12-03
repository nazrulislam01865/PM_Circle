import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/public/ExploreAi.tsx');
const feature = read('resources/js/components/explore-ai/ExploreAiFeature.tsx');
const data = JSON.parse(read('resources/js/data/explore-ai.json'));
const css = read('resources/css/pm-explore-ai.css');
const tokens = read('resources/css/pm-design-tokens.css');
test('public route uses shared layout without new AI API calls', () => {
    assert.match(read('routes/web.php'), /Route::get\('\/explore-ai', .*'exploreAi'\]\)->name\('explore-ai'\)/);
    assert.match(read('app/Http/Controllers/PublicSite/ContentPagesController.php'), /PublicPageContent::load\('explore-ai'\)/);
    assert.match(page, /<PublicLayout active="\/explore-ai" siteLayout homePrototype guideLayout banner=\{pageBanner\} memberBanner>/);
    assert.doesNotMatch(page + feature, /fetch\(|axios\.|dangerouslySetInnerHTML|hideFooter/);
});
test('seven feature categories, four statistics and all local photographs', () => {
    const ids = data.features.featureCards.map(feature => feature.id);
    assert.deepEqual(ids, ['exam','resume','interview','challenge','trends','courses','events']);
    assert.deepEqual(data.stats.statistics.map(stat => stat.value), ['3','88%','39%','7']);
    for (const id of ids) assert.ok(existsSync(new URL(`../../public/images/home/explore-ai/${id}.webp`, import.meta.url)));
    assert.match(feature, /<HomePhoto/);
});
test('accessible independent feature disclosure and anchors', () => {
    assert.deepEqual(data.features.featureCards.filter(feature => feature.initiallyOpen === 'yes').map(feature => feature.id), ['exam','resume','interview','challenge']);
    assert.match(page, /feature.initiallyOpen === 'yes'/);
    assert.match(feature, /aria-expanded=\{open\}/);
    assert.match(feature, /hidden=\{!open\}/);
    assert.match(feature, /aria-controls=/);
    assert.match(page, /hashchange/);
    assert.match(css, /scroll-margin-top/);
});
test('centralized typography, semantic colors and adaptive grids', () => {
    assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|font-size:\s*(?:\d|clamp\()/);
    for (const [,token] of css.matchAll(/var\((--[\w-]+)/g)) assert.ok(token === "--pm-explore-anchor-offset" || tokens.includes(`${token}:`) || read('resources/css/pm-member-sidebar-restore.css').includes(`${token}:`), token);
    assert.match(css, /@container member-workspace/);
    assert.match(css, /@media \(max-width: 33\.75rem\)/);
    assert.match(feature, /pm-guide-button/);
});
test('entry links resolve only former placeholders; custom URLs remain configurable', () => {
    assert.match(read('config/homepage-v2.php'), /'button_label' => 'Explore AI tools',\s*'button_url' => '\/explore-ai'/);
    assert.match(read('app/Support/Home/HomepagePresentation.php'), /\['button_label'\] === 'Explore AI tools' && \$page\['ai_features'\]\['button_url'\] === '\/learning'/);
    assert.match(read('app/Support/Admin/SiteFooterContent.php'), /'Explore AI', '\/explore-ai'/);
    assert.equal(JSON.parse(read('resources/js/data/ai-resume-assistant.json')).banner.parentHref, '/explore-ai');
});

test('active sidebar follows the viewport and layout changes without network requests', () => {
    assert.match(page, /getBoundingClientRect\(\)\.top > readingLine/);
    assert.match(page, /addEventListener\('scroll', scheduleSync, \{ passive: true \}\)/);
    assert.match(page, /requestAnimationFrame\(syncSection\)/);
    assert.match(page, /ResizeObserver\(scheduleSync\)/);
    assert.match(page, /scrollingElement\.scrollHeight - scrollingElement\.clientHeight - scrollingElement\.scrollTop <= 2/);
    assert.match(page, /observer\?\.disconnect\(\)/);
    assert.match(page, /removeEventListener\('scroll', scheduleSync\)/);
    assert.match(page, /aria-current=\{active === feature.id \? 'location'/);
    assert.match(css, /scroll-margin-top: var\(--pm-explore-anchor-offset\)/);
});
test('page heading hierarchy uses matching centralized typography roles', () => {
    assert.match(css, /\.pm-explore-feature-title \{ font: var\(--pm-guide-weight-h2\) var\(--pm-guide-text-h3\)\/var\(--pm-guide-line-h3\)/);
    assert.doesNotMatch(css, /\.pm-explore-stats h2 \{ font-size:/);
    assert.doesNotMatch(css, /\.pm-explore-stat h3 \{ font-size:/);
    assert.match(css, /var\(--pm-guide-card-gap\)/);
    assert.match(css, /var\(--pm-guide-card-padding\)/);
});

test('Explore AI uses canonical panel geometry, rail and shared page banner', () => {
    assert.match(css, /\.pm-app \.pm-explore-ai \.pm-panel \{ border: 1px solid var\(--pm-guide-line\); border-radius: var\(--pm-guide-radius-card\)/);
    assert.match(css, /\.pm-explore-wrap \{ width: var\(--pm-v2-container-width\); max-width: 100%/);
    assert.match(css, /\.pm-explore-ai \.pm-explore-hero p\.pm-explore-eyebrow/);
    assert.doesNotMatch(page, /pm-sim-banner pm-explore-hero/);
    assert.match(page, /title: banner\.breadcrumb \|\| banner\.metaTitle/);
    assert.match(page, /showBreadcrumb: !isMember/);
    assert.match(page, /<LegacyPageHeading><PublicPageBanner \{\.\.\.pageBanner\}\/><\/LegacyPageHeading>/);
    assert.doesNotMatch(page, /<h1\b|<nav className="pm-sim-breadcrumb"/);
    assert.match(page, /<h2 id="explore-ai-title">\{banner.title\} <span>\{banner.accent\}<\/span><\/h2>/);
    assert.match(css, /\.pm-explore-content \{ display: grid; gap: var\(--s8\)/);
    assert.doesNotMatch(css, /pm-guide-banner-pad-|radial-gradient/);
    assert.match(page, /titleId: 'explore-ai-top'/);
    assert.match(page, /href="#explore-ai-top"/);
    assert.match(css, /var\(--pm-guide-text-body\)\/var\(--pm-guide-line-body\)/);
});
