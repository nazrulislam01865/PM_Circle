import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL('../../'+path, import.meta.url),'utf8');
const limits=read('app/Domain/AI/Services/AiMemberPeriodLimits.php');
const ordered=(text,fragments)=>{let anchor=0;for(const f of fragments){const i=text.indexOf(f,anchor);assert.notEqual(i,-1,'Expected ordered contract: '+f);anchor=i+f.length;}};

test('member and direct admissions retain their separate entitlement gates and request locks before allocation',()=>{
    ordered(read('app/Domain/AI/Services/AiGateway.php'),['MemberFeatureAccess::allowsAi','DB::transaction','lockForUpdate()', 'return $this->receipt($duplicate)', '$this->plans->fresh', 'AiMemberPeriodLimits::admit','AiMemberConcurrency::assertAvailable','insertGetId']);
    ordered(read('app/Domain/AI/Services/AiDirectUsage.php'),['DB::transaction','lockForUpdate()','MemberFeatureAccess::resumeAi','AiMemberPeriodLimits::admit','AiMemberConcurrency::assertAvailable','insertGetId','$this->budget->reserveAmount']);
});

test('catalog and windows separate member and staff work, reserve ongoing requests, and charge actual final usage',()=>{
    for(const term of ["['min_plan'] !== 'staff'","'resume_extract'",'Asia/Dhaka','startOfWeek(CarbonInterface::MONDAY)','startOfDay()', 'startOfMonth()', 'feature_connection_test',"where('user_id', $userId)", "firstWhere('audience', $audience)",'THEN 0 ELSE 1 END','THEN output_tokens ELSE COALESCE(member_period_output_hold, max_output_tokens) END',"'MEMBER_PERIOD_LIMIT_REACHED', 429"])assert.ok(limits.includes(term),term);
});

test('route and write boundaries retain scope validation, scope-specific permissions, transactional audit and minimized directory data',()=>{
    const c=read('app/Http/Controllers/Admin/AI/MemberPeriodLimitController.php');
    assert.match(c,/Rule::in\(AiMemberPeriodLimits::features\(\)\)/);
    for(const s of ["ai.manage_quotas","ai_usage.assign","ai_usage.manage","'ai.manage_credits'","'is_admin', false","'member.period_limits'","['id','name','email','status','created_at']","DB::transaction","'between:0,1000000'"])assert.ok(c.includes(s),s);
    const r=read('routes/application.php');
    assert.match(r,/Route::put\('\/usage-management\/request-allowances'/);
    assert.match(r,/Route::get\('\/usage-management\/member-directory'/);
});

test('dedicated AI request page separates Free policy, individual allowances and wallet writes',()=>{
    const page=read('resources/js/pages/admin/AiUsageManagement.tsx');
    for(const part of ["key:'requests'",'capabilities.plan_periods ? <AiPeriodAllowances', 'capabilities.member_periods && !selected.member.is_admin && <AiPeriodAllowances', 'capabilities.member_credits && <details', 'api(\'/admin/ai/credits/grants\'','external_reference: reference'])assert.ok(page.includes(part),part);
    const form=read('resources/js/components/admin/ai/AiPeriodAllowances.tsx');
    for(const part of [ "value: 'day'","value: 'week'","value: 'month'",'disabled={!validFeature || busy || !reason.trim()', 'New members','Name, email or member ID','user_id:memberId??null'])assert.ok(form.includes(part),part);
});
