import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const index = read('resources/js/pages/scenarios/Index.tsx');
const detail = read('resources/js/pages/scenarios/Show.tsx');
const css = read('resources/css/pm-daily-challenge.css');
const memberCss = read('resources/css/pm-member-pages.css');

test('both scenario views select the shared workspace from authenticated member data', () => {
    for (const page of [index, detail]) {
        assert.match(page, /const memberView = Boolean\(memberShell && auth\?\.user && !auth\.user\.is_admin && auth\.user\.onboarding_step >= 3\)/);
        assert.match(page, /if \(memberView && memberShell\) return <MemberDashboardLayout dashboard=\{memberShell\}>/);
        assert.match(page, /return <PublicLayout /);
        assert.match(page, /const libraryRoot = memberView \? '\/dashboard\/daily-challenge' : '\/daily-challenge'/);
        assert.doesNotMatch(page, /const memberView = page\.url/);
    }
});
test('member pages use the shared rail and only guests get the public container and breadcrumb', () => {
    assert.doesNotMatch(css, /\.pm-dash-body:has\([^)]*\.pm-challenge-container/);
    assert.doesNotMatch(memberCss, /\.pm-member-public-content \.pm-challenge-container/);
    assert.match(index, /memberView \? "pm-member-workspace-heading pm-challenge-heading-row"/);
    assert.match(index, /memberView \? undefined : "pm-container pm-challenge-container"/);
    assert.match(detail, /memberView \? "pm-scenario-detail-page" : "pm-container pm-page pm-scenario-detail-page"/);
    assert.match(detail, /\{!memberView && <nav className="pm-crumbs"/);
});
test('missing scenario images collapse without creating new image requests', () => {
    assert.match(css, /\.pm-challenge-image:not\(:has\(> img\)\) \{ display: none; \}/);
    assert.match(css, /\.pm-challenge-item:not\(:has\(\.pm-challenge-image > img\)\) \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});
