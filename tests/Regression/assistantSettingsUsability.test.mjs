import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const ui = read('resources/js/components/admin/ai/AssistantSettingsForm.tsx');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
const routing = read('app/Domain/AI/Services/AiFeatureRouting.php');
test('basic assistant form shares compatible choices, retains dedicated extraction and exposes advanced controls', () => {
    assert.match(ui, /operations.filter\(op => op.code !== 'resume_extract'\)/);
    assert.match(ui, /connection\(shared,'assistant-shared'\)/);
    assert.match(ui, /connection\(\[extraction\],'assistant-extraction'\)/);
    assert.match(ui, /Different saved models \(keep existing\)/);
    assert.match(ui, /Different saved connections \(keep existing\)/);
    assert.match(ui, /Test saved connection/);
    assert.match(ui, /Advanced settings/);
    assert.match(ui, /disabled=\{busy \|\| dirty\}/);
    assert.match(ui, /<AdminChoice/);
    assert.doesNotMatch(ui, /<Table/);
});
test('basic module writes are permissioned, scoped, atomic and preserve advanced values', () => {
    const method = controller.slice(controller.indexOf('public function saveAssistantSettings'),controller.indexOf('public function saveFeatureRoute'));
    assert.match(method, /ai.manage_features/);
    assert.match(method, /Rule::in\(\$codes\)/);
    assert.match(method, /'distinct'/);
    assert.match(method, /expected_credential_id/);
    const service = routing.slice(routing.indexOf('public function saveAssistantBasics'), routing.indexOf('public function save(string'));
    assert.match(service, /DB::transaction/);
    assert.match(service, /lockForUpdate/);
    assert.match(service, /409/);
    assert.match(service, /\$this->save\(\$feature/);
    assert.match(service, /'backup_credential_id' => \$route\?->backup_credential_id/);
    assert.match(service, /'strategy' => \$route\?->strategy/);
    assert.doesNotMatch(service, /credit_tariff|daily_usd|request_daily_limit|output_token_limit/);
});
test('other module screens retain their existing controls under reusable advanced disclosures', () => {
    const shared = read('resources/js/components/admin/ai/SettingsShared.tsx');
    assert.match(shared, /export function SettingsDisclosure/);
    assert.match(shared, /onInvalidCapture/);
    for (const [page, title] of [['CourseAssistantSettings','Advanced usage & credits'], ['PmpAiSettings','Advanced tutor settings'], ['CareerTrendSettings','Advanced sources & quality'], ['DailyChallenge','Advanced fallback settings']]) {
        assert.ok(read(`resources/js/pages/admin/${page}.tsx`).includes(`<SettingsDisclosure title="${title}"`));
    }
});
