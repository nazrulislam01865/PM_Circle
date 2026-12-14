import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resizePublicationTimes, scheduleValidation, publicationTimestamp} from '../../resources/js/components/admin/career-trends/schedule.ts';
const read=f=>readFileSync(new URL(`../../${f}`,import.meta.url),'utf8');
const page=read('resources/js/pages/admin/CareerTrendSettings.tsx');
const workspace=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
test('multiple mode suggests distinct editable times, preserving existing values',()=>{
    assert.deepEqual(resizePublicationTimes(['09:00'],2),['09:00','17:00']);
    assert.deepEqual(resizePublicationTimes(['09:00','18:15'],3),['09:00','18:15','01:00']);
    assert.deepEqual(resizePublicationTimes(['22:30'],3),['22:30','06:30','14:30']);
    assert.deepEqual(resizePublicationTimes(['09:00','17:00'],1),['09:00']);
    assert.equal(new Set(resizePublicationTimes(['09:00','09:00'],3)).size,3);
});
test('validate single, multiple, daily and weekly configurations precisely',()=>{
    const settings={generation_mode:'multiple',frequency:'daily',publish_days:[],publish_times:['09:00','18:00']};
    assert.equal(scheduleValidation(settings),'');
    assert.match(scheduleValidation({...settings,publish_times:['09:00','']}),/valid time/);
    assert.match(scheduleValidation({...settings,publish_times:['09:00','09:00']}),/different/);
    assert.match(scheduleValidation({...settings,frequency:'weekly'}),/weekday/);
    assert.equal(scheduleValidation({...settings,frequency:'weekly',publish_days:['1','3']}),'');
    assert.match(scheduleValidation({...settings,generation_mode:'single'}),/number/);
    assert.equal(scheduleValidation({...settings,generation_mode:'single',publish_times:['09:00']}),'');
});
test('editor scheduling respects configured time zone, not browser zone',()=>{
    assert.equal(publicationTimestamp('2026-12-20T09:00','Asia/Dhaka'),Date.parse('2026-12-20T03:00:00Z'));
    assert.equal(publicationTimestamp('2026-12-20T09:00','UTC'),Date.parse('2026-12-20T09:00:00Z'));
    assert.ok(Number.isNaN(publicationTimestamp('','Asia/Dhaka')));
});
test('AI tab owns scheduling, review has no duplicate settings form',()=>{
    assert.ok(page.indexOf("{tab === 'ai' &&")<page.indexOf('title="Publishing & Scheduling"'));
    assert.doesNotMatch(page,/embeddedReview/);
    assert.match(read('resources/js/components/admin/career-trends/TrendReportTabs.tsx'),/Review & publishing/);
    assert.match(page,/tab==='ai'&&!legacyBatch/);
    assert.match(page,/only=\{\['tab'\]\}/);
    assert.match(read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php'),/required_with:publish_days,publish_times/);
    assert.match(read('app/Domain/Careers/Services/CareerTrendSettings.php'),/'ai' => \[[^\n]*'generation_mode'[^\n]*'publish_times'/);
});
test('source settings retain RSS only when enabled and group explicit test and save',()=>{
    assert.match(page,/automaticSources\|\|errorFor\('rss_urls'\)/);
    assert.match(page,/<AdminToggleSwitch checked=\{automaticSources\}/);
    assert.match(page,/actions=\{<>\{cancelButton\}\{saveButton\}<\/>\}/);
    assert.match(read('resources/js/components/admin/career-trends/SourceReadiness.tsx'),/savedFeedUrls\.includes\(url\)/);
    assert.match(read('resources/js/components/admin/career-trends/SourceDomainChecklist.tsx'),/Add New Source/);
});
test('review publication cannot be accidentally released early and uses actual cover policy',()=>{
    assert.match(workspace,/publicationTimestamp\(publicationAt,timezone\)>Date\.now\(\)/);
    assert.match(workspace,/canRelease\(row,coverEnabled\)&&publicationDue\(row\.publication_at\)/);
    assert.match(workspace,/pm-insight-sticky-actions/);
    assert.doesNotMatch(workspace,/<dialog|showModal\(/);
    assert.match(workspace,/Approve & Schedule/);
    assert.match(workspace,/row\.cover_required===false/);
    assert.match(read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php'),/\$row->cover_required = \(bool\) \(\$content\['article_meta'\]\['coverEnabled'\] \?\? true\)/);
});
