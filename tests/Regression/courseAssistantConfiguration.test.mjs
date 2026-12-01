import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const catalog = 'app/Domain/AI/Services/AiFeatureCatalog.php';
test('dedicated course feature extends the response schema without changing quota family', () => {
    const result = JSON.parse(execFileSync('php', ['-r', `require '${catalog}'; $c=new App\\Domain\\AI\\Services\\AiFeatureCatalog; echo json_encode([$c->isChat('lesson_ai_assistant'),$c->family('lesson_ai_assistant'),$c->schema('lesson_ai_assistant'),$c->schema('ask_ai')]);`], {encoding:'utf8'}));
    assert.equal(result[0],true); assert.equal(result[1],'feature:ask_ai'); assert.deepEqual(result[2].required,['answer','nextStep','references','suggested_followups']); assert.deepEqual(result[3].required,['answer','nextStep']);
});
test('migration creates only disabled configuration and protects financial history', () => {
    const migration=read('database/migrations/2026_12_01_000001_register_lesson_ai_assistant.php');
    assert.match(migration, /'enabled' => false/); assert.match(migration, /'published_at' => now\(\)/); assert.match(migration, /ai_requests.*exists\(\)/);
    assert.doesNotMatch(migration, /Schema::|ai_credit_grants|ai_chat_limit_policies/);
});
test('all clients and session checks use the course-specific feature', () => {
    const gateway=read('app/Domain/AI/Services/AiGateway.php');
    assert.match(gateway,/\$featureCode === 'ask_ai'.*course_slug/); assert.match(gateway,/\$featureCode = AiFeatureCatalog::LESSON_ASSISTANT/);
    assert.match(read('app/Http/Controllers/AI/LessonAiSessionController.php'),/get\(AiFeatureCatalog::LESSON_ASSISTANT\)/);
    assert.match(read('app/Domain/AI/Services/AiSubjectContext.php'),/\$feature === AiFeatureCatalog::LESSON_ASSISTANT/);
    assert.match(read('app/Http/Controllers/AI/AiConversationController.php'),/abort_if\(.*LessonAiContext::isLesson/);
});
test('dedicated admin navigation and shared form support permissions, plan and limits',()=>{
    const ui=read('resources/js/pages/admin/AiWorkspace.tsx'); const ctrl=read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    assert.match(read('resources/js/layouts/admin/AdminLayout.tsx'),/Course AI Assistant.*course-assistant/);
    assert.match(ui,/min_plan:routeFields.min_plan/); assert.match(ui,/request_daily_limit:routeFields/); assert.match(ui,/credit_tariff:Number\(routeFields.credit_tariff\)/);
    assert.match(ctrl,/ai.manage_quotas/); assert.match(ctrl,/Rule::in\(\['plus', 'pro'\]\)/);
    assert.match(read('app/Domain/AI/Services/AiFeatureRouting.php'),/'min_plan' => 'min_plan'/);
});
test('admin diagnostic and versioned prompt use existing shared endpoints',()=>{
    const routes=read('routes/web.php');const diagnostic=read('app/Domain/AI/Services/FeatureConnectionStatus.php');
    assert.match(routes,/prompts\/lesson_ai_assistant/); assert.match(routes,/lesson_ai_assistant'\]\)->whereUuid/);
    assert.match(diagnostic,/Synthetic planning lesson/); assert.match(diagnostic,/AiBudgetService::class/);
    assert.match(read('resources/js/pages/admin/CourseAssistantSettings.tsx'),/<VersionedAiPrompt feature="lesson_ai_assistant"/);
    assert.match(read('app/Http/Controllers/Admin/AI/AiManagementController.php'),/AiFeatureCatalog::LESSON_ASSISTANT\], true\)/);
});

test('course settings is a dedicated shared-layout page with an old-link redirect', () => {
    const ui=read('resources/js/pages/admin/CourseAssistantSettings.tsx');
    const workspace=read('resources/js/pages/admin/AiWorkspace.tsx');
    const controller=read('app/Http/Controllers/Admin/AI/FeatureSettingsController.php');
    const routes=read('routes/web.php');
    for (const component of ['AdminLayout','ConnectionPanel','Actions','Panel','Notices','CheckField','VersionedAiPrompt']) assert.ok(ui.includes(`<${component}`));
    assert.match(ui, /feature="lesson_ai_assistant" connection=\{connection\}/);
    assert.match(ui, /form\.put\(path/);
    assert.match(ui, /form\.reset\(\)/);
    assert.match(ui, /canBudget \? \{/);
    assert.match(routes, /Route::get\('\/course-assistant-settings'.*'courseAssistant'/);
    assert.match(routes, /Route::put\('\/course-assistant-settings'.*'updateCourseAssistant'/);
    assert.match(controller, /Inertia::render\('admin\/CourseAssistantSettings'/);
    assert.match(controller, /\$routing->saveLessonSettings\(\$data/);
    assert.doesNotMatch(workspace, /courseAssistant|<VersionedAiPrompt/);
    assert.match(read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php'), /redirect\(\)->route\('admin\.ai\.course-assistant-settings\.index'\)/);
});
test('shared connection selector includes the course operation and preserves the original route writer', () => {
    const ui=read('resources/js/components/admin/ai/SettingsShared.tsx');
    const controller=read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    assert.match(ui, /feature === 'lesson_ai_assistant' \? \[\{ value: 'lesson_ai_assistant'/);
    assert.match(ui, /<WorkspaceConnectionPicker/);
    assert.match(controller, /AiFeatureCatalog::LESSON_ASSISTANT => AiFeatureCatalog::LESSON_ASSISTANT/);
    assert.match(controller, /'trend_draft', AiFeatureCatalog::LESSON_ASSISTANT\], true\), 404/);
});
test('course settings save does not rewrite routes and shares tariff and prompt guards', () => {
    const routing=read('app/Domain/AI/Services/AiFeatureRouting.php');
    const settings=routing.slice(routing.indexOf('public function saveLessonSettings'),routing.indexOf('private function catalogSettings'));
    assert.match(settings,/lockForUpdate\(\)/);
    assert.match(settings,/catalogSettings\(\$row, \$data\)/);
    assert.match(settings,/assertPublishedPrompt\(/);
    assert.match(settings,/feature.settings.update/);
    assert.doesNotMatch(settings,/ai_workspace_feature_routes|primary_credential_id|backup_credential_id/);
    assert.match(routing,/\$settings\['tariff_version'\] = \$row->tariff_version \+ 1/);
});
