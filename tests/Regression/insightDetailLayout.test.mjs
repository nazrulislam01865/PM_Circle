import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('resources/css/pm-insights.css');
const detail = read('resources/js/pages/trends/Show.tsx');
const discussion = read('resources/js/components/trends/InsightDiscussion.tsx');
test('editorial discussion has no inherited post-card border and no empty thread', () => {
    assert.doesNotMatch(discussion, /pm-post-discussion/);
    assert.match(discussion, /comments.length>0&&<div className="pm-insight-thread"/);
    assert.match(discussion, /pm-insight-empty-discussion/);
    assert.match(css, /\.pm-insight-discussion \{[^}]*padding-block:/);
    assert.match(css, /\.pm-insight-empty-discussion \{[^}]*padding-block:/);
});
test('missing covers do not reserve a full figure or show an orphan caption', () => {
    assert.match(detail, /\(article.hero\|\|article.thumbnail\)&&<figure/);
    assert.match(detail, /eager omitOnError/);
    assert.match(css, /\.pm-insight-cover:not\(:has\(img\)\) \{ display:none; \}/);
});
test('shared editorial rail, headings and reaction glyph follow the approved layout', () => {
    assert.match(detail, /member \? "pm-insight-detail" : "pm-container pm-page pm-insight-detail"/);
    assert.match(css, /\.pm-member-sidebar-layout \.pm-insights \.pm-insight-detail \{ width:100%; max-width:100%; margin:0; padding:0; \}/);
    assert.doesNotMatch(css, /--pm-insight-reading-rail/);
    assert.match(detail, /!member && <nav className="pm-crumbs pm-insight-breadcrumb"/);
    assert.match(css, /gap:var\(--pm-member-page-gap\); margin-top:var\(--pm-guide-card-gap\)/);
    assert.match(read('resources/css/pm-public-layout-consistency.css'), /main \.pm-container \{[^}]*width: var\(--pm-v2-container-width\)/);
    assert.match(css, /\.pm-report-markdown :is\(h2,h3,h4\)/);
    assert.match(read('app/Domain/Trends/TrendReports.php'), /str_replace\('<p>'\.\$heading\.'<\/p>', '<h2>'\.\$heading\.'<\/h2>', \$html\)/);
    assert.doesNotMatch(read('resources/js/components/trends/InsightActions.tsx'), /prototypeIcon/);
});

test('article byline shares a single wrapping metadata row with no orphan separators', () => {
    const actions = read('resources/js/components/trends/InsightActions.tsx');
    assert.match(actions, /pm-insight-publication pm-insight-publication-detail/);
    assert.match(actions, /By \{article.classification/);
    assert.match(css, /\.pm-insight-publication-detail > span \{ flex-wrap:nowrap/);
    assert.match(detail, /pm-insight-byline"><InsightPublication article=\{article\} detail\/>/);
});
