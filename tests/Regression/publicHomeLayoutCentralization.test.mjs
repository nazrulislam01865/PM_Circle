import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('public rail matches reference proportions with centralized gutters while non-public geometry remains unchanged', () => {
    const tokens = read('resources/css/pm-design-tokens.css');
    const global = read('resources/css/pm-prototype.css');
    const layout = read('resources/css/pm-home-v2-layout.css');
    const sections = read('resources/css/pm-home-v2-sections.css');
    const responsive = read('resources/css/pm-home-v2-responsive.css');
    assert.match(tokens, /--pm-public-layout-max-width: var\(--pm-guide-container\)/);
    assert.match(tokens, /--pm-v2-width: var\(--pm-guide-container\)/);
    assert.match(tokens, /\.pm-app\.pm-page-shell\.pm-guest-public-shell,\s*\.pm-app\.pm-auth-shell\s*\{[^}]*--pm-v2-container-width: var\(--pm-public-reference-rail\)/s);
    assert.match(tokens, /--pm-v2-prototype-rail: min\(70\.2vw, var\(--pm-v2-width\)\)/);
    assert.match(global, /width: min\(var\(--pm-public-layout-max-width\)/);
    assert.match(layout, /\.pm-home-v2 \.pm-v2-container \{ width: var\(--pm-v2-container-width\)/);
    assert.match(layout, /\.pm-home-v2-shell \.pm-v2-header-inner[^}]*width: var\(--pm-v2-container-width\)/);
    assert.match(sections, /\.pm-home-v2-shell \.pm-v2-site-footer \.pm-v2-container \{ width: var\(--pm-v2-container-width\)/);
    assert.match(tokens, /max-width: 1050px/);
    assert.match(tokens, /--pm-v2-container-width: min\(var\(--pm-v2-prototype-rail\), calc\(100% - 2 \* var\(--pm-guide-gutter\)\)\)/);
    assert.match(tokens, /--pm-v2-prototype-rail: 90vw/);
    assert.doesNotMatch(responsive, /--pm-v2-container-width\s*:/);
    assert.doesNotMatch(responsive, /max-width: 980px/);
});

test('public homepage reuses the member composer with the guest join flow', () => {
    const community = read('resources/js/components/home/v2/HomeCommunity.tsx');
    const composer = read('resources/js/components/community/GuestDiscussionComposer.tsx');
    assert.match(community, /<GuestDiscussionComposer onJoin=\{onJoin\} label=\{content.community.compose_label\}\/>/);
    assert.match(composer, /<PostComposerCard/);
    for (const action of ['share a post', 'ask a question', 'create a poll']) assert.ok(composer.includes(action));
    assert.doesNotMatch(composer, /fetch\(|router\.|PostComposerDialog/);
    assert.doesNotMatch(read('resources/css/pm-home-v2-sections.css'), /\.pm-v2-compose\b/);
    assert.match(composer, /onCompose=\{topic => onJoin\(joinActions\[topic\]\)\}/);
    assert.match(composer, /label\.trim\(\) !== 'Start a discussion'/);
    assert.match(read('resources/js/components/community/postComposerTypes.ts'), /label: 'Share thoughts'.*icon: Pencil/);
    assert.match(read('config/homepage-v2.php'), /'compose_label' => 'Share a lesson, ask a question\.\.\.'/);
    assert.doesNotMatch(community, /<Plus /);
});

test('homepage font family and every nonzero font size come from centralized tokens', () => {
    const tokens = read('resources/css/pm-design-tokens.css');
    for (const value of ['--pm-v2-font-brand-title', '--pm-v2-font-resume-title', '--pm-v2-font-resume-subtitle', '--pm-v2-font-event-date', '--pm-v2-font-body-mobile', '--pm-v2-font-ui-mobile', '--pm-v2-font-card-heading-mobile']) {
        assert.ok(tokens.includes(value), value);
    }
    for (const name of ['pm-home-v2-layout.css','pm-home-v2-sections.css','pm-home-v2-responsive.css']) {
        const css = read('resources/css/' + name);
        assert.doesNotMatch(css, /font-size:\s*(?!0\s*;)(?:\d+(?:\.\d+)?(?:px|rem)|clamp\()/);
    }
    assert.match(read('resources/css/pm-home-v2-layout.css'), /font-family: var\(--font-ui\)/);
});

test('footer groups, social icons and event link share existing admin data and visual structure', () => {
    const footer = read('resources/js/components/home/v2/HomeFooter.tsx');
    assert.match(footer, /eventsVisible = true/);
    assert.match(footer, /aiVisible = true/);
    assert.doesNotMatch(footer, /pm-v2-footer-payments/);
    assert.match(footer, /content\.show_legal/);
    assert.match(footer, /FooterSocial content=\{content\} compact/);
    assert.ok(read('app/Support/Admin/SiteFooterContent.php').includes("$link('Events', '/events')"));
    assert.doesNotMatch(footer, /href: '\/#pm-v2-events-title'/);
    assert.match(read('resources/js/components/pm/SiteFooter.tsx'), /eventsVisible=\{homeEventsVisible\}/);
});
