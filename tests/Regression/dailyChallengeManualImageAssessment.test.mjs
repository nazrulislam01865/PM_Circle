import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
test('configured model has no application-selected image renderer and both calls honor size',()=>{
 const connection=read('app/Domain/AI/Services/EditorialImageConnection.php');
 assert.doesNotMatch(connection,/TOOL_MODEL|Renderer price required/);
 assert.match(connection,/'model'=>\$model, 'input'=>\$prompt/);
 assert.match(connection,/'tools'=>\[\['type'=>'image_generation', 'action'=>'generate', \.\.\.\$parameters/);
 for(const p of ['app/Domain/AI/Services/AiCredentialDiagnostic.php','app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php']) {const s=read(p);assert.match(s,/EditorialImageConnection::request\([^;]*\$size\)/);assert.match(s,/EditorialImageConnection::validImage\(\$bytes, \$size\)/);}
 assert.match(read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php'),/'image_size'=>\$data\['size'\]/);
});
test('manual creation opens a dialog then queues a seed-based generation',()=>{
 const page=read('resources/js/pages/admin/DailyChallenge.tsx');const controller=read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
 assert.match(page,/setManualOpen\(true\);setDialogOpen\(true\)/);
 assert.match(page,/Save & generate/);assert.match(controller,/forManual\(\$data\['content'\]\)/);assert.match(controller,/\$gateway->submitEditorial\('scenario_generate'/);
 assert.match(read('app/Domain/DailyChallenge/Services/GenerationTemplate.php'),/manual_seed as the authoritative case facts/);
});
test('answer review independent from publication switch and scores against pinned rubric',()=>{
 const controller=read('app/Http/Controllers/Scenario/ScenarioController.php');
 assert.match(controller,/\$reviewRequested = ! \$isReply && \(bool\) \$scenario->daily_slot\s*&& \$settings->auto_review/);
 assert.doesNotMatch(read('app/Domain/DailyChallenge/Jobs/QueueDailyChallengeReview.php'),/! \$settings->enabled/);
 assert.match(read('app/Domain/AI/Services/AiSubjectContext.php'),/assessment_instructions/);
 assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/Apply the saved assessment_instructions to the pinned scenario rubric/);
 assert.match(read('app/Console/Commands/RecoverDailyChallengeReview.php'),/\['failed', null\]/);
});
