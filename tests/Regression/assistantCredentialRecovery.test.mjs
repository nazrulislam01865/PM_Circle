import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assistantCredentialOptions } from '../../resources/js/components/admin/ai/assistant-credential-options.ts';

const model = 'test-model';
const features = ['lesson_ai_assistant','course_starting_point','resume_analyze','resume_rewrite','interview_answer_review'];
const models = [{code:model,provider:'openai',compatible_features:features}, {code:'other-model',provider:'other',compatible_features:features}];
const key = (id, extra = {}) => ({id,name:id,provider:'openai',provider_name:'OpenAI',provider_status:'Active',source:'registry',slot:'api_key',enabled:true,health_code:'OPERATION_VERIFIED',...extra});
const rows = [key('Course AI',{health_code:'PROVIDER_MODEL_NOT_FOUND'}),key('Resume',{health_code:null}),key('Interview',{health_code:'PROVIDER_RATE_LIMITED'}),key('Trend'),key('disabled',{enabled:false}),key('disabled-provider',{provider_status:'Disabled'}),key('private',{slot:'resume_extract_api_key'}),key('image',{legacy_image_only:true}),key('other',{provider:'other',slot:'other_api_key'}),key('environment',{source:'environment'})];
test('all five shared text operations list repairable compatible credentials regardless of last health result',()=>{
    for(const code of features) {
        const options=assistantCredentialOptions({code,compatible_slots:['api_key','other_api_key']},model,rows,models);
        assert.deepEqual(options.map(x=>x.value),['Course AI','Resume','Interview','Trend']);
        assert.deepEqual(options.map(x=>x.verified),[false,false,false,true]);
        assert.ok(options.slice(0,3).every(x=>x.label.endsWith('Test required')));
    }
});
test('provider switching and private extraction retain slot isolation',()=>{
    const op={code:'resume_analyze',compatible_slots:['api_key','other_api_key']};
    assert.deepEqual(assistantCredentialOptions(op,'other-model',rows,models).map(x=>x.value),['other']);
    assert.deepEqual(assistantCredentialOptions({code:'resume_extract',compatible_slots:['resume_extract_api_key']},model,rows,[{code:model,provider:'openai',compatible_features:['resume_extract']}]).map(x=>x.value),['private']);
});
test('basic UI uses targeted verification, preserves explicit key on model change and retains save guard',()=>{
    const form=readFileSync(new URL('../../resources/js/components/admin/ai/AssistantSettingsForm.tsx',import.meta.url),'utf8');
    const page=readFileSync(new URL('../../resources/js/pages/admin/AiWorkspace.tsx',import.meta.url),'utf8');
    assert.match(form,/setGroup\(group,\{model:value\}\)/);
    assert.match(form,/option\.verified/);
    assert.match(form,/onVerifyKey\(target\.code,first\.credential,first\.model\)/);
    assert.match(page,/keyChoices=\{\(op, model\) => assistantCredentialOptions/);
    assert.match(page,/`\/credentials\/\$\{id\}\/test`,'POST',\{feature:code,model\}/);
    assert.match(page,/only:\['credentials'\],onFinish/);
});
test('course picker exposes compatible profiles and allows exact candidate test on model change',()=>{
    const picker=readFileSync(new URL('../../resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx',import.meta.url),'utf8');
    assert.match(picker,/p\.adapter === providerOption\.adapter/);
    assert.match(picker,/setProvider\(key\.provider_id\)/);
    assert.match(picker,/selected && \(!selected\.eligible \|\| \(isCourseInline && changed\)\)/);
    assert.match(picker,/credentials\/\$\{selected\.id\}\/test/);
});

test('full registry lists previous failures as selectable and explains every unavailable key',()=>{
    const op={code:'resume_analyze',compatible_slots:['api_key']};
    const candidates=[...rows, key('orphan',{selection_issues:{resume_analyze:'Provider profile missing'}}), key('mismatch',{selection_issues:{resume_analyze:'Provider and routing pool mismatch'}})];
    const choices=assistantCredentialOptions(op,model,candidates,models,true);
    assert.deepEqual(choices.filter(x=>!x.disabled).map(x=>x.value),['Course AI','Resume','Interview','Trend']);
    assert.equal(choices.length,candidates.filter(x=>x.source==='registry').length);
    assert.equal(choices.find(x=>x.value==='orphan').issue,'Provider profile missing');
    assert.equal(choices.find(x=>x.value==='mismatch').disabled,true);
    assert.equal(choices.find(x=>x.value==='private').disabled,true);
    assert.equal(choices.find(x=>x.value==='image').disabled,true);
    assert.equal(choices.find(x=>x.value==='other').disabled,true);
    assert.ok(choices.filter(x=>x.disabled).every(x=>!x.verified&&x.issue));
});
test('server sends full assistant registry and computes structural issues independently of health',()=>{
    const controller=readFileSync(new URL('../../app/Http/Controllers/Admin/AI/AiWorkspaceController.php',import.meta.url),'utf8');
    const service=readFileSync(new URL('../../app/Domain/AI/Services/AiWorkspaceCredentials.php',import.meta.url),'utf8');
    const method=service.slice(service.indexOf('public static function selectionIssue'),service.indexOf('public function healthFor'));
    assert.doesNotMatch(method,/health_code|OPERATION_VERIFIED/);
    assert.match(controller,/\$credentials->rows\(\$data\['providerProfiles'\] \?\? null\)/);
    assert.match(controller,/\$credential\['selection_issues'\]\[\$code\]/);
    assert.match(controller,/\$courseRecovery \? null : AiFeatureRouting::compatibleSlots/);
});
