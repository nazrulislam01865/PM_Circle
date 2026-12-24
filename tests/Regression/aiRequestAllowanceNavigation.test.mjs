import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aiManagementGroupFor, aiSettingsLinks, canSeeRequestAllowances, requestAllowanceDestination } from '../../resources/js/components/admin/ai/workspace-navigation.ts';

const source = path => readFileSync(new URL('../../'+path, import.meta.url), 'utf8');
const can = (...permissions) => permission => permissions.includes(permission);
test('Request allowances remains searchable and part of the Usage & limits hub', () => {
    assert.equal(requestAllowanceDestination.href, '/admin/ai/usage-management?tab=requests');
    assert.equal(aiSettingsLinks.filter(link => link.href === requestAllowanceDestination.href).length, 1);
    assert.equal(aiManagementGroupFor(requestAllowanceDestination.href)?.key, 'limits');
    assert.equal(aiManagementGroupFor('/admin/ai/usage-management')?.key, 'limits');
    assert.equal(aiManagementGroupFor('/admin/ai/workspace/keys')?.key, 'connections');
});
test('usage managers, member assigners and credit assigners can discover the destination, but not view-only or editorial staff', () => {
    const view = 'ai_usage.view';
    for (const action of ['ai_usage.manage','ai_usage.assign']) assert.equal(canSeeRequestAllowances(can(view,action)), true);
    assert.equal(canSeeRequestAllowances(can(view,'ai_credits.view','ai_credits.assign')), true);
    for (const permissions of [[],[view],['ai_usage.assign'],['editorial.view','editorial.manage'],[view,'ai_credits.view'],[view,'ai_credits.assign']]) {
        assert.equal(canSeeRequestAllowances(can(...permissions)), false);
    }
    assert.equal(canSeeRequestAllowances(() => true), true);
});
test('context links are permission-guarded and retain launch-mode base paths; staff editorial operations are distinguished', () => {
    const shortcut = source('resources/js/components/admin/ai/RequestAllowanceShortcut.tsx');
    assert.match(shortcut,/if \(!canSeeRequestAllowances\(can\)\) return null/);
    assert.match(shortcut,/applicationUrl\(requestAllowanceDestination.href\)/);
    for (const page of ['CourseAssistantSettings','AiWorkspace','DailyChallenge','NewsletterAiSetup']) {
        assert.match(source('resources/js/pages/admin/'+page+'.tsx'), /<RequestAllowanceShortcut/);
    }
    assert.match(source('resources/js/pages/admin/NewsletterAiSetup.tsx'), /Staff newsletter generation uses the editorial connection and budget/);
    assert.match(source('resources/js/pages/admin/AiManagementHub.tsx'),/requestAllowanceDestination.href \|\| canSeeRequestAllowances\(can\)/);
    assert.match(source('resources/js/layouts/admin/AdminLayout.tsx'),/canSeeRequestAllowances\(can\) && <Link/);
});
