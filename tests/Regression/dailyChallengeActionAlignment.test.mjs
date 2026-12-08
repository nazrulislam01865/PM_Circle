import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const panel = read('resources/js/components/admin/ai/SettingsShared.tsx');
const picker = read('resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx');
const css = read('resources/css/pm-daily-challenge-admin.css');
test('inline connection actions share one responsive action row without changing dialog mode', () => {
    assert.match(picker, /className="pm-career-settings-dialog-actions">[\s\S]*?Test credential[\s\S]*?Save connection[\s\S]*?inline && operationTestAction/);
    assert.match(panel, /WorkspaceConnectionPicker inline[^\n]*operationTestAction=\{<button[^\n]*onClick=\{test\}/);
    assert.match(css, /pm-ai-connection-picker \.pm-career-settings-dialog-actions[^\n]*flex-wrap:wrap/);
});
test('fallback help cards are removed while the backup pool remains accessible', () => {
    assert.doesNotMatch(page, /title="On (?:generation|feedback) failure"/);
    assert.match(page, /SectionHeading title="AI & fallback"[^\n]*action=\{<Link[^\n]*status=backup[^\n]*Open backup pool/);
    assert.match(page, /<AdminChoice id="fallback"/);
});
test('status filter and generation controls share a responsive toolbar', () => {
    assert.match(page, /pm-dc-list-toolbar[^\n]*<AdminChoice id="status-filter"[^\n]*pm-dc-test-controls[^\n]*Generate test drafts/);
    assert.match(page, /\['pending_approval','Pending approval'\]/);
    assert.match(css, /pm-dc-list-toolbar \{grid-template-columns:minmax\(10rem,1fr\) auto auto;align-items:end/);
    assert.match(css, /@container \(max-width: 32rem\) \{\s*\.pm-dc-list-toolbar \{grid-template-columns:minmax\(0,1fr\)/);
});
