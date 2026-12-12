import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const submit = page.split('const generateTest=async()=>{')[1].split('const generateManual=')[0];
test('test admission returns explicit JSON receipt while preserving redirect for existing forms', () => {
    assert.match(controller, /\$mode === 'test' && \$request->expectsJson\(\)/);
    assert.match(controller, /'draft_id' => \$firstDraftId/);
    assert.match(controller, /\], 202\)/);
    assert.match(controller, /return redirect\(\$destination\)/);
    assert.match(controller, /\$existingId = \$this->drafts\(\)->where\('slot_key', \$firstSlot\)->value\('id'\)/);
});
test('generation submission cannot be cancelled by background Inertia polling', () => {
    assert.match(submit, /actionLock\.current=true;setBusy\(true\);setTestSubmitting\(true\)/);
    assert.match(submit, /await fetch\(applicationUrl/);
    assert.match(submit, /X-CSRF-TOKEN/);
    assert.match(submit, /response\.status===422/);
    assert.match(submit, /setTestNotice\(result\.message\)/);
    assert.match(submit, /finally\{actionLock\.current=false;setBusy\(false\);setTestSubmitting\(false\)/);
});
test('failed test drafts remain visible and ambiguous submissions retain idempotency key', () => {
    assert.match(controller, /\$list === 'drafts' && \$status !== 'test'/);
    assert.match(controller, /\$status === 'test'\) \$drafts->where\('slot_key', 'like', 'daily-test:%'\)/);
    assert.match(submit, /testKey\.current\?\?=/);
    assert.match(submit, /key:testKey\.current/);
    assert.doesNotMatch(submit.split('catch(e)')[1], /testKey\.current=null/);
});
