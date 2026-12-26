import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publicEditorialLabel, readerTopic, readerTag } from '../../resources/js/lib/public-editorial-label.ts';
const read = name => readFileSync(new URL('../../' + name, import.meta.url), 'utf8');

test('hide internal publication cadence, not substantive editorial names or article text', () => {
    for (const label of ['Evergreen', ' evergreen ', 'EVERGREEN', '', null, undefined]) {
        assert.equal(publicEditorialLabel(label), null);
    }
    for (const label of ['Analysis', 'Breaking news', 'Evergreen forestry']) {
        assert.equal(publicEditorialLabel(label), label);
    }
});
test('real content topics lead labels, skipping a cadence-only Evergreen', () => {
    assert.equal(readerTopic('AI in projects', ['Automation']), 'AI in projects');
    assert.equal(readerTopic('Evergreen', ['Evergreen', 'Risk management']), 'Risk management');
    assert.equal(readerTag(['Evergreen', 'AI in projects', 'Automation'], 'AI in projects'), 'Automation');
});
test('public Newsroom badges, breadcrumb and related-story cards all use the label policy', () => {
    const show = read('resources/js/pages/newsletter/Show.tsx');
    assert.ok(show.includes('readerTopic(issue.category, issue.tags)'));
    assert.ok(show.includes('publicDetails={!signedIn}'));
    assert.doesNotMatch(show, />\{issue\.kind\}</);
    assert.ok(read('resources/js/components/newsroom/GrowthNewsCard.tsx').includes('readerTopic(story.category, story.tags)'));
});
test('the homepage rail ends at the guest boundary and policy prose has no second width cap', () => {
    const css = read('resources/css/pm-public-layout-consistency.css');
    for (const marker of ['--pm-public-home-gutter: 36px', '--pm-public-home-gutter: 16px',
        '--pm-v2-container-width: var(--pm-public-home-rail)', '.reader.growth-news', '.reader.gc-reader',
        'main.pm-launch-policy-surface .pm-launch-policy', '.pm-public-page-banner > .pm-v2-container > p']) assert.ok(css.includes(marker), marker);
    assert.doesNotMatch(css, /\.pm-member[^{}]*\{[^}]*--pm-public-home-gutter/);
    assert.ok(read('resources/js/components/billing/PricingComparisonContent.tsx').includes("if (!codes.length) return <section className={content ? 'pm-compare-page pm-public-compare'"));
});
