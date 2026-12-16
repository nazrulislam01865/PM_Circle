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
    assert.match(research, /search\(\$settings, \$brief, \$draft, array_keys\(\$known\), array_keys\(\$excludedEvidence\), \$decision\)/);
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

test('incomplete evidence is corroborated rather than discarded and writing is not replayed with the same evidence', () => {
    assert.match(queue, /\$needsCorroboration = \$last->error_code === 'TREND_NEEDS_REVIEW'/);
    assert.match(queue, /\$needsCorroboration \? \['source_refs_json' => \$row->source_refs_json\]/);
    assert.match(queue, /'previous_urls' => array_slice\(\$urls/);
    assert.match(provider, /'carried_evidence'=>\$anchors/);
    assert.match(provider, /'previous_editorial_decision'/);
    assert.match(research, /array_diff_key\(\$known, \$baseline\)/);
    assert.match(research, /if \(! \$hasNew\(\$known\)\) throw new AiFailure\('INSUFFICIENT_SOURCES'/);
});
test('definitive invalid structured output falls back to JSON mode without weakening evidence policy', () => {
    assert.match(provider, /whereIn\('error_code',\['TREND_SEARCH_SCHEMA_UNSUPPORTED','TREND_SEARCH_INVALID_OUTPUT'\]\)/);
    assert.match(provider, /self::matchEvidence\(\$rows/);
    assert.match(research, /self::candidate\(\$row, \$settings, \$reason\)/);
    assert.match(provider, /'open_page'.*'completed'/);
    assert.match(research, /relatedEvidence\(\$settings, 24\)/);
    assert.match(read('app/Domain/Careers/Services/CareerTrendSourceSelector.php'), /where\('rights_status', 'verified'\)/);
});
test('terminal research insufficiency and editorial decisions display different actionable diagnostics', () => {
    assert.match(read('app/Domain/Careers/Jobs/ResearchCareerTrend.php'), /'trend_research_error'=>\$code/);
    assert.match(controller, /decision_encrypted/);
    assert.match(controller, /unset\(\$row->payload_encrypted, \$row->decision_encrypted\)/);
    assert.match(workspace, /row\.decision_reason/);
    assert.match(workspace, /insufficient_sources:'Insufficient evidence'/);
    assert.match(workspace, /!row.has_payload&&active\(row\)\?'Waiting for report':'Not generated'/);
});
