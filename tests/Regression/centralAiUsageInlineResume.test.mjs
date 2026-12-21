import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
test('normal feature forms never submit central credit and budget settings', () => {
    const workspace = read('resources/js/pages/admin/AiWorkspace.tsx');
    const route = workspace.slice(workspace.indexOf("if (modal.kind === 'route') void mutate"), workspace.indexOf("if (modal.kind === 'budget') void mutate"));
    assert.doesNotMatch(route, /request_daily_limit:|credit_tariff:|daily_usd:/);
    const course = read('resources/js/pages/admin/CourseAssistantSettings.tsx');
    assert.doesNotMatch(course, /form\.setData\('(credit_tariff|request_daily_limit)'/);
    assert.match(course, /\/admin\/ai\/usage-management/);
});
test('central usage edits only policy fields, authorize quota permission, and preserve the ledger', () => {
    const controller = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
    const service = read('app/Domain/AI/Services/AiFeatureRouting.php');
    const method = service.slice(service.indexOf('public function saveUsageLimits'), service.indexOf('private function catalogSettings'));
    assert.match(controller, /function saveFeatureLimits[\s\S]*?authorize\(\$request->user\(\), 'ai.manage_quotas'\)/);
    assert.match(method, /DB::transaction/); assert.match(method, /lockForUpdate/); assert.match(method, /feature\.usage\.update/);
    assert.doesNotMatch(method, /ai_credit_wallets|ai_credit_grants|ai_plan_allowances|primary_credential_id|backup_credential_id/);
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    assert.match(page, /<AiFeatureLimitEditor/);
    assert.match(page, /usage-management\/feature-limits/);
});
test('field suggestions are inline, use the existing gateway, and apply only to unchanged source fields', () => {
    const page = read('resources/js/pages/account/ResumeAssistant.tsx');
    const fields = read('resources/js/components/profile/ResumeDocumentFields.tsx');
    const review = read('resources/js/components/profile/ResumeAiReview.tsx');
    assert.match(page, /aiSection==='analysis' && !sample \? <section className="career-panel career-review-panel/);
    assert.match(page, /inlineSuggestion\(aiSection\)/); assert.match(fields, /renderSuggestion\?\.\(index, key as ResumeLongField\)/);
    assert.match(page, /data\.summary!==target\.text/); assert.match(page, /cv\[target\.section\]\[target\.index\]\?\.\[target\.field\]!==target\.text/);
    assert.match(review, /if \(draftOnly\)/); assert.match(review, /Review suggested wording/); assert.match(review, /Apply suggestion/); assert.match(review, /Keep original/); assert.match(review, /Regenerate/);
    assert.match(review, /accepted_max_credits:acceptedMax/); assert.match(review, /accepted_credit_rate:selected\.credit_rate/); assert.match(review, /!approved\|\|pending\|\|inputTooLong/);
    assert.match(review, /requestKey\.current = newRequestKey\(\)/);
    assert.doesNotMatch(review, /Demo AI/);
});
