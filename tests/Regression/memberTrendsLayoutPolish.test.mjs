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
test('member report uses Daily Challenge discussion and sidebar, guest keeps public article', () => {
    assert.match(detail, /pm-two-column pm-scenario-detail-layout pm-member-report-layout/);
    assert.match(detail, /pm-scenario-main-col pm-post-discussion pm-scenario-discussion/);
    assert.match(detail, /pm-panel pm-scenario-detail-article pm-report-reading/);
    assert.match(detail, /\{commentsSection\}/);
    assert.match(detail, /pm-sidebar-card pm-scenario-related-card/);
    assert.match(detail, /pm-member-report-back/);
    assert.match(detail, /<PublicLayout siteLayout homePrototype guideLayout/);
    assert.match(detail, /\{source.description &&/);
});
test('report icons have no border or fill, retain accessible names, and image preserves proportions', () => {
    assert.match(detailCss, /\.pm-report-action-link\s*\{[^}]*border: 0;[^}]*background: transparent;/);
    assert.match(detailCss, /\.pm-report-action-button:focus-visible/);
    assert.match(detail, /aria-label="Share report"/);
    assert.match(detail, /href="#report-comments"/);
    assert.match(detailCss, /\.pm-member-trends \.pm-report-reading > \.pm-report-photo \{[^}]*height: auto;[^}]*max-height: 400px;[^}]*object-fit: contain;[^}]*aspect-ratio: auto;/);
});
test('all shared resume add buttons align right, with full-width narrow editor fallback', () => {
    const css = read('resources/css/pm-resume-assistant.css');
    assert.match(css, /\.pm-resume-add \{ justify-self: end;/);
    assert.match(css, /@container pm-resume-builder \(max-width: 33\.75rem\) \{ \.pm-resume-add \{ width: 100%; justify-self: stretch;/);
    assert.match(read('resources/js/components/profile/ResumeDocumentFields.tsx'), /pm-button pm-button-outline pm-resume-add/);
});
test('member report information rail sticks below the shared header only in a two-column workspace', () => {
    assert.match(detail, /<aside className="pm-scenario-sidebar-col" aria-label="Report information">/);
    assert.match(detailCss, /@container member-workspace \(width > 53\.125rem\)\s*\{\s*\.pm-member-trends \.pm-member-report-layout > \.pm-scenario-sidebar-col\s*\{[^}]*--pm-report-sidebar-top: calc\(var\(--header-height\) \+ var\(--pm-member-offer-top, 0px\) \+ var\(--s4\)\);[^}]*position: sticky;[^}]*top: var\(--pm-report-sidebar-top\);[^}]*align-self: start;[^}]*max-height: calc\(100dvh - var\(--pm-report-sidebar-top\) - var\(--s4\)\);[^}]*overflow-y: auto;/);
});
