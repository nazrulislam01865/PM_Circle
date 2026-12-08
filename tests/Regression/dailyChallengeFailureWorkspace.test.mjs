import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
test('attempt history is collected for the paginated draft IDs and displayed independently of latest request',()=>{
 const c=read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
 const ui=read('resources/js/pages/admin/DailyChallenge.tsx');
 assert.match(c,/whereIn\('subject_id', \$props\['drafts'\]->getCollection\(\)->pluck\('id'\)\)/);
 assert.match(c,/\['attempt_history'\]/); assert.match(ui,/firstFailedAttempt/); assert.match(ui,/list=failed/);
});
test('terminal failure alerts are admin scoped and deduplicated',()=>{
 const n=read('app/Domain/DailyChallenge/Services/GenerationFailureNotifier.php');
 assert.match(n,/where\('is_admin', true\)/); assert.match(n,/insertOrIgnore/); assert.match(n,/generation_diagnostics/);
 assert.match(read('routes/web.php'),/prefix\('admin\/notifications'\)/);
 assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/GenerationFailureNotifier::send/);
});
test('central image model and key are tested before persistence and deletion protects assignments',()=>{
 const c=read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
 assert.ok(c.indexOf('$credentials->probe(EditorialImageConnection::SLOT')<c.indexOf("->update(['credential_id'=>$key->id,'model'=>$data['model'],'image_size'=>$data['size']])"));
 assert.match(c,/EditorialImageConnection::options\(\)/);
 const d=read('app/Domain/AI/Services/AiWorkspaceCredentials.php');
 assert.match(d,/Reassign this credential before deleting it/); assert.match(d,/unresolved AI requests/);
 assert.match(read('resources/js/pages/admin/AiWorkspace.tsx'),/mutate\(`\/credentials\/\$\{row.id\}`,'DELETE'/);
});
