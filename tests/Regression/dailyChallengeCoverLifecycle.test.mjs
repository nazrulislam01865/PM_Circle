import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const editorial=read('app/Domain/AI/Services/AiEditorialService.php');
const workflow=read('app/Domain/DailyChallenge/Services/DailyChallengeCoverWorkflow.php');
const job=read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
const controller=read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const page=read('resources/js/pages/admin/DailyChallenge.tsx');
const scheduler=read('routes/console.php');
test('manual and scheduled persistence have the same required cover guard',()=>{
  const persist=editorial.split('private function persistScenario')[1];
  assert.match(persist,/if \(\$slot && .*\['cover_enabled'\] && \(\$draft->cover_status !== 'ready' \|\| ! \$cover\)\) throw new AiFailure\('COVER_IMAGE_NOT_READY'/);
  assert.doesNotMatch(persist,/\$slot && \$manualReleaseDate === null && .*cover_enabled/);
  assert.match(page,/rules.cover_enabled&&!row.cover_ready/);
});
test('approval queues cover after commit and scheduler recovers approved private drafts only',()=>{
  assert.match(editorial,/DB::afterCommit\(function \(\) use \(\$id\)/);
  assert.match(editorial,/DailyChallengeCoverWorkflow::class\)->queue\(\$id\)/);
  assert.match(scheduler,/where\('status', 'approved'\)->whereNotNull\('reviewed_by'\)/);
  assert.match(scheduler,/where\('slot_key', 'like', 'daily-test:%'\)->orWhere\('slot_key', 'like', 'daily-backup:%'\)/);
  assert.match(job,/where\('status', 'approved'\)->whereNotNull\('reviewed_by'\)/);
});
test('explicit queue is locked, refuses unknown outcomes and never implicitly retries failures',()=>{
  assert.match(workflow,/lockForUpdate\(\)/);
  assert.match(workflow,/\['queued', 'running', 'ready'\]/);
  assert.match(workflow,/cover_status === 'unknown'\) throw new AiFailure/);
  assert.match(workflow,/cover_status === 'failed' && ! \$retry/);
  assert.match(workflow,/'cover_status' => 'queued'/);
  assert.match(job,/whereNull\('cover_status'\)->orWhere\('cover_status', 'queued'\)/);
  assert.match(job,/ShouldQueue, ShouldBeUnique/);
  assert.match(job,/\$tries = 1/);
});
test('published recovery verifies exact source slug and only attaches a missing image',()=>{
  assert.match(workflow,/self::publishedSlug\(\$draft\) === \$scenario->slug/);
  assert.match(workflow,/\$scenario->cover_image_path\) return false/);
  assert.match(job,/DailyChallengeCoverWorkflow::targetMatches\(\$current, \$target\)/);
  assert.match(job,/Storage::disk\('public'\)->put\(\$path, \$bytes\)/);
  assert.match(job,/where\('id', \$recoveryId\)->whereNull\('cover_image_path'\)->update\(\['cover_image_path' => \$path, 'updated_at' => now\(\)\]\)/);
  assert.doesNotMatch(workflow,/insertGetId\(|delete\(/);
});
test('authorized recovery uses batched source mapping and the existing polling mechanism',()=>{
  assert.match(controller,/whereIn\('id', \$ids\)->get/);
  const endpoint=controller.split('public function cover(')[1].split('public function release(')[0];
  assert.match(endpoint,/authorize\(\$request->user\(\), 'ai.manage_editorial'\)/);
  assert.match(page,/scenario_id:row.id,retry:row.cover_status==='failed'/);
  assert.match(page,/challengeList==='published'\?!!props.published\?\.data.some/);
  assert.match(page,/Retry image/);
});
