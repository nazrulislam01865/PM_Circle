import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const nav = read('resources/js/components/admin/ai/workspace-navigation.ts');
const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
const hub = read('resources/js/pages/admin/AiManagementHub.tsx');
const workspace = read('resources/js/pages/admin/AiWorkspace.tsx');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');

test('one five-entry AI menu keeps every legacy destination accessible through a hub or search', () => {
    const groups = nav.slice(nav.indexOf('export const aiManagementGroups'), nav.indexOf('export function aiManagementGroupFor'));
    assert.deepEqual([...groups.matchAll(/key: '([^']+)'/g)].map(match => match[1]), ['overview','connections','assistants','limits','advanced']);
    assert.deepEqual([...groups.matchAll(/workspace\('([^']+)'/g)].map(match => match[1]).sort(), ['audit','budget','features','health','keys','models','providers','usage']);
    assert.match(groups, /aiSettingsLinks.filter\(link => link.group === 'assistants'\)/);
    assert.match(groups, /aiSettingsLinks.filter\(link => link.group === 'limits'\)/);
    assert.match(layout, /aiManagementGroups.map/);
    assert.doesNotMatch(layout, /id="pm-admin-ai-submenu"/);
    assert.match(layout, /\.\.\.aiWorkspaceLinks/);
    assert.match(layout, /\.\.\.aiSettingsLinks/);
    assert.match(layout, /aiGroup\?\.key === item.key/);
    assert.match(layout, /Back to \{aiGroup.title\}/);
    assert.match(hub, /AiDestinationCards links=\{group.links\}/);
});

test('hubs are authorized and return before any AI data queries', () => {
    const index = controller.slice(controller.indexOf('public function index'), controller.indexOf('private function features'));
    const guard = index.indexOf("$access->authorize($request->user(), 'ai.view_workspace')");
    const hubReturn = index.indexOf("return Inertia::render('admin/AiManagementHub', ['section' => $section])");
    const firstQuery = index.indexOf('app(AiWorkspaceProviders::class)->rows()');
    assert.ok(guard >= 0 && guard < hubReturn && hubReturn < firstQuery);
    for (const section of ['connections','assistants','limits','advanced']) assert.match(controller.slice(0, controller.indexOf('private const FEATURE_SETTINGS')), new RegExp(`'${section}'`));
});

test('setup guidance preserves diagnostics, activation, and advanced key controls', () => {
    const guide = read('resources/js/components/admin/ai/ManagementNavigation.tsx');
    assert.match(guide, /Set up AI in three steps/);
    assert.match(guide, /gatewayEnabled === false/);
    assert.match(workspace, /AiSetupGuide gatewayEnabled=\{gatewayEnabled\}/);
    assert.match(workspace, /Advanced key settings/);
    assert.match(workspace, /workspace-credential-route/);
    assert.match(workspace, /label:k.routing_target/);
    assert.match(workspace, /workspace-credential-pool/);
    assert.match(workspace, /Daily budget \(USD\)/);
    assert.match(workspace, /mutate\('\/credentials\/activate', 'POST'/);
    assert.match(workspace, /testPath\(row\)/);
    assert.match(workspace, /Detailed activity, budgets and feature routing/);
    assert.match(workspace, /\{featureTable\}/);
});
