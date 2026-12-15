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
test('content and template have mutually exclusive full-width tabs and remove test generation controls', () => {
    assert.match(page, /aria-label="Content settings"/);
    assert.match(page, /contentTab==='topics'&&<Panel title="Topic rotation & keywords"/);
    assert.match(page, /contentTab==='template'&&<div[\s\S]*?<Panel title="Generation template"/);
    assert.match(css, /\.pm-dc-content-tabs \{width:100%;min-width:0\}/);
    assert.doesNotMatch(page, /test-generation-count|>Test generation</);
});
test('inline connection selection uses actual workspace provider, model and credential options', () => {
    const picker = read('resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx');
    const panel = read('resources/js/components/admin/ai/SettingsShared.tsx');
    const backend = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    assert.match(page, /ConnectionPanel inline feature="daily-challenge"/);
    assert.match(picker, /label="Provider" value=\{provider\} options=\{data\.providers\}/);
    assert.match(picker, /inline \? "Model" : "AI model"/);
    assert.match(picker, /inline \? "API credential"/);
    assert.match(picker, /k\.provider_id === provider/);
    assert.match(backend, /'default_provider_id'/);
    assert.match(panel, /ConnectionStatus connection=\{headerStatus\}/);
    assert.match(picker, /window\.setInterval\(update, 30_000\)/);
    assert.doesNotMatch(page, /id="secret" readOnly/);
});
test('generation carries template and timeout into the provider request', () => {
    assert.equal([...brief.matchAll(/'workspace_template'\s*=>\s*GenerationTemplate::snapshot\(\$rules\)/g)].length, 2);
    assert.match(brief, /'timeout_seconds'\s*=>/);
    assert.match(gateway, /authoritative editorial guidance/);
    assert.match(worker, /WorkspaceRules::generatedTags/);
    assert.match(provider, /editorial_brief'\]\['timeout_seconds'/);
});

test('content and template settings permit 6000 characters without changing list safeguards', () => {
    const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
    const content = controller.match(/'content' => \[.*\],/)[0];
    for (const field of ['keywords', 'topics', 'tone', 'guidance']) {
        assert.match(content, new RegExp(`'${field}'=>'[^']*\\|max:6000'`));
    }
    assert.match(controller, /'template' => array_fill_keys\(\['tags','title','situation','question','takeaway','facts','tag_instruction'\], 'required\|string\|max:6000'\)/);
    assert.match(controller, /'assessment' => \['criteria'=>'required\|string\|max:6000'/);
    assert.match(controller, /count\(\$tags\) > 40/);
    for (const item of ['keyword', 'topic', 'tag']) {
        assert.ok(controller.includes(`mb_strlen($${item}) > 80`));
    }
    assert.match(controller, /'cover_prompt'=>'sometimes\|nullable\|string\|max:1000'/);
    assert.doesNotMatch(page, /maxLength=/);
});
