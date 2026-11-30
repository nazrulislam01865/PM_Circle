import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('catalog search comes first in DOM and keeps the wider grid track', () => {
    const source = read('resources/js/components/learning/PublicCourseCatalog.tsx');
    const fields = ['pm-learn-search', 'pm-learn-level', 'pm-learn-topic', 'pm-learn-access', 'pm-learn-sort'].map(id => source.indexOf(`id="${id}"`));
    assert.ok(fields.every((position, index) => position >= 0 && (index === 0 || position > fields[index - 1])));
    assert.match(read('resources/css/pm-learning-public.css'), /\.pm-learn-v3-sidebar \{[^}]*grid-template-columns: minmax\(0,1\.6fr\)/);
});

test('guest composer is independent of virtualized posts and opens the existing join flow', () => {
    const source = read('resources/js/pages/community/Feed.tsx');
    assert.ok(source.indexOf('className="pm-community-guest-composer"') < source.indexOf('<VirtualizedFeed'));
    assert.equal(source.match(/className="pm-community-guest-composer"/g)?.length, 1);
    assert.doesNotMatch(source, /index === 0 && isGuest|pm-guest-banner-card|pm-cta-guest-icon/);
    assert.match(source, /<GuestDiscussionComposer onJoin=\{setJoinAction\}\/>/);
    assert.match(read('resources/js/components/community/GuestDiscussionComposer.tsx'), /onCompose=\{topic => onJoin\(joinActions\[topic\]\)\}/);
    assert.match(source, /<JoinCommunityDialog action=\{joinAction\}/);
    assert.match(source, /<span className="pm-badge-public">Public discussions · Read freely<\/span>/);
    assert.match(read('resources/css/pmwaypoint.css'), /\.pm-community-discussions-page > \.pm-badge-public \{ margin-block-end: var\(--s3\)/);
});

test('public comparison feature column uses readable body type and consistent spacing', () => {
    const css = read('resources/css/pm-comparison.css');
    assert.match(css, /\.pm-guest-public-shell \.pm-public-compare \.pm-compare-table col\.pm-compare-feature-col \{ width: var\(--pm-compare-feature-width\);/);
    assert.match(css, /\.pm-guest-public-shell \.pm-public-compare \.pm-compare-row-label span \{[^}]*font-size: var\(--pm-guide-text-body\)/);
    assert.match(css, /\.pm-guest-public-shell \.pm-public-compare \.pm-compare-table thead \.pm-compare-header-feature \{[^}]*padding: var\(--pm-guide-s4\);[^}]*vertical-align: middle/);
});

test('public legal articles and About paragraphs fill the shared rail without changing member exceptions', () => {
    const css = read('resources/css/pm-public-layout-consistency.css');
    assert.match(css, /\.pm-app\.pm-page-shell\.pm-guest-public-shell > main \.pm-terms-wrap,\s*\.pm-app\.pm-page-shell\.pm-guest-public-shell > main \.pm-about-wrap,[\s\S]*?width: var\(--pm-v2-container-width\)/);
    assert.match(read('resources/css/pm-terms.css'), /\.pm-guest-public-shell \.pm-terms-page \.pm-terms-article \{ max-width: none; width: 100%;/);
    assert.match(read('resources/css/pm-about.css'), /\.pm-guest-public-shell \.pm-about-content p \{ max-width: none;/);
    for (const name of ['Terms', 'Privacy']) assert.match(read(`resources/js/pages/public/${name}.tsx`), /<LegalPage/);
    assert.match(read('resources/js/components/pm/LegalPage.tsx'), /pm-terms-article/);
    assert.match(read('resources/js/pages/public/PolicyNotice.tsx'), /pm-terms-article/);
});


test('public pricing centers all first-column content while keeping category bands spanning the table', () => {
    const css = read('resources/css/pm-comparison.css');
    const rows = read('resources/js/components/billing/PlanComparison.tsx');
    assert.match(read('resources/css/pm-design-tokens.css'), /--pm-compare-feature-width: 34%/);
    assert.match(css, /\.pm-guest-public-shell \.pm-public-compare \.pm-compare-table thead \.pm-compare-header-feature \{[^}]*text-align: center/);
    assert.match(css, /\.pm-guest-public-shell \.pm-public-compare \.pm-compare-row-label \{[^}]*align-items: center; justify-content: center/);
    assert.match(css, /\.pm-guest-public-shell \.pm-public-compare \.pm-compare-group-label \{[^}]*width: var\(--pm-compare-feature-width\);[^}]*text-align: center/);
    assert.match(css, /\.pm-guest-public-shell \.pm-public-compare \.pm-compare-table tfoot th \{ text-align: center/);
    assert.match(rows, /colSpan=\{4\} scope="rowgroup"><span className="pm-compare-group-label">/);
});

test('both guest pages share one composer, and the feed keeps the card gap and member composer', () => {
    const home = read('resources/js/components/home/v2/HomeCommunity.tsx');
    const feed = read('resources/js/pages/community/Feed.tsx');
    const composer = read('resources/js/components/community/GuestDiscussionComposer.tsx');
    for (const source of [home, feed]) {
        assert.match(source, /import \{ GuestDiscussionComposer \} from '@\/components\/community\/GuestDiscussionComposer'/);
        assert.doesNotMatch(source, /className="pm-v2-compose"|pm-inline-guest-prompt/);
    }
    assert.match(feed, /!isGuest && memberShell && postChecks/);
    assert.match(composer, /<PostComposerCard/);
    assert.doesNotMatch(composer, /className="pm-v2-compose"/);
    assert.match(read('resources/css/pmwaypoint.css'), /\.pm-community-discussions-page \.pm-community-guest-composer \{ margin-block-end: var\(--pm-guide-card-gap\)/);
});
