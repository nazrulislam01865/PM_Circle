import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const service = read('app/Domain/AI/Services/AiEditorialService.php');
const scheduler = read('routes/console.php');
const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
const fallback = read('app/Domain/DailyChallenge/Services/WorkspaceFallback.php');
test('status table retains safe retry and archive recovery actions', () => {
    assert.match(controller, /'retryableErrors' => AiEditorialService::SCENARIO_RETRYABLE_ERRORS/);
    assert.match(controller, /AiEditorialService::manualRetryable\(\$row->error_code\)/);
    assert.match(page, /Retry draft/);
    assert.match(page, /remaining\(row.retry_at,now\)/);
    assert.match(controller, /public function retry\(/);
    assert.match(page, /label="Release challenge"[^\n]*onClick=\{\(\)=>perform\(\x27post\x27,`[^`]*\/release`\)\}/);
    assert.match(page, /JSON\.stringify\(content\)!==JSON\.stringify\(row.review_content\)/);
    assert.doesNotMatch(page, /Release approved draft/);
    assert.match(page, /archive_recovery:/);
    assert.match(page, /provider_status_unknown/);
});
test('historical recovery remains opt-in and never reopens a past challenge', () => {
    assert.match(service, /\$manual && \$archiveRecovery/);
    assert.match(service, /ARCHIVE_RECOVERY_NOT_ELIGIBLE/);
    assert.match(service, /'archive_recovery' => true/);
    assert.match(service, /if \(\$expired && ! \$archive\) return null/);
    assert.match(service, /\$archive \|\| \$expires->isPast\(\) \? 'closed'/);
    assert.match(scheduler, /orWhere\('archive_recovery', true\)/);
    assert.match(service, /whereNotIn\('status', \['failed', 'cancelled'\]\)/);
});
test('publication requires saved content, not a new provider credential', () => {
    const publish = service.split('public function publishAutomatedScenario')[1].split('private function persistScenario')[0];
    assert.doesNotMatch(publish, /isReady\(/);
    assert.match(publish, /GENERATION_NOT_COMPLETED/);
    assert.match(publish, /\$settings->auto_publish/);
    assert.match(publish, /persistScenario\(\$draft, \$data, \$draft->reviewed_by/);
});
test('dedicated navigation and setup tabs reuse shared controls; backups never overwrite settled requests', () => {
    assert.match(layout, /pm-admin-daily-submenu/);
    assert.match(layout, /\[\['challenges', 'Challenges'\], \['setup', 'Setup'\]\]/);
    assert.doesNotMatch(layout, /title: 'Daily Challenge AI'/);
    for (const title of ['Schedule','Topics & content','AI & fallback','Run history']) assert.ok(page.includes(title));
    assert.match(page, /AdminChoice/);
    assert.match(page, /ConnectionPanel inline/);
    assert.match(controller, /'daily-backup:%'/);
    assert.match(fallback, /daily-failed:/);
    assert.match(fallback, /whereNotIn\('status', \['failed', 'cancelled'\]\)/);
});
