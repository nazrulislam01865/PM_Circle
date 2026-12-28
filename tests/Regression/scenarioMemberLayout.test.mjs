import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const index = read('resources/js/pages/scenarios/Index.tsx');
const detail = read('resources/js/pages/scenarios/Show.tsx');
const css = read('resources/css/pm-daily-challenge.css');
const memberCss = read('resources/css/pm-member-pages.css');

const shell = read('resources/js/layouts/pm/GrowthLayout.tsx');

test('both scenario views select the shared workspace from authenticated member data', () => {
    for (const page of [index, detail]) {
        assert.match(page, /<GrowthLayout/);
        assert.match(page, /\/dashboard\/daily-challenge/);
        assert.match(page, /!auth.user.is_admin/);
        assert.match(page, /memberShell/);
        assert.doesNotMatch(page, /const member = page.url/);
    }
    assert.match(shell, /onboarding_step \?\? 0\) >= 3/);
    assert.match(shell, /!emailVerificationRequired \|\| user.email_verified_at/);
});
test('member pages use the shared rail and only guests get the public container and breadcrumb', () => {
    assert.doesNotMatch(css, /\.pm-dash-body:has\([^)]*\.pm-challenge-container/);
    assert.doesNotMatch(memberCss, /\.pm-member-public-content \.pm-challenge-container/);
    assert.match(index, /\{member \? <div className=\"gc-home\">[\s\S]*\{progress && <ChallengeProgress/);
    assert.match(index, /member \? root : '\/scenarios'/);
    assert.match(detail, /member && memberShell/);
    assert.match(detail, /!expired && !auth.user/);
    assert.match(shell, /aria-label="Mobile navigation"/);
    assert.match(shell, /aria-label="Main navigation"/);
});
test('missing scenario images collapse without creating new image requests', () => {
    assert.match(css, /\.pm-challenge-image:not\(:has\(> img\)\) \{ display: none; \}/);
    assert.match(css, /\.pm-challenge-item:not\(:has\(\.pm-challenge-image > img\)\) \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});
