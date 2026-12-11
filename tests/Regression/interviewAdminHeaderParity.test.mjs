import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const ai = read('resources/js/pages/admin/AiWorkspace.tsx');
const catalog = read('resources/js/pages/admin/InterviewCatalog.tsx');
const css = read('resources/css/pm-ai-workspace.css');

test('both interview routes use the shared admin layout and identical heading text', () => {
    for (const page of [ai, catalog]) {
        assert.match(page, /title="Interview preparation" subtitle="Manage questions, member options, practice and AI settings\."/);
    }
    assert.match(ai, /<InterviewAdminTabs active="ai"\/>\s*<div className="pm-ai-workspace pm-ai-workspace--embedded">/);
    assert.match(ai, /return <AdminLayout title=\{title\}[^\n]*<div className="pm-ai-workspace">/);
});

test('all compact AI page-heading overrides exclude embedded workspaces', () => {
    const headingRules = css.split('\n').filter(line => line.includes('.pm-admin-page-heading'));
    assert.equal(headingRules.length, 5);
    for (const line of headingRules) {
        assert.ok(line.startsWith('.pm-admin:has(.pm-ai-workspace:not(.pm-ai-workspace--embedded)) .pm-admin-page-heading'));
    }
});
