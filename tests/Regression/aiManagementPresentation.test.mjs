import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const workspace = read('resources/js/pages/admin/AiWorkspace.tsx');
const health = read('resources/js/components/admin/ai/WorkspaceHealthCards.tsx');
const navigation = read('resources/js/components/admin/ai/WorkspaceNavigation.tsx');
const usage = read('resources/js/pages/admin/AiUsageManagement.tsx');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
const usageController = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
const css = read('resources/css/pm-ai-workspace.css');
test('overview and connection monitoring share real credential cards without calling the provider', () => {
    assert.equal((workspace.match(/<HealthCards rows=\{healthRows\}/g) ?? []).length, 2);
    assert.match(workspace, /useState\('health'\)/);
    assert.match(health, /connectionPresentation\(/);
    assert.match(health, /Last test passed/);
    assert.match(health, /legacy_image_only/);
    assert.doesNotMatch(health, /fetch\(|setInterval\(|router\.reload/);
    assert.match(health, /Last checked:/);
});
test('health histories query only the selected tab and retain tab identity on server pages', () => {
    assert.match(controller, /\$data\['healthView'\] === 'connections'/);
    assert.match(controller, /\$data\['healthView'\] === 'events'/);
    assert.match(controller, /\$data\['healthView'\] === 'failures'/);
    assert.match(controller, /->appends\(\['view' => 'events'\]\)/);
    assert.match(controller, /->appends\(\['view' => 'failures'\]\)/);
    assert.match(workspace, /<WorkspacePagination page=\{healthEvents\}/);
    assert.match(workspace, /<WorkspacePagination page=\{failures\}/);
});
test('audit history is paginated in both locations and loaded only for the requested usage report', () => {
    assert.match(controller, /->paginate\(15\)/);
    assert.match(usageController, /\$report === 'audit' && \$request->query\('tab'\) === 'reports'/);
    assert.match(usageController, /->paginate\(15, \['\*'\], 'audit_page'\)->appends\(\['tab' => 'reports', 'report' => 'audit'\]\)/);
    assert.match(usage, /<WorkspacePagination page=\{audit\} preserveState/);
    assert.match(navigation, /page\.total/);
    assert.match(navigation, /page\.links\.filter/);
    assert.match(navigation, /applicationUrl\(page\.next_page_url\)/);
});
test('feature routing has search, bounded pagination and a dedicated prompt tab', () => {
    assert.match(workspace, /<RegistryTable key=\{search\}/);
    assert.match(navigation, /rows\.slice\(start, start \+ pageSize\)/);
    assert.match(workspace, /features\?view=prompts/);
    assert.match(workspace, /#lesson-assistant-instructions/);
    assert.match(read('resources/js/pages/admin/CourseAssistantSettings.tsx'), /features\?view=prompts#lesson-assistant-instructions/);
});
test('usage plan edit controls retain existing endpoint and separate report sections', () => {
    assert.match(usage, /Membership AI configuration saved/);
    assert.match(usage, /<AiPlanConfiguration/);
    assert.match(usage, /\/admin\/ai\/plan-configuration/);
    assert.match(usage, /reportView === 'consistency'/);
    assert.match(usage, /reportView === 'audit' && audit/);
});
test('shared layout has compact status labels, responsive cards and wrapped log details', () => {
    assert.match(read('resources/js/components/admin/ai/WorkspaceShared.tsx'), /diagnostic \? connectionPresentation/);
    assert.match(css, /\.pm-ai-log-table td\{[^}]*overflow-wrap:anywhere/);
    assert.match(css, /\.pm-ai-health-grid\{[^}]*grid-template-columns:repeat\(auto-fit/);
    assert.match(css, /\.pm-ai-workspace--standard\).*h1\{font-size:var\(--text-h1\)/);
    assert.match(css, /\.pm-ai-workspace-tabs\{gap:0;flex-wrap:nowrap;overflow-x:auto/);
});
