import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL('../../'+file,import.meta.url), 'utf8');

test('the owner résumé route gets separate semantic control, usage and notice surfaces', () => {
    const page = read('resources/js/pages/account/ResumeAssistant.tsx');
    const css = read('resources/css/pm-career-prototype.css').split('/* Résumé Builder: keep the shared member rail')[1];
    assert.ok(css);
    assert.match(page, /<GrowthLayout mainClassName="wrap pm-career-route-body pm-resume-route-body">/);
    assert.match(page, /className=\{`pm-profile-page pm-resume-workspace pmw-prototype pm-career-surface/);
    for (const cls of ['career-nav','career-usage','career-notice','pm-resume-workspace-header']) assert.ok(css.includes('.'+cls),cls);
    // Every selector requires BOTH the authenticated member shell and owner route.
    const selectors = [...css.matchAll(/(\.pm-app[^{}]+)\{/g)].map(m=>m[1]);
    assert.ok(selectors.length >= 6);
    for (const selector of selectors) assert.ok(selector.includes('.pm-app.pm-member-sidebar-layout .pm-resume-route-body > .pm-resume-workspace.pm-career-surface'),selector);
    assert.match(css, /--career-paper: var\(--pm-member-card-surface\)/);
    assert.match(css, /--career-edge: var\(--pm-member-card-line\)/);
    assert.match(css, /:is\(\.career-nav, \.career-usage, \.pm-resume-workspace-header\) \{\s*background: var\(--pm-member-card-surface\);[^}]*border-radius: var\(--pm-member-card-corner\);/);
    assert.match(css, /\.career-notice \{\s*background: var\(--blue-soft\);[^}]*border-inline-start: var\(--pm-career-focus-width\) solid var\(--blue\);[^}]*color: var\(--ink\)/);
    assert.match(css, /nav\.career-nav button\[aria-current="page"\] \{\s*background: var\(--blue-soft\);\s*color: var\(--blue\);/);
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|\.career-hero\b|\.pm-cv-|\.pm-resume-preview-only|\.pm-admin|\.pm-resume-entry|\.pm-interview/i);
    assert.match(read('resources/css/pm-member-body.css'), /--pm-member-card-surface: var\(--surface\)/);
});

test('the start, import and editor states remain wired to their existing controls and cards', () => {
    const page = read('resources/js/pages/account/ResumeAssistant.tsx');
    const start = read('resources/js/components/profile/ResumeStartPanel.tsx');
    assert.match(page, /\['start', 'import'\] as const[\s\S]*aria-current=\{careerView === key \? 'page' : undefined\}[\s\S]*navigateStage\(key\)/);
    assert.match(page, /careerView === 'start' \? <>[\s\S]*<ResumeStartPanel[\s\S]*careerView === 'import' \? \(extracted && !busy \? <ResumeImportReview[\s\S]*<section className="career-panel career-import-entry"/);
    assert.match(start, /<section className="career-panel" aria-labelledby="career-build-title">/);
    assert.match(start, /<section className="career-panel" aria-labelledby="career-import-title">/);
    assert.match(page, /className="career-panel career-export-panel"/);
    assert.match(page, /className="pm-resume-builder-card pm-resume-editor"/);
    // Panel colors follow the member surface through the existing reusable role.
    const css = read('resources/css/pm-career-prototype.css');
    assert.match(css, /\.pm-career-surface \.career-panel \{[^}]*background:var\(--career-paper\)/);
});
