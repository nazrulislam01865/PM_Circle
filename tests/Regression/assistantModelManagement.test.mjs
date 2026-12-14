import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/AiWorkspace.tsx');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
const routes = read('routes/application.php');

test('keys page loads six existing assistant operations and uses their effective primary key', () => {
    assert.match(controller, /'course-assistant' => \[AiFeatureCatalog::LESSON_ASSISTANT, AiFeatureCatalog::STARTING_POINT\]/);
    assert.match(controller, /\$this->features\(array_merge\(\.\.\.array_values\(self::FEATURE_SETTINGS\)\)\)/);
    for (const code of ['lesson_ai_assistant','course_starting_point','resume_analyze','resume_rewrite','resume_extract','interview_answer_review']) assert.ok(page.includes(code));
    assert.match(page, /primaryKey\(f\)\?\.id===row.id/);
    assert.match(page, /can\('ai_workspace.manage'\)/);
    assert.match(page, /Change model for/);
});
test('model-only save uses existing validated settings route with optimistic concurrency', () => {
    const submit = page.slice(page.indexOf("if (modal.kind === 'assistant-model')"), page.indexOf("if (modal.kind === 'route') void mutate"));
    assert.match(submit, /expected_model:f.model/);
    assert.match(submit, /expected_credential_id:/);
    assert.match(submit, /expected_enabled:/);
    assert.match(submit, /primary_model:routeFields.primary_model/);
    assert.doesNotMatch(submit, /backup_model:|credit_tariff:|daily_usd:|output_token_limit:/);
    assert.match(routes, /\['course-assistant', 'resume-assistant', 'interview-assistant'\]\)->name\('workspace.assistant-settings.save'\)/);
});
test('the dialog tests the exact operation and model, and shows missing price information', () => {
    assert.match(page, /testPath\(assistantModal.row\),'POST',\{feature:assistantModal.feature.code,model:routeFields.primary_model\}/);
    assert.match(page, /verifiedAssistantModel===routeFields.primary_model/);
    assert.match(page, /assistantModelOptions/);
    assert.match(page, /price required/);
    assert.match(page, /m.provider===assistantModal.row.provider/);
    assert.match(controller, /\$credentials->testEnvironment\(\$slot, \$request->user\(\)->id, \$access, \$target\)/);
});
