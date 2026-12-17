import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL(`../../${f}`,import.meta.url),'utf8');
const workspace=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
const settings=read('resources/js/pages/admin/CareerTrendSettings.tsx');
const configuration=read('resources/js/pages/admin/InsightsConfiguration.tsx');
const backend=read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php');
const reports=read('app/Http/Controllers/Admin/TrendReportController.php');
test('review is a report tab and a deep-linkable page, not a dialog',()=>{
  assert.match(read('resources/js/components/admin/career-trends/TrendReportTabs.tsx'),/Review & publishing/);
  assert.match(workspace,/const reviewPath.*draft=/);
  assert.match(workspace,/if\(!reviewId\)return/);
  assert.doesNotMatch(workspace,/<dialog|showModal\(/);
  assert.match(read('app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php'),/'reviewId' =>/);
  assert.doesNotMatch(settings,/\['schedule','Review & publishing'\]/);
});
test('prototype order and full sanitized article preview',()=>{
  const page=workspace.slice(workspace.indexOf('return <section className="pm-insight-review-page'));
  for(const [a,b] of [['pm-insight-review-heading','<ReviewChecklist'],['<ReviewChecklist','Content Preview'],['Content Preview','Article body'],['Article body','Publishing & Scheduling'],['Publishing & Scheduling','pm-insight-sticky-actions']]) assert.ok(page.indexOf(a)>=0&&page.indexOf(a)<page.indexOf(b),`${a} before ${b}`);
  assert.match(read('app/Http/Controllers/Admin/AI/AiEditorialController.php'),/'html_input' => 'strip', 'allow_unsafe_links' => false/);
  assert.match(workspace,/__html:draft\.body_html/);
});
test('report deletion is explicit, authenticated, preserves audit data and protects active drafts',()=>{
  assert.match(backend,/function destroy\(/);
  assert.match(backend,/lockForUpdate\(\)/);
  assert.match(backend,/abort_if\(\$active, 409/);
  assert.match(backend,/\['status' => 'deleted', 'updated_at'/);
  assert.match(backend,/'failed', 'cancelled', 'published', 'deleted'/);
  assert.match(reports,/where\('status', '!=', 'deleted'\)/);
  assert.match(reports,/'status' => 'deleted', 'listed' => false/);
  assert.match(read('app/Domain/Trends/TrendReports.php'),/where\('status', 'published'\)/);
  assert.match(read('routes/application.php'),/Route::delete\('\/insights\/drafts\/\{draft\}'/);
  assert.match(read('routes/application.php'),/Route::delete\('\/insight-reports\/\{report\}'/);
});
test('optional feed controls retain the existing content settings contract and review actions',()=>{
  assert.match(read('resources/js/components/admin/insights/configMeta.ts'),/source\.rssUrls.*Optional RSS feed URLs/);
  assert.match(configuration,/settings_section: 'configuration'/);
  assert.match(read('app/Domain/Careers/Services/InsightsConfiguration.php'),/\$settings\['rss_enabled'\] = \$settings\['rss_urls'\] !== ''/);
  assert.match(settings,/Optional RSS feed URLs/);
  assert.match(workspace,/pm-insight-sticky-actions pm-dc-actions pm-dc-actions-end/);
  assert.match(read('resources/css/pm-career-trend-settings.css'),/\.pm-insight-sticky-actions \{ position:sticky/);
});
