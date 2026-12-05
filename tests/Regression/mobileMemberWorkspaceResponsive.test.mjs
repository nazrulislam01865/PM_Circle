import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('resources/css/pm-mobile-card-actions.css');
test('mobile history reflows the existing table with accessible expandable details and retains cursor loading', () => {
    const page = read('resources/js/components/exam/PmpWorkspacePanels.tsx');
    for (const label of ['Date','Started','Finished','Time allowed','Time used','Time left','Score','Status','Action']) assert.ok(page.includes(`data-label="${label}"`));
    assert.ok(page.includes('aria-expanded={expanded === attempt.id}'));
    assert.ok(page.includes('/exams/pmp/history?before=${nextCursor}'));
    assert.match(css, /\.pm-pmp-history-surface \.pm-pmp-history-table \{ display: block; min-width: 0;/);
    assert.match(css, /tr:not\(\.is-expanded,\.pm-pmp-details-row\)/);
});
test('phone search stays inside the shared header and uses the original search route', () => {
    const header = read('resources/js/components/dashboard/DashboardHeader.tsx');
    assert.match(header, /aria-controls="pm-member-search-panel"/);
    assert.match(header, /router.get\(searchDestination, \{ search: query \}\)/);
    assert.match(header, /aria-label="Close search"/);
    assert.match(header, /enterKeyHint="search"/);
    assert.match(css, /\.pm-site-member-search \{ position: static; \}/);
    assert.match(css, /\.pm-member-search-panel \{\s*position: absolute; inset-inline:/);
});
test('profile, cue cards and member CTAs share the existing responsive stylesheet', () => {
    const jump = read('resources/js/components/profile/ProfileSectionJump.tsx');
    assert.match(jump, /className="pm-profile-mobile-jump"/);
    assert.match(jump, /if \(item\) jump\(item.id\)/);
    assert.match(css, /\.pm-hero-cover-action > span \{ display: none; \}/);
    for (const selector of ['.pm-ach-card','.pm-if-upload-zone','.pm-pmp-study-date','.pm-resume-add','.pm-activity-clear','.pm-lesson-cue-pagination']) assert.ok(css.includes(selector));
    assert.match(css, /flex-wrap: wrap; gap: var\(--s1\) var\(--s2\); overflow: visible/);
});
