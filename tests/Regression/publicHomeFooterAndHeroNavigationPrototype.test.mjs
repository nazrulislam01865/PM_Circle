import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('homepage quick links open the verified public Laravel pages', () => {
    const hero = read('resources/js/components/home/v2/HomeHero.tsx');
    const defaults = read('config/homepage-v2.php').split("'quick_links' =>")[1].split("'certification' =>")[0];
    const routes = read('routes/web.php');
    for (const [label, href] of [
        ['Courses by experience level', '/learning'],
        ['Certification practice', '/exam-simulator/pmp'],
        ['Peer discussions', '/community'],
        ['Community events', '/events'],
    ]) {
        assert.ok(defaults.includes(`'label' => '${label}'`) && defaults.includes(`'href' => '${href}'`));
        assert.match(hero, /href=\{item.href\}>\{item.label\}/);
        assert.ok(routes.includes(`'${href}'`), `missing ${href} route`);
    }
    assert.doesNotMatch(hero, /href="#pm-v2-events-title"/);
});

test('homepage slider retains its navy strip and original bold text-only tabs without a shadow', () => {
    const hero = read('resources/js/components/home/v2/HomeHero.tsx');
    const css = read('resources/css/pm-home-v2-layout.css');
    assert.doesNotMatch(hero, /pm-workspace-tab|pm-home-workspace-tabs/);
    assert.match(hero, /pm-v2-hero-tab\$\{activeIndex === i/);
    assert.match(hero, /onClick=\{\(\) => setIndex\(i\)\}\>\{item.tab\}/);
    assert.match(css, /\.pm-v2-hero-tabs \{ background: var\(--pm-v2-tabs-bg\)/);
    assert.match(css, /\.pm-v2-hero-tabs button.is-active \{ font-weight: var\(--bold\); opacity: 1; background: transparent; box-shadow: none; \}/);
    assert.match(css, /\.pm-v2-hero-tabs button \{[^}]*min-height: var\(--control-touch\)[^}]*border: 0/);
    assert.match(css, /\.pm-v2-hero-tabs button \{[^}]*font-size: var\(--pm-v2-font-body\);[^}]*font-weight: var\(--medium\)/);
    assert.match(css, /\.pm-v2-hero-tabs button:focus-visible \{[^}]*outline-offset: -3px/);
    assert.match(css, /\.pm-v2-hero-tabs-inner \{[^}]*gap: var\(--s4\)[^}]*padding-block: var\(--s2\)/);
    assert.match(css, /\.pm-home-v2 \.pm-v2-quick-links > \.pm-v2-container \{ width: min\(var\(--pm-v2-prototype-rail\), calc\(100% - 2 \* var\(--pm-guide-gutter\)\)\); \}/);
    assert.doesNotMatch(read('resources/css/pm-workspace-tabs.css'), /pm-v2-hero-tabs|pm-home-workspace-tabs/);
});

test('homepage footer uses screenshot-matching links and the approved social icon order', () => {
    const footer = read('resources/js/components/home/v2/HomeFooter.tsx');
    for (const label of ['About Us', 'Testimonials', 'Trends', 'Help Centre', 'Exam Simulator', 'Courses', 'AI Tools',
        'Community Feed', 'Daily Challenge', 'Events', 'Community Guidelines', 'Compare Plans', 'How to Purchase', 'Privacy Policy', 'Terms and Conditions', 'Refund Policy']) {
        assert.ok(read('app/Support/Admin/SiteFooterContent.php').includes(`'${label}'`), `missing ${label}`);
    }
    assert.doesNotMatch(footer, /pm-v2-footer-payments/);
    assert.match(footer, /\{content\.legal_notice\}/);
    assert.match(footer, /FooterSocial content=\{content\} compact/);
});
