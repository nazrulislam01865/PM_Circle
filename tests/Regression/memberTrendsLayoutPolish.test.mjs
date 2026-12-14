import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const list = read('resources/js/pages/trends/Index.tsx');
const detail = read('resources/js/pages/trends/Show.tsx');
const listCss = read('resources/css/pm-trends-public.css');
const detailCss = read('resources/css/pm-trends-detail.css');
test('member list has central controls, workspace heading and padded report cards', () => {
    assert.match(list, /member \? 'pm-input' : 'pm-guide-control'/);
    assert.match(list, /member \? 'pm-button' : 'pm-guide-button is-outline'/);
    assert.match(list, /pm-member-workspace-heading/);
    assert.match(listCss, /\.pm-member-trends \.pm-public-trends-row \{[^}]*padding: var\(--pm-guide-card-padding\)/);
    assert.match(listCss, /@container member-workspace \(max-width: 33\.75rem\)/);
    assert.match(list, /<LinkedPagination/);
});
test('member and public article use the shared Insights detail layout', () => {
    assert.match(detail, /pm-insight-detail-grid/);
    assert.match(detail, /<InsightDiscussion/);
    assert.match(detail, /<InsightSidebar/);
    assert.match(detail, /pm-insight-back/);
    assert.match(detail, /<PublicLayout siteLayout homePrototype guideLayout/);
    assert.match(detail, /source.description/);
});
test('article actions are compact and include accessible labels', () => {
    const css=read('resources/css/pm-insights.css');
    const actions=read('resources/js/components/trends/InsightActions.tsx');
    assert.match(css, /background:none; border:0/);
    assert.match(actions, /Share Article/);
    assert.match(actions, /href="#report-comments"/);
    assert.match(detail, /<TrendCoverImage/);
});
test('all shared resume add buttons align right, with full-width narrow editor fallback', () => {
    const css = read('resources/css/pm-resume-assistant.css');
    assert.match(css, /\.pm-resume-add \{ justify-self: end;/);
    assert.match(css, /@container pm-resume-builder \(max-width: 33\.75rem\) \{ \.pm-resume-add \{ width: 100%; justify-self: stretch;/);
    assert.match(read('resources/js/components/profile/ResumeDocumentFields.tsx'), /pm-button pm-button-outline pm-resume-add/);
});
test('article information rail sticks only in a wide member workspace', () => {
    const sidebar=read('resources/js/components/trends/InsightSidebar.tsx');
    const css=read('resources/css/pm-insights.css');
    assert.match(sidebar, /<aside className="pm-insight-sidebar" aria-label="Insight information"/);
    assert.match(css, /@container member-workspace \(width > 53\.125rem\).*position:sticky/);
    assert.match(css, /overflow-y:auto/);
});
