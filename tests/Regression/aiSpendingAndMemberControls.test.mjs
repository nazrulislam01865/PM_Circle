import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('spending limits separate provider budget from membership credit allocation', () => {
    const workspace = read('resources/js/pages/admin/AiWorkspace.tsx');
    const budget = read('resources/js/components/admin/ai/AiSpendingLimits.tsx');
    assert.match(workspace, /<AiSpendingLimits budgets=\{budgets\}/);
    assert.doesNotMatch(workspace, /Subscription token allocation/);
    assert.match(budget, /global_daily_budget_usd/);
    assert.match(budget, /global_monthly_budget_usd/);
    assert.match(budget, /row\.limit - \(row\.spent \?\? 0\) - \(row\.reserved \?\? 0\)/);
    assert.match(budget, /<summary>Advanced spending safeguards<\/summary>/);
    assert.match(budget, /!feature\.shared_credit_wallet \|\| feature\.code === 'resume_extract'/);
});

test('member lookup keeps bounded parameterized search and clearly handles empty and invalid responses', () => {
    const controller = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    const lookup = controller.slice(controller.indexOf('public function members('), controller.indexOf('public function syncAllowance('));
    assert.match(lookup, /authorizeMemberLookup/);
    assert.match(lookup, /LIKE \? ESCAPE '!'/);
    assert.match(lookup, /limit\(12\)/);
    assert.doesNotMatch(lookup, /where\('is_admin', false\)/);
    assert.match(page, /No matching accounts/);
    assert.match(page, /response\.redirected/);
    assert.match(page, /result\.members\.length === 1/);
    assert.match(page, /selected\.can_sync_allowance/);
});

test('new member restriction is authorized, user locked, audited and constrained to the current plan', () => {
    const controller = read('app/Http/Controllers/Admin/AI/AiQuotaAdminController.php');
    const route = read('routes/application.php');
    const method = controller.slice(controller.indexOf('public function saveMemberConcurrency'), controller.indexOf('public function saveConcurrency'));
    assert.match(route, /usage-management\/members\/\{user\}\/concurrency/);
    assert.match(method, /'ai.manage_quotas'/);
    assert.match(method, /lockForUpdate\(\)/);
    assert.match(method, /AiMemberConcurrency::SCOPE/);
    assert.match(method, /AiMemberConcurrency::planLimit/);
    assert.match(method, /'chat_override.concurrency'/);
    assert.doesNotMatch(method, /max_daily|max_cycle|max_per_conversation/);
    assert.match(read('app/Domain/AI/Services/AiGateway.php'), /AiMemberConcurrency::assertAvailable/);
});
