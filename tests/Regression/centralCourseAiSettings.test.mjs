import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/CourseAssistantSettings.tsx');
const editor = read('resources/js/components/admin/ai/AiFeatureLimitEditor.tsx');
const usage = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
const routing = read('app/Domain/AI/Services/AiFeatureRouting.php');
const local = read('app/Http/Controllers/Admin/AI/FeatureSettingsController.php');
const workspace = read('resources/js/pages/admin/AiWorkspace.tsx');
const limitFields = ['output_token_limit', 'lesson_context_bytes', 'lesson_history_messages'];

test('Course AI response controls appear only in the central usage form, with current values', () => {
    for (const key of limitFields) {
        assert.match(editor, new RegExp(`fields\\.${key}`));
        assert.ok(usage.includes(`'${key}' =>`));
        assert.ok(!page.includes(`form.setData('${key}'`));
    }
    assert.match(usage, /LessonAiContext::limits\(\$row\)/);
    assert.match(editor, /row.code === 'lesson_ai_assistant'/);
    assert.match(editor, /fields\[key\] !== initial\[key\]/);
    assert.match(read('resources/js/pages/admin/AiUsageManagement.tsx'), /initialFeature=\{initialFeature\}/);
    assert.match(editor, /rows.some\(row=>row.code===initialFeature\)/);
    assert.match(workspace, /'trend_draft','lesson_ai_assistant'\]\.includes\(routeModal.code\)/);
});

test('Central limits are validated per feature and reuse the audited quota writer', () => {
    const save = usage.slice(usage.indexOf('public function saveFeatureLimits'), usage.indexOf('private function authorizeMemberLookup'));
    assert.match(save, /'ai.manage_quotas'/);
    assert.match(save, /\$feature === AiFeatureCatalog::LESSON_ASSISTANT/);
    assert.match(save, /'between:50,5000'/);
    assert.match(save, /'between:6000,18000'/);
    assert.match(save, /Rule::in\(\[0, 2, 4, 6, 8, 10, 12\]\)/);
    assert.match(save, /\$routing->saveUsageLimits/);
    const writer = routing.slice(routing.indexOf('public function saveUsageLimits'),routing.indexOf('private function catalogSettings'));
    assert.match(writer, /\$feature === AiFeatureCatalog::LESSON_ASSISTANT/);
    assert.match(writer, /array_flip\(\['lesson_context_bytes', 'lesson_history_messages'\]\)/);
    assert.match(writer, /feature.usage.update/);
    assert.doesNotMatch(writer, /\$this->compatible\(|Http::|->test\(/);
});

test('Basic course saves cannot overwrite centrally managed limits or credit tariff', () => {
    const save = local.slice(local.indexOf('public function updateCourseAssistant'),local.indexOf('public function connection'));
    for (const key of [...limitFields,'credit_tariff']) assert.ok(save.includes(`'${key}' => ['missing']`));
    const writer = routing.slice(routing.indexOf('public function saveLessonSettings'),routing.indexOf('public function saveUsageLimits'));
    assert.match(writer, /array_flip\(\['enabled', 'min_plan'\]\)/);
    assert.doesNotMatch(writer, /ai_workspace_feature_routes/);
});

test('Course prompt editor is relocated to the central workspace without changing prompt versioning', () => {
    assert.doesNotMatch(page, /<VersionedAiPrompt/);
    assert.match(workspace, /id="lesson-assistant-instructions"><VersionedAiPrompt feature="lesson_ai_assistant"/);
    assert.match(page, /workspace\/features\?view=prompts#lesson-assistant-instructions/);
    assert.match(read('resources/js/components/admin/InterviewReviewPrompt.tsx'), /expected_version: prompt.version/);
});
