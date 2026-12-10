import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const workspace = read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
const setup = read('resources/js/pages/admin/CareerTrendSettings.tsx');
test('all report lists share the Daily Challenge tab component and failed URL is honored', () => {
    const tabs = read('resources/js/components/admin/career-trends/TrendReportTabs.tsx');
    assert.match(tabs, /pm-dc-tabs pm-dc-challenge-tabs/);
    assert.match(tabs, /list=failed/);
    assert.match(workspace, /<TrendReportTabs current=/);
    assert.match(read('resources/js/pages/admin/TrendReports.tsx'), /<TrendReportTabs current="published"/);
    assert.match(read('app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php'), /\$request->query\('list'\) === 'failed'/);
});
test('one-click generation checks evidence readiness on the server before paid report generation', () => {
    assert.match(workspace, /await api\(base,\{slot_key:key\}\)/);
    assert.doesNotMatch(workspace, /source-readiness|Report focus \(optional\)|Advanced: manual sources/);
    assert.match(workspace, /data\.code === 'INSUFFICIENT_SOURCES'/);
    const messages = JSON.parse(read('resources/js/lib/ai-failure-messages.json')).messages;
    for (const key of ['INSUFFICIENT_SOURCES','UNVERIFIED_SOURCES','DRAFT_NOT_RETRYABLE','RETRY_WAITING']) assert.ok(messages[key]);
    const controller = read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php');
    assert.match(controller, /function sourceReadiness/);
    assert.match(controller, /'available' => count\(\$selector->select\(\$settings\)\)/);
    assert.match(controller, /'code' => 'INSUFFICIENT_SOURCES', 'available'/);
});
test('saved connection remains mounted and publication cards use the existing overview design', () => {
    assert.match(setup, /<ConnectionPanel key=\{settings.ai_provider\} inline feature="career-trends"/);
    assert.doesNotMatch(setup, /!providerChanged && <ConnectionPanel/);
    assert.match(setup, /<PublishingCards settings=\{form.data\}/);
    assert.match(setup, /pm-dc-overview/);
    assert.match(setup, /clearInterval\(timer\)/);
});
