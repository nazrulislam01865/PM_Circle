import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const course = read('resources/js/pages/admin/CourseAssistantSettings.tsx');
const assistant = read('resources/js/components/admin/ai/AssistantSettingsForm.tsx');
const interview = assistant.slice(assistant.indexOf('return <div className="pm-ai-interview-settings">'));
const shared = read('resources/js/components/admin/ai/SettingsShared.tsx');
const picker = read('resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx');

test('course settings display the existing inline workspace connection instead of the narrow integration card', () => {
    assert.match(course, /inline feature="lesson_ai_assistant" connection=\{connection\}/);
    assert.doesNotMatch(course, /pm-career-settings-grid|detail="Course AI uses/);
    assert.match(course, /allowTest=\{gatewayEnabled\} refreshHealth=\{false\}/);
    assert.match(picker, /if \(!refreshHealth \|\| !inline/);
    assert.match(shared, /<WorkspaceConnectionPicker inline refreshHealth=\{refreshHealth\}/);
    assert.match(shared, /if \(!allowTest \|\| routingBusy/);
    assert.match(shared, /<ConnectionNotice connection=\{headerStatus\}/);
});

test('course keeps basic access settings and links to centralized response and prompt controls', () => {
    const form = course.slice(course.indexOf('<form id="course-assistant-settings"'), course.indexOf('</form>'));
    for (const field of ['enabled', 'min_plan']) assert.ok(form.includes(`form.setData('${field}'`), field);
    for (const field of ['output_token_limit', 'lesson_context_bytes', 'lesson_history_messages', 'credit_tariff', 'request_daily_limit']) assert.ok(!form.includes(`form.setData('${field}'`), field);
    assert.equal((course.match(/<Actions /g) ?? []).length, 1);
    assert.match(course, /form\.put\(applicationUrl\(path\)/);
    assert.doesNotMatch(course, /<VersionedAiPrompt|Advanced response settings|Advanced connection settings/);
    assert.match(course, /usage-management\?feature=lesson_ai_assistant#feature-limits/);
    assert.match(course, /workspace\/features\?view=prompts#lesson-assistant-instructions/);
});

test('interview uses one inline test for the single operation and blocks testing unsaved settings', () => {
    assert.match(interview, /Enable AI answer review/);
    assert.match(interview, /shared.length > 1 && <AdminChoice/);
    assert.equal((interview.match(/<ReviewConnectionTest/g) ?? []).length, 1);
    assert.match(interview, /enabled=\{gatewayEnabled !== false && selectedTest.enabled && !busy && !dirty\} label="Test connection" compact/);
    assert.doesNotMatch(interview, /<summary>Test saved connection/);
    assert.match(interview, /onSubmit=\{submit\}/);
    assert.match(interview, /type="submit" disabled=\{busy \|\| !dirty \|\| invalidChanged\}/);
    assert.match(interview, /onAdvanced\(op.code\)/);
    assert.match(interview, /<fieldset disabled=\{busy \|\| dirty\}[^>]*>\{advancedChildren\}/);
});

test('existing resume branch and central endpoints remain present; new styling is module-scoped', () => {
    assert.match(assistant, /if \(extraction\) return/);
    assert.match(assistant, /pm-ai-resume-settings/);
    assert.match(interview, /\/admin\/ai\/usage-management/);
    assert.match(picker, /method: 'PUT'.*expected_model: data.model/);
    assert.match(read('resources/css/pm-ai-workspace.css'), /\.pm-ai-interview-settings .*pm-ai-assistant-actions/);
    assert.match(read('resources/css/pm-feature-settings.css'), /\.pm-course-ai-settings .*pm-admin-field-grid/);
});
