import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL(`../../${f}`,import.meta.url),'utf8');
const reports=read('resources/js/pages/admin/TrendReports.tsx');
const workspace=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
const actions=read('resources/js/components/admin/career-trends/ReportRowActions.tsx');
test('reports toolbar has a single idempotent test-generation action',()=>{
    const toolbar=reports.slice(reports.indexOf('className="pm-insight-queue-toolbar"'),reports.indexOf('className="pm-course-admin-table-scroll"'));
    assert.equal((toolbar.match(/<button/g)||[]).length,1);
    assert.match(toolbar,/Generate test report/);
    assert.match(reports,/queueInsightDraft\(slot\)/);
    assert.match(reports,/generationLock\.current/);
    assert.match(reports,/router\.visit\(applicationUrl\(insightReviewListPath\)/);
    assert.match(workspace,/slot_key:key/);
    assert.doesNotMatch(workspace,/Create report/);
});
test('report, review and failed tables share accessible compact icon actions',()=>{
    assert.match(reports,/<ReportRowAction icon=\{Pencil\}/);
    assert.match(reports,/<ReportRowAction icon=\{Eye\}/);
    assert.match(reports,/<ReportRowAction icon=\{Trash2\}/);
    assert.match(workspace,/<ReportRowActions>/);
    assert.match(actions,/aria-label=\{label\} title=\{label\}/);
    assert.match(actions,/disabled=\{action.disabled\}/);
    assert.match(read('resources/css/pm-career-trend-settings.css'),/\.pm-insight-report-list \.pm-insight-row-actions \{ display:flex; flex-wrap:nowrap/);
    assert.match(reports,/window.confirm/);
    assert.match(workspace,/window.confirm\('Delete this draft/);
});
test('removed toolbar destinations remain reachable from administration',()=>{
    const layout=read('resources/js/layouts/admin/AdminLayout.tsx');
    for(const path of ['/admin/public-pages/insights','/admin/insight-reports/subscribers','/admin/insight-reports/comment-reports']) assert.ok(layout.includes(path),path);
});
test('prototype instructions supersede legacy prompts and manual retries use current template',()=>{
    assert.match(read('app/Domain/AI/Services/AiGateway.php'),/if \(! empty\(\$context\['report_settings'\]\['prototype_template'\]\)\)/);
    assert.match(read('app/Domain/Careers/Services/CareerTrendArticleTemplate.php'),/\$length = ! empty\(\$settings\['prototype_template'\]\) \? 'editorial'/);
    assert.match(read('app/Domain/Careers/Services/CareerTrendResearchQueue.php'),/manualTemplateSettings\(\$settings, \$current\)/);
    assert.match(read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php'),/CareerTrendSettings::manualTemplateSettings/);
});
