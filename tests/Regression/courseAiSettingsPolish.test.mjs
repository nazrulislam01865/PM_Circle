import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/CourseAssistantSettings.tsx');
const shared = read('resources/js/components/admin/ai/SettingsShared.tsx');
const picker = read('resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx');
const css = read('resources/css/pm-feature-settings.css');
test('assistant actions stay inside their own card and submit only basic settings', () => {
    assert.match(page, /<Panel title="Assistant configuration"[\s\S]*pm-course-ai-access-grid[\s\S]*<Actions form="course-assistant-settings"[\s\S]*<\/Panel>\s*<\/form>/);
    assert.match(page, /useForm\(\{\s*enabled: Boolean\(feature\?\.enabled\),\s*min_plan: feature\?\.min_plan \?\? 'plus',\s*\}\)/);
    assert.match(page, /form\.put\(applicationUrl\(path\)/);
    assert.match(page, /form\.reset\(\); form\.clearErrors\(\)/);
});
test('central controls retain their original destinations and use accessible links', () => {
    for (const destination of ['/admin/ai/usage-management?feature=lesson_ai_assistant#feature-limits','/admin/ai/workspace/features','/admin/ai/workspace/features?view=prompts#lesson-assistant-instructions']) assert.ok(page.includes(`href={applicationUrl("${destination}")}`));
    assert.match(page, /pm-course-ai-central-grid/);
    assert.match(page, /aria-hidden="true"/);
});
test('rate-limit copy preserves the original diagnostic details and existing status logic', () => {
    const controls = read('resources/js/components/admin/ai/ConnectionControls.tsx');
    const presentation = read('resources/js/components/admin/ai/connection-presentation.ts');
    assert.match(presentation, /PROVIDER_RATE_LIMITED/);
    assert.match(presentation, /label:'Rate limited'/);
    assert.match(shared, /<ConnectionNotice connection=\{headerStatus\}/);
    assert.match(controls, /<summary>Connection details<\/summary>[\s\S]*<p>\{connection.message\}<\/p>/);
    assert.match(shared, /feature === 'lesson_ai_assistant' \? 'Test saved connection' : 'Test connection'/);
});
test('course action labels do not change diagnostic guards or auto-refresh behavior', () => {
    assert.match(picker, /const isCourseInline = inline && operation === 'lesson_ai_assistant'/);
    assert.match(picker, /isCourseInline \? 'Verify API key' : 'Test credential'/);
    assert.match(picker, /const canTest = .* !changed && !loading && !busy/);
    assert.match(shared, /if \(!allowTest \|\| routingBusy \|\| !operationReady \|\| !dialogStatus.configured\) return/);
    assert.match(page, /allowTest=\{gatewayEnabled\} refreshHealth=\{false\}/);
});
test('layout additions are scoped and stack on small screens', () => {
    assert.match(css, /\.pm-course-ai-settings \.pm-course-ai-access-grid \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(css, /@media\(max-width:45rem\) \{\s*\.pm-course-ai-settings \.pm-course-ai-access-grid \{ grid-template-columns:minmax\(0,1fr\)/);
    assert.match(css, /\.pm-course-ai-settings \.pm-course-ai-central-grid > a:is\(:hover,:focus-visible\)/);
});
