import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const admin = read('resources/js/pages/admin/DailyChallenge.tsx');
const scenario = read('resources/js/pages/scenarios/Show.tsx');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
test('assessment configuration is separate from the draft editor', () => {
    assert.ok(admin.includes("contentTab==='assessment'"));
    assert.ok(admin.includes("Save assessment criteria"));
    assert.ok(!admin.slice(admin.indexOf('<dialog ref={dialog}')).includes('Add criterion'));
    assert.ok(controller.includes("Assessment criteria are managed in Topics & content"));
});
test('manual creation and restored private test generation coexist; scheduled generation still shows status', () => {
    assert.ok(admin.includes('Create manual'));
    assert.ok(admin.includes('Generate test drafts'));
    assert.ok(!admin.includes('New test draft'));
    assert.ok(admin.includes('Generating…'));
});
test('scenario content and responses share a single discussion surface', () => {
    assert.ok(scenario.includes('pm-post-discussion pm-scenario-discussion'));
    assert.ok(scenario.includes('pm-post-comments-panel pm-scenario-discussion-panel'));
    assert.equal((scenario.match(/id="scenario-responses"/g)??[]).length, 1);
    assert.ok(scenario.includes('CommentEngagementActions'));
    assert.ok(scenario.includes('CommentComposer'));
});
