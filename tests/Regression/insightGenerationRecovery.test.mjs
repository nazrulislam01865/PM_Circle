import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const queue = read('app/Domain/Careers/Services/CareerTrendResearchQueue.php');
const research = read('app/Domain/Careers/Services/CareerTrendResearch.php');
const provider = read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php');
const workspace = read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
const controller = read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php');
test('research requests rich evidence and avoids the same story', () => {
    assert.match(provider, /80–150 words/);
    assert.match(provider, /recent_report_angles/);
    assert.match(provider, /previously_unsuitable_evidence_urls/);
    assert.match(research, /mb_substr\(\$title.*2200\)/);
    assert.match(research, /isset\(\$excludedEvidence\[\$url\]\)/);
    assert.match(research, /isset\(\$excludedEvidence\[\$item\['url'\]\]\)/);
    assert.match(research, /search\(\$settings, \$brief, \$draft, array_keys\(\$known\), array_keys\(\$excludedEvidence\)\)/);
});
test('editorial decisions trigger bounded new research rather than repeating writing', () => {
    assert.match(queue, /CareerTrendGeneration::canResearchDecision/);
    assert.match(queue, /\$context\['decision_refreshed'\] = true/);
    assert.match(queue, /\$context\['excluded_evidence_urls'\]/);
    assert.match(queue, /'status'=>'research_queued','request_id'=>null,'source_refs_json'=>null/);
    assert.match(queue, /'provider_status_unknown'\]\)->exists\(\)/);
    assert.match(read('app/Domain/AI/Services/AiExecutionService.php'), /\$trendDecision === 'needs_review' \? 'failed'/);
    assert.match(read('app/Domain/Careers/Jobs/ResearchCareerTrend.php'), /\$input\['excluded_evidence_urls'\] \?\? \[\]/);
});
test('delete archives only inactive or unknown reports with explicit confirmation', () => {
    assert.match(controller, /CareerTrendGeneration::canDeleteDraft/);
    assert.match(controller, /abort_if\(\$active, 409/);
    assert.match(controller, /'status' => 'deleted'/);
    assert.match(controller, /provider usage and unresolved reservations retained/);
    assert.match(workspace, /row\.can_delete&&<ReportRowAction/);
    assert.match(workspace, /draft\?\.can_delete&&<button/);
    assert.match(workspace, /No publishable story/);
});
test('manual confirmed retry does not require an unconfigured fallback', () => {
    const route = read('app/Domain/AI/Services/AiFeatureRouting.php');
    assert.match(route, /\$trendAttempt === 4 && ! \$hasBackup && ! \$manualTrendRetry/);
    assert.match(queue, /manualRetry: \$manual/);
    assert.match(read('app/Domain/AI/Services/AiBudgetService.php'), /! empty\(\$context\['trend_manual_retry'\]\)/);
});
test('first admission and retry use the same trend-specific worker timeout', () => {
    assert.match(read('app/Domain/AI/Jobs/ExecuteAiRequest.php'), /'trend_draft' => 110/);
    assert.match(read('app/Domain/AI/Services/AiGateway.php'), /dispatch\(\$requestId, ExecuteAiRequest::timeoutFor\(\$feature\)\)/);
    assert.match(read('app/Domain/Careers/Jobs/ResearchCareerTrend.php'), /\$timeout = 110/);
    assert.match(read('config/pm-ai.php'), /TREND_GENERATION_TIMEOUT_SECONDS', 65/);
    assert.match(workspace, /Provider outcome:/);
});
