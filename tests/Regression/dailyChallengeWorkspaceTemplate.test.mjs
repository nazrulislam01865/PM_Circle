import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const css = read('resources/css/pm-daily-challenge-admin.css');
const brief = read('app/Domain/DailyChallenge/Services/DailyChallengeGenerationBrief.php');
const gateway = read('app/Domain/AI/Services/AiGateway.php');
const worker = read('app/Domain/AI/Services/AiExecutionService.php');
const provider = read('app/Domain/AI/Providers/OpenAiResponsesProvider.php');
test('template has its own responsive right rail and blocks testing unsaved changes', () => {
    assert.match(page, /pm-dc-content-grid[\s\S]*Topic rotation[\s\S]*pm-dc-template-rail[\s\S]*Generation template/);
    assert.match(css, /\.pm-dc-content-grid \{grid-template-columns:minmax\(0,2fr\) minmax\(18rem,1fr\)/);
    assert.match(css, /@container \(max-width: 50rem\).*pm-dc-content-grid.*minmax\(0,1fr\)/);
    assert.match(page, /template\.isDirty\|\|form\.processing\|\|form\.isDirty/);
});
test('inline connection selection uses actual workspace provider, model and credential options', () => {
    const picker = read('resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx');
    const panel = read('resources/js/components/admin/ai/SettingsShared.tsx');
    const backend = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    assert.match(page, /ConnectionPanel inline feature="daily-challenge"/);
    assert.match(picker, /label="Provider" value=\{provider\} options=\{data\.providers\}/);
    assert.match(picker, /inline \? "Model" : "AI model"/);
    assert.match(picker, /inline \? "Server secret reference"/);
    assert.match(picker, /k\.provider_id === provider/);
    assert.match(backend, /'default_provider_id'/);
    assert.match(panel, /ConnectionStatus connection=\{dialogStatus\}/);
    assert.match(picker, /window\.setInterval\(update, 30_000\)/);
    assert.doesNotMatch(page, /id="secret" readOnly/);
});
test('generation carries template and timeout into the provider request', () => {
    assert.match(brief, /'workspace_template'\s*=>\s*array_intersect_key/);
    assert.match(brief, /'timeout_seconds'\s*=>/);
    assert.match(gateway, /authoritative editorial guidance/);
    assert.match(worker, /WorkspaceRules::generatedTags/);
    assert.match(provider, /editorial_brief'\]\['timeout_seconds'/);
});
