import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
const ui=read('resources/js/pages/admin/DailyChallenge.tsx');
const controller=read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const routes=read('routes/application.php');
const css=read('resources/css/pm-daily-challenge-admin.css');
test('draft review is an addressable page and list polling is paused',()=>{
 assert.match(ui,/router.get\(applicationUrl\(`\$\{reviewListPath\(\)\}&draft=\$\{row.id\}`\)/);
 assert.match(ui,/reviewRow&&<DailyDraftReview/);
 assert.match(ui,/section!=='challenges'\|\|reviewId\|\|dialogOpen\|\|busy/);
 assert.match(controller,/\$drafts->where\('ai_editorial_drafts.id', \$reviewId\)/);
 assert.match(controller,/\$reviewId !== null \? \['review_content' => \$content\] : \[\]/);
 assert.match(controller,/abort_unless\(\$props\['drafts'\]->getCollection\(\)->isNotEmpty\(\), 404\)/);
});
test('cover is streamed from private storage with feature and authorization checks',()=>{
 const preview=controller.slice(controller.indexOf('public function coverPreview'),controller.indexOf('public function edit('));
 assert.match(preview,/authorize\(\$request->user\(\), 'ai.manage_editorial'\)/);
 assert.match(preview,/\$this->drafts\(\)->where\('id', \$draft\)->where\('status', '!=', 'deleted'\)->where\('cover_status', 'ready'\)/);
 assert.match(controller,/where\('feature', 'scenario_generate'\)/);
 assert.match(preview,/Storage::disk\('local'\)/);
 assert.match(preview,/private, no-store/);
 assert.match(preview,/image\/webp/);
 assert.match(routes,/workspace\/drafts\/\{draft\}\/cover-preview', \[\$workspaceDaily, 'coverPreview'\]/);
 assert.match(ui,/row.cover_ready&&!coverUnavailable/);
 assert.match(ui,/onError=\{\(\)=>setCoverUnavailable\(true\)\}/);
});
test('shared review layout includes full content, rubric and sticky actions',()=>{
 for(const text of ['Content Preview','Challenge body','Assessment criteria','Publishing & Scheduling','Generation activity','Save & approve']) assert.ok(ui.includes(text));
 assert.match(ui,/pm-insight-review-page pm-dc-stack pm-dc-draft-review/);
 assert.match(ui,/pm-insight-sticky-actions/);
 assert.match(ui,/rubricTotal===10/);
 assert.match(css,/\.pm-dc-draft-review .pm-insight-preview-content > .pm-insight-draft-cover/);
 assert.match(ui,/setManualOpen\(true\);setDialogOpen\(true\)/);
 assert.match(ui,/\{approve:true,content:/);
});
