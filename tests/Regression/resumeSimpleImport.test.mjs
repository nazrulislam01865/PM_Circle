import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL(`../../${name}`,import.meta.url),'utf8');
test('saved extraction diagnostic uses dedicated route and synthetic structured response, no member reservation',()=>{
 const routes=read('routes/web.php'), controller=read('app/Http/Controllers/Admin/AI/FeatureSettingsController.php'), diagnostic=read('app/Domain/AI/Services/AiCredentialDiagnostic.php');
 assert.match(routes,/whereIn\('feature', \[[^\n]+?'resume_extract'/);
 assert.match(controller,/\$routing->primaryAccounting\(\$feature, \$slot\)/);
 assert.match(controller,/\$credentials->test\(\(int\) \$match\[1\], \$request->user\(\)->id, \$access, \[\$feature, \$model, null, true\]\)/);
 assert.match(diagnostic,/CvExtractionService::templateRequestBody\(/);
 assert.match(diagnostic,/CvExtractionService::validateTemplateResponse\(/);
 assert.match(read('app/Domain/AI/Services/CvExtractionService.php'), /'max_output_tokens' => \$settings->outputLimit\(\)/);
 assert.match(diagnostic,/subjectType: 'workspace_credential_test'/);
 assert.doesNotMatch(diagnostic,/memberId:/);
});
test('resume settings expose direct test and key replacement without advanced panel',()=>{
 const settings=read('resources/js/components/admin/ai/AssistantSettingsForm.tsx');
 const resume=settings.slice(settings.indexOf('if (extraction) return'),settings.indexOf('    return <>\n        {gatewayEnabled',settings.indexOf('if (extraction) return')));
 assert.match(resume,/label="Test saved connection"/);
 assert.match(resume,/extractionKeyAction/);
 assert.match(resume,/Maximum output tokens/);
 assert.doesNotMatch(resume,/Advanced settings/);
 assert.match(read('resources/js/pages/admin/AiWorkspace.tsx'),/Replace API key/);
});
test('member import offers explicit local fallback without AI consent or charges',()=>{
 const ui=read('resources/js/pages/account/ResumeAssistant.tsx'), controller=read('app/Http/Controllers/Account/ResumeAssistantController.php');
 assert.match(ui,/if\(withAi\)\{payload.append\('use_ai','1'\);payload.append\('ai_consent','1'\);\}/);
 assert.match(ui,/void upload\(uploadFile,false\)/);
 assert.match(ui,/Import without AI/);
 assert.match(ui,/Support reference: #/);
 assert.match(controller,/AI import is temporarily unavailable\. You can still import your résumé without AI\./);
 assert.match(controller,/\$parser->parse\(\$text\)/);
});
