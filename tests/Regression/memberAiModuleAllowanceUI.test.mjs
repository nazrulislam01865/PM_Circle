import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allowanceScopeChoices } from '../../resources/js/components/admin/ai/ai-allowance-scopes.ts';
const read = path => readFileSync(new URL('../../'+path, import.meta.url), 'utf8');
const apiFeatures = ['all','group:pmp','group:course','group:resume','group:scenario','pmp_explain','pmp_followup','scenario_review','daily_challenge_review','scenario_comment_review','course_starting_point','ask_ai','lesson_ai_assistant','interview_answer_review','resume_analyze','resume_rewrite','resume_extract'];

test('normal module dropdown is ordered by member-facing areas and advanced retains every exact key', () => {
    const result = allowanceScopeChoices(apiFeatures);
    assert.deepEqual(result.modules.map(m=>m.label), ['All AI features combined','Daily Challenge Answer Review','Course','Exam Simulator','Resume Builder','Interview Preparation','Ask AI']);
    const advanced = result.operations;
    assert.deepEqual(advanced,['group:scenario','pmp_explain','pmp_followup','scenario_review','scenario_comment_review','course_starting_point','lesson_ai_assistant','resume_analyze','resume_rewrite','resume_extract']);
    assert.deepEqual([...result.modules.map(m=>m.code),...advanced].sort(),apiFeatures.toSorted());
});
test('only server-advertised module choices are shown and an unfamiliar key remains editable under advanced', () => {
    assert.deepEqual(allowanceScopeChoices([]),{modules:[],operations:[]});
    const result = allowanceScopeChoices(['all','group:course','future_regulated_member_operation']);
    assert.deepEqual(result.modules.map(m=>m.code),['all','group:course']);
    assert.deepEqual(result.operations,['future_regulated_member_operation']);
});
test('both modes use the shared admin dropdown, preserve keys and list saved rules with direct edit actions', () => {
    const form=read('resources/js/components/admin/ai/AiPeriodAllowances.tsx');
    assert.match(form,/mode==='module' \? <AdminChoice[^\n]*label="Module"/);
    assert.match(form,/<AdminChoice[^\n]*label="AI operation"/);
    assert.match(form,/<AdminChoice[^\n]*label="Reset period"/);
    assert.doesNotMatch(form,/<select\b/);
    assert.match(form,/aria-label="Saved allowances"/);
    assert.match(form,/data\.policies\.map\(rule=>/);
    assert.match(form,/editRule\(rule\.feature\)/);
    assert.match(form,/user_id:memberId\?\?null,feature,enabled,period,responses:Number\(responses\)/);
    assert.match(form,/disabled=\{busy\|\|!data\.features\.includes\(rule\.feature\)\}/);
    assert.match(form,/Saving a module limit never removes an existing operation limit/);
});
test('editorial routing and module authorization remain separate and permission guarded', () => {
    const page=read('resources/js/pages/admin/AiUsageManagement.tsx');
    assert.match(page,/Reading published articles does not consume a member AI allowance/);
    assert.match(page,/can\('newsletter\.view'\) && <Link[^\n]*\/admin\/newsletter\/ai-setup/);
    assert.match(page,/can\('member_access\.view'\) && <Link[^\n]*\/admin\/module-access/);
});
