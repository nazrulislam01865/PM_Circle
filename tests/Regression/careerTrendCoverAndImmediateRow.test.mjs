import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('test draft is visible before the admission request and reconciled by its slot', () => {
    const ui = read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
    assert.ok(ui.indexOf('setPending({key,createdAt:') < ui.indexOf('await api<{draft_id:number;status?:string}>'));
    assert.match(ui, /next\.data\.some\(row => row\.slot_key === previous\.key\)/);
    assert.match(ui, /pending&&!rows\?\.data\.some/);
    assert.match(ui, /setPending\(null\);reload\(\);throw failure/);
    assert.doesNotMatch(ui, /window\.confirm/);
});
test('image job is admitted only for a valid final article with cover enabled', () => {
    const workflow = read('app/Domain/Careers/Services/CareerTrendCoverWorkflow.php');
    assert.match(workflow, /whereNull\('cover_status'\)/);
    assert.match(workflow, /'cover_status' => 'queued'/);
    assert.match(workflow, /DB::afterCommit/);
    assert.match(read('app/Domain/AI/Services/AiExecutionService.php'), /\$trendDecision === null && ! \$trendCorrection && \(\$validated\['article_meta'\]\['coverEnabled'\] \?\? true\) && \$trendReviewCode !== 'TREND_QUALITY_BELOW_MINIMUM'/);
    assert.match(read('app/Domain/AI/Services/AiEditorialService.php'), /COVER_IMAGE_NOT_READY/);
});
test('generated covers use report-bound routes and not prototype photo fallback', () => {
    const service = read('app/Domain/Trends/TrendCover.php');
    const controller = read('app/Http/Controllers/PublicSite/ContentPagesController.php');
    assert.match(service, /\/pm-trends\/.*\/cover\//);
    assert.match(controller, /TrendReports::published\(\)->where\('slug', \$slug\)/);
    assert.match(controller, /basename\(\$path\) === \$filename/);
    assert.match(controller, /Storage::disk\('local'\)/);
    const ui = read('resources/js/components/trends/TrendShared.tsx');
    assert.match(ui, /Cover image unavailable/);
    assert.match(ui, /article\.classification==='AI Analysis'&&!article\.sample\?<TrendCoverImage/);
});
