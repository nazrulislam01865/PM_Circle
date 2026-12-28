import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const profile = read('resources/js/pages/settings/profile.tsx');
const header = read('resources/js/components/profile/ProfileWorkspaceHeader.tsx');
const assistant = read('resources/js/pages/account/ResumeAssistant.tsx');
const jump = read('resources/js/components/profile/ProfileSectionJump.tsx');
const css = read('resources/css/pm-profile-ux.css');
const resumeCss = read('resources/css/pm-resume-assistant.css');
test('overview removes redundant visibility controls and shows upgrade only for free members', () => {
    assert.doesNotMatch(profile, />Profile visibility<|setAllowEmployerResume|setFormData/);
    assert.match(profile, /<ProfilePrivacyTab/);
    assert.match(profile, /dashboardShell.plan === 'free' && <div[^>]*>[\s\S]*?Pro member insight/);
    assert.match(profile, /<PlanBadge plan=\{dashboardShell.plan\} member\/>/);
    assert.match(read('resources/js/components/pm/PlanBadge.tsx'), /tier === 'pro' \? Crown : tier === 'plus' \? Sparkles/);
    assert.match(css, /var\(--pm-guide-profile-plan-tag-text\)/);
});
test('camera stays visible and retains its accessible touch target', () => {
    assert.match(profile, /aria-label="Update profile picture"[\s\S]*?<span className="pm-hero-avatar-camera-icon"><Camera size=\{14\}/);
    assert.match(css, /\.pm-profile-page--overview .pm-profile-overview-hero .pm-hero-avatar-camera \{[^}]*width: var\(--control-touch\); height: var\(--control-touch\);[^}]*opacity: 1/);
    assert.match(css, /\.pm-hero-avatar-camera-icon \{[^}]*width: var\(--control-compact\); height: var\(--control-compact\)/);
    assert.doesNotMatch(css, /pm-hero-avatar-camera\s*\{\s*opacity: 0/);
});
test('overview rail is native sticky below actual sticky profile tabs on desktop', () => {
    assert.match(header, /nav.getBoundingClientRect\(\).height/);
    assert.match(header, /observer\?\.observe\(nav\)/);
    assert.match(css, /@container member-workspace \(width > 53.125rem\) \{\s*\.pm-profile-page--overview .pm-profile-side-col \{\s*position: sticky;\s*top: calc\(var\(--pm-profile-editor-header-top\) \+ var\(--pm-profile-overview-nav-height, var\(--control-touch\)\) \+ var\(--s4\)\)/);
    assert.doesNotMatch(css, /\.pm-profile-side-col\s*\{[^}]*overflow-y: auto/);
});
test('résumé score uses the shared jump row and preserves draft warning without redundant explanation', () => {
    assert.match(assistant, /useMemo\(\(\) => qualityChecks\(data, cv\), \[data, cv\]\)/);
    assert.match(assistant, /<ProfileSectionJump[^>]*completion=\{qualityScore\} completionMax=\{checks.length\} completionLabel="Résumé quality"/);
    assert.match(jump, /completionMax = 100, completionLabel = 'Profile completion'/);
    assert.match(jump, /<progress aria-label=\{completionLabel\} max=\{completionMax\} value=\{score\}/);
    assert.doesNotMatch(assistant, /ResumeQualityDetails/);
    assert.doesNotMatch(assistant, /Private workspace · Review your draft before submitting\./);
    assert.match(assistant, /sample && <div[^>]*role="status"[^>]*>[\s\S]*?Demo workspace/);
    assert.match(assistant, /stale && !sample/);
});
test('résumé preview has no independent scrollbar or scroll sizing script', () => {
    assert.doesNotMatch(assistant, /bindResumeRail|pm-resume-grid-space/);
    for (const rule of resumeCss.matchAll(/\.pm-resume-builder-aside\s*\{([^}]+)\}/g)) {
        assert.doesNotMatch(rule[1], /max-height|overflow|scrollbar/);
    }
    assert.match(resumeCss, /position: sticky;\s*top: var\(--pm-resume-rail-top\)/);
    assert.match(resumeCss, /@container pm-resume-builder \(max-width: 52rem\) \{\s*\.pm-resume-builder-aside \{ position: static/);
});
