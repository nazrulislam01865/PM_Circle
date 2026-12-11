import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const catalog = read('resources/js/pages/admin/InterviewCatalog.tsx');
const settings = read('resources/js/components/admin/InterviewPracticeSettings.tsx');
const tabs = read('resources/js/components/admin/InterviewAdminTabs.tsx');
const workspace = read('resources/js/pages/admin/AiWorkspace.tsx');
const assistant = read('resources/js/components/admin/ai/AssistantSettingsForm.tsx');

test('create and edit use the same inline form, with lists hidden while editing', () => {
    assert.match(catalog, /const editing = Boolean\(editor \|\| importOpen\)/);
    assert.match(catalog, /\{!editing && <>/);
    assert.match(catalog, /\{editor && <section className="pm-admin-panel pm-interview-inline-editor"/);
    assert.match(catalog, /Back to list/);
    assert.match(catalog, /onError: next => setErrors\(next\), onSuccess: \(\) => setEditor\(null\)/);
    assert.match(catalog, /method: id \? 'patch' : 'post'/);
    assert.doesNotMatch(catalog, /\{editor && <Dialog/);
});
test('import is inline, retaining upload validation, and only deletion uses a dialog', () => {
    assert.match(catalog, /\{importOpen && <section className="pm-admin-panel pm-interview-inline-editor"/);
    assert.match(catalog, /router\.post\(applicationUrl\(`\$\{base\}\/questions\/import`\)/);
    assert.match(catalog, /forceFormData: true/);
    assert.match(catalog, /file\.size === 0 \|\| file\.size > 5 \* 1024 \* 1024/);
    assert.equal((catalog.match(/<Dialog open/g) ?? []).length, 1);
    assert.match(catalog, /\{deleting && <Dialog/);
});
test('practice settings use one panel, omit label writes and preserve partial updates', () => {
    assert.equal((settings.match(/pm-admin-panel pm-interview-practice-panel/g) ?? []).length, 1);
    for (const name of ['Member page content', 'Question selection', 'Professions &amp; focus areas']) assert.ok(settings.includes(name));
    assert.doesNotMatch(settings, /SettingsDisclosure/);
    assert.doesNotMatch(settings, /mix_labels/);
    assert.match(settings, /Object\.entries\(optional\)\.filter/);
    assert.match(settings, /\{ minutes_per_question: draft\.minutes_per_question, \.\.\.changes \}/);
    assert.match(settings, /onSuccess: page => reset/);
    assert.match(read('app/Http/Controllers/Admin/InterviewCatalogController.php'), /array_replace\(PracticeSettings::defaults\(\), json_decode/);
});
test('interview AI tab mounts the existing permission-checked AI workspace and save endpoint', () => {
    assert.match(tabs, /applicationUrl\(`\$\{base\}\/ai`\)/);
    assert.match(workspace, /<InterviewAdminTabs active="ai"\/>/);
    assert.match(workspace, /centralControls=\{interviewContext\}/);
    assert.match(workspace, /mutate\(`\/assistant-settings\/\$\{section\}`, 'PUT', \{changes\}\)/);
    const routes = read('routes/application.php');
    const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    assert.match(routes, /Route::get\('\/interview-preparation\/ai'.*'interviewSettings'/);
    assert.match(controller, /return \$this->index\(\$request, 'interview-assistant'.*interviewContext: true\)/);
    assert.match(controller, /\$access->authorize\(\$request->user\(\), 'ai.view_workspace'\)/);
    assert.match(controller, /'interview-assistant' => \['interview_answer_review'\]/);
});
test('advanced AI controls remain central and tests remain manual', () => {
    assert.match(assistant, /centralControls \? <Panel title="Central AI controls"/);
    assert.match(assistant, /\/admin\/ai\/usage-management/);
    assert.match(assistant, /\/admin\/ai\/workspace\/interview-assistant/);
    assert.match(assistant, /selectedTest.enabled && !busy && !dirty/);
    assert.doesNotMatch(catalog, /<InterviewReviewPrompt/);
});
