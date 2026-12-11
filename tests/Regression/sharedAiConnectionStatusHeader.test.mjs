import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connectionPresentation as present } from '../../resources/js/components/admin/ai/connection-presentation.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const base = {connected:false, configured:true, message:'Saved diagnostic'};
const status = extra => present({...base,...extra});
test('provider throttling and local budget limits remain distinct', () => {
    for (const code of ['PROVIDER_RATE_LIMITED','POST_CHECK_RATE_LIMITED','MODERATION_RATE_LIMITED']) assert.deepEqual([status({code}).label,status({code}).tone],['Rate limited','warning']);
    assert.equal(status({code:'PROVIDER_QUOTA_EXHAUSTED'}).label,'Provider quota reached');
    assert.equal(status({code:'FEATURE_AI_BUDGET_REACHED'}).label,'Budget restricted');
});
test('saved verification is not inferred from a configured route or a credential-only test', () => {
    assert.equal(status({connected:true,code:null}).label,'Connected');
    assert.equal(status({connected:true,code:'OPERATION_VERIFIED'}).label,'Connected');
    assert.equal(status({connected:true,verification:'model'}).label,'Model access verified');
    assert.equal(status({code:'NOT_TESTED',credential_health_code:'OPERATION_VERIFIED'}).label,'Test required');
    assert.equal(status({code:'IMAGE_CONFIGURED'}).label,'Configured');
});
test('a more recent credential failure supersedes old success, but not vice versa', () => {
    const checked_at = '2026-12-11T12:00:00Z';
    const health = {connected:true,code:null,checked_at,credential_health_code:'PROVIDER_RATE_LIMITED'};
    assert.equal(status({...health,credential_checked_at:'2026-12-11T12:01:00Z'}).label,'Rate limited');
    assert.equal(status({...health,credential_checked_at:'2026-12-11T11:59:00Z'}).label,'Connected');
    assert.equal(status({code:'PROVIDER_RATE_LIMITED',credential_health_code:'OPERATION_VERIFIED'}).label,'Rate limited');
});
test('disabled, missing, loading, failed status fetch and permissions are distinct', () => {
    assert.equal(status({code:'FEATURE_DISABLED',configured:false,credential_health_code:'PROVIDER_RATE_LIMITED'}).label,'Disabled');
    assert.equal(status({code:'PROVIDER_NOT_CONFIGURED',configured:false}).label,'Not configured');
    assert.equal(status({code:'STATUS_LOADING',configured:false}).label,'Checking status');
    assert.equal(status({code:'STATUS_UNAVAILABLE',configured:false}).label,'Status unavailable');
    assert.equal(status({code:'MODEL_PRICE_MISSING',configured:false}).label,'Configuration required');
    assert.equal(status({code:'PROVIDER_PERMISSION_DENIED'}).label,'Access denied');
    assert.equal(status({code:'TEST_TIMEOUT'}).label,'Test incomplete');
    assert.equal(status({pending:true,code:'NOT_TESTED'}).label,'Testing…');
});
test('all text feature pages use the same header and notice', () => {
    const shared=read('resources/js/components/admin/ai/SettingsShared.tsx');
    const assistant=read('resources/js/components/admin/ai/AssistantSettingsForm.tsx');
    for (const [page,feature] of [['CourseAssistantSettings','lesson_ai_assistant'],['DailyChallenge','daily-challenge'],['CareerTrendSettings','career-trends'],['PmpAiSettings','pmp']]) assert.ok(read(`resources/js/pages/admin/${page}.tsx`).includes(`feature="${feature}"`));
    assert.match(shared, /action=\{<ConnectionStatus connection=\{headerStatus\}/);
    assert.match(shared, /<ConnectionNotice connection=\{headerStatus\}/);
    assert.equal((assistant.match(/<ConnectionNotice connection=/g)||[]).length,3);
    assert.match(assistant, /onDiagnostic=\{result=>recordDiagnostic/);
    assert.match(read('resources/js/pages/admin/AiWorkspace.tsx'), /operations=\{features\}/);
});
test('saved status reads reuse the existing authorized endpoints and never initiate paid tests', () => {
    const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    const index = controller.slice(controller.indexOf('public function index'),controller.indexOf('private function features'));
    assert.match(index, /ai.view_workspace/);
    assert.match(index, /\$diagnostics->status\(/);
    assert.match(index, /\$credentials->healthFor\(/);
    assert.doesNotMatch(index, /->test\(|->probe\(|->queueTest\(/);
    const controls=read('resources/js/components/admin/ai/ConnectionControls.tsx');
    assert.doesNotMatch(controls,/fetch\(|setInterval\(/);
    assert.match(controls, /<summary>Connection details<\/summary>/);
});
test('image connection distinguishes legacy text credential health from dedicated image verification', () => {
    const controller=read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    assert.match(controller, /\$dedicated = \$key\?->slot === EditorialImageConnection::SLOT/);
    assert.match(controller, /\$health = \$dedicated && \$key->checked_at/);
    const picker=read('resources/js/components/admin/ai/EditorialImageConnectionPicker.tsx');
    assert.match(picker, /<ConnectionStatus connection=\{saved\}/);
    assert.match(picker, /<ConnectionNotice connection=\{saved\}/);
});
