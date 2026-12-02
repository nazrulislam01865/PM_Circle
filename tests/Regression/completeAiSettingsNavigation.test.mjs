import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
const page = read('resources/js/pages/admin/AiWorkspace.tsx');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');

test('all feature links appear in the feature hub and search with query-aware Daily Challenge selection', () => {
    const menu = read('resources/js/components/admin/ai/workspace-navigation.ts');
    for (const path of ['/course-assistant-settings', '/career-trends', '/daily-challenge/workspace?section=setup&tab=ai', '/pmp-settings', '/workspace/resume-assistant', '/workspace/interview-assistant', '/usage-management', '/refill-packages']) assert.ok(menu.includes('/admin/ai' + path), path);
    assert.match(layout, /aiManagementGroupFor\(active,/);
    assert.match(menu, /group.links.some\(link => link.href === href\)/);
    assert.match(layout, /selectedDailySection === "setup" && selectedDailyTab === "ai"/);
    assert.match(read('resources/js/pages/admin/DailyChallenge.tsx'), /selectedDailyTab=\{tab\}/);
    assert.match(layout, /\.\.\.aiSettingsLinks/);
});

test('new settings pages load only their existing feature records and credential pools', () => {
    assert.match(controller, /'resume-assistant' => \['resume_analyze', 'resume_rewrite', 'resume_extract'\]/);
    assert.match(controller, /'interview-assistant' => \['interview_answer_review'\]/);
    assert.match(controller, /\$this->features\(\$featureSettings\)/);
    assert.match(controller, /whereIn\('code', \$only\)/);
    assert.match(controller, /whereIn\('feature_code', \$only\)/);
    assert.match(controller, /'resume-assistant' => \['api_key', 'resume_extract_api_key'\]/);
    assert.match(controller, /'interview-assistant' => \['api_key'\]/);
    assert.match(controller, /'ai.view_workspace'/);
});

test('settings reuse the existing advanced route form, connection tests and prompts', () => {
    assert.match(page, /if \(section === 'features'\)/);
    assert.match(page, /if \(settingsPage\) content = <AssistantSettingsForm/);
    assert.match(page, /mutate\(`\/features\/\$\{modal.feature.code\}`, 'PUT'/);
    assert.match(page, /settingsPage\.prompts/);
    assert.match(page, /ReviewConnectionTest/);
    assert.match(read('resources/js/components/admin/ai/AssistantSettingsForm.tsx'), /keys\?slot=resume_extract_api_key/);
    assert.match(page, /f.configured_enabled\?\?f.enabled/);
    assert.match(controller, /'configured_enabled' => \$resumeSettings->configuredEnabled\(\)/);
    assert.match(read('app/Domain/AI/Services/ResumeExtractionSettings.php'), /config\('pm-ai.enabled'\) && \$this->configuredEnabled\(\)/);
});
