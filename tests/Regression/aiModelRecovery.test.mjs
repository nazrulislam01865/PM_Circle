import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {connectionPresentation} from '../../resources/js/components/admin/ai/connection-presentation.ts';
const root=new URL('../../',import.meta.url);
const read=f=>readFileSync(new URL(f,root),'utf8');
test('course safety supports the replacement without broadening to unrelated models',()=>{
 const script=`require 'app/Domain/AI/Providers/NanoCourseSafety.php'; use App\\Domain\\AI\\Providers\\NanoCourseSafety as S; echo json_encode(array_map(fn($m)=>S::supportsModel($m), ['gpt-5-nano','gpt-6-luna','gpt-6-luna-2026-12-01','gpt-image-1','gpt-6-luna-invalid']));`;
 assert.deepEqual(JSON.parse(execFileSync('php',['-r',script],{cwd:root,encoding:'utf8'})),[true,true,true,false,false]);
 const source=read('app/Domain/AI/Providers/OpenAiResponsesProvider.php');
 assert.match(source, /'course input', \$model\)/);
 assert.match(source, /'course output', \$model\)/);
});
test('404 classification and rate limiting remain distinct',()=>{
 const script=`require 'app/Domain/AI/Support/ProviderHttpFailure.php'; use App\\Domain\\AI\\Support\\ProviderHttpFailure as F; echo json_encode([F::code(404,'model_not_found'),F::code(404),F::code(429,'rate_limit_exceeded')]);`;
 assert.deepEqual(JSON.parse(execFileSync('php',['-r',script],{cwd:root,encoding:'utf8'})),['PROVIDER_MODEL_NOT_FOUND','PROVIDER_RESOURCE_NOT_FOUND','PROVIDER_RATE_LIMITED']);
 for(const [code,label] of [['PROVIDER_MODEL_NOT_FOUND','Model unavailable'],['PROVIDER_RESOURCE_NOT_FOUND','API resource not found'],['PROVIDER_RATE_LIMITED','Rate limited']]) assert.equal(connectionPresentation({connected:false,code,message:''}).label,label);
});
test('provider action rail uses admin design tokens and explicit model verification',()=>{
 const css=read('resources/css/pm-ai-connection-status.css');
 assert.match(css,/pm-ai-connection-actions/);assert.match(css,/--pm-admin-settings-action-height/);
 assert.match(read('resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx'), /pm-ai-connection-error/);
 assert.match(read('resources/js/pages/admin/AiWorkspace.tsx'), /feature:routeModal.code,model:routeFields.primary_model/);
});
