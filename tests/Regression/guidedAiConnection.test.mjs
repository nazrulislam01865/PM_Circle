import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const service = read('app/Domain/AI/Services/AiGuidedConnection.php');
const page = read('resources/js/pages/admin/AiWorkspace.tsx');
const form = read('resources/js/components/admin/ai/GuidedConnectionFields.tsx');
const routes = read('routes/application.php');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');

test('guided setup exposes the six modules and registered providers with compatibility and active-state enforcement', () => {
    for (const module of ['course', 'trends', 'daily', 'pmp', 'resume', 'interview']) assert.match(service, new RegExp(`'${module}' =>`));
    assert.match(form, /Use this connection for/);
    assert.match(form, /type="password"/);
    assert.match(form, /p.status === 'Active'/);
    assert.match(form, /compatibleModules/);
    assert.match(service, /AiFeatureRouting::supportsAdapter\(\$code, \$profile->adapter\)/);
    assert.doesNotMatch(service, /\$current\['provider'\] === \$profile->adapter/);
    assert.match(form, /profiles.filter\(p => p.supported\)/);
    assert.match(form, /disabled:!usable\(p\)/);
    assert.match(page, /Connect AI service/);
    assert.match(page, /Test & connect/);
});

test('guided routes are authorized and use the existing rate-limited diagnostics', () => {
    assert.match(routes, /workspace\/connect\/\{token\}\/test\/\{step\}.*admin-ai-workspace-test/);
    for (const method of ['prepareGuidedConnection', 'testGuidedConnection', 'finishGuidedConnection', 'testAndActivateKey']) {
        const source = controller.slice(controller.indexOf(`public function ${method}`));
        assert.match(source.slice(0, source.indexOf('\n    }')), /ai.manage_features/);
    }
    assert.match(service, /\$this->credentials->test\(/);
    assert.match(service, /\$this->credentials->save\(/);
    assert.match(service, /\$this->routing->save\(/);
    assert.match(service, /DB::transaction/);
});

test('setup verifies before assignment, preserves defaults, and stores no secret in plan', () => {
    const plan = service.slice(service.indexOf('$plan = [\'ids\''), service.indexOf('private function plan'));
    assert.doesNotMatch(plan, /\$data\['secret'\]/);
    assert.match(service, /pm:ai-guided:.*\$actor/);
    assert.match(service, /\$current === \$operation\['expected'\]/);
    assert.match(service, /revision === 1/);
    assert.match(service, /\$this->recent\(\$test\['verified_at'\]\)/);
    assert.match(service, /'backup_credential_id' => \$route/);
    assert.doesNotMatch(service, /->activate\(/);
    assert.match(page, /result.code!=='OPERATION_VERIFIED'/);
    assert.match(page, /\/finish`/);
});

test('manual default activation still checks the successful-test requirement on the server', () => {
    const credentials = read('app/Domain/AI/Services/AiWorkspaceCredentials.php');
    assert.match(credentials, /public function testAndActivate/);
    assert.match(credentials, /subMinutes\(15\)/);
    assert.match(credentials, /\$this->test\(\$id, \$actor, \$access\)/);
    assert.match(credentials, /\$this->activate\(\$slot, \$id, \$actor, \$access\)/);
    assert.match(page, /credentials\/test-and-activate/);
    assert.match(page, /Technical details/);
});
