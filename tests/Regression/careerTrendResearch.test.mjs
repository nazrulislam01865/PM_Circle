import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url),'utf8');
test('research admission is queued and protected by an idempotent slot',()=>{
 const queue=read('app/Domain/Careers/Services/CareerTrendResearchQueue.php');
 const job=read('app/Domain/Careers/Jobs/ResearchCareerTrend.php');
 assert.match(queue,/insertOrIgnore/); assert.match(queue,/DB::afterCommit/); assert.match(job,/lockForUpdate/);
 assert.match(job,/count\(\$sources\) < \(int\)\$settings\['minimum_sources'\]/);
 assert.match(job,/createTrendDraft/); assert.match(job,/whereNull\('request_id'\)/);
});
test('research uses a fixed HTTPS API, a daily bound, and a separate provenance state',()=>{
 const research=read('app/Domain/Careers/Services/CareerTrendResearch.php');
 const provider=read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php');
 assert.match(provider,/primarySecret/); assert.match(provider,/primaryAccounting/); assert.match(provider,/web_search_call.action.sources/); assert.match(provider,/max_tool_calls/);
 assert.match(provider,/withoutRedirecting/);assert.match(provider,/RateLimiter::increment/);
 assert.match(provider,/isset\(\$urls\[\$canonical\]\)/); assert.match(provider,/CareerTrendResearch::canonicalUrl/);
 assert.match(read('app/Domain/AI/Services/AiDirectUsage.php'),/web_search_price_usd/);
 assert.match(research,/'rights_status'=>'research', 'verified_by'=>null/);assert.match(research,/research_page_date/);
 assert.match(read('app/Domain/Trends/TrendReports.php'),/\['verified','research'\]/);
});
test('automatic research bypasses source selection and still protects the editor review boundary',()=>{
 const ui=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
 assert.match(ui,/await api(?:<[^>]+>)?\(base,\{slot_key:key\}\)/);assert.doesNotMatch(ui,/Advanced: manual sources|Report focus \(optional\)|loadSources/);
 const controller=read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php');
 assert.match(controller,/if \(\$settings\['automatic_research'\]\)/);assert.match(controller,/->admit\(\$data\['slot_key'\], null\)/);
 const execution=read('app/Domain/AI/Services/AiExecutionService.php');
 assert.match(execution,/TREND_QUALITY_BELOW_MINIMUM/);assert.match(execution,/TREND_REPEATED_CONTENT/);
 assert.match(execution,/array_diff\(\$urls, \$allowed\)/);
 assert.match(read('app/Console/Commands/PrepareCareerTrends.php'),/where\('status', 'approved'\)/);
});

test('research prices are centrally metered and truncated responses preserve only completed evidence',()=>{
 const provider=read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php');
 assert.match(provider,/config\('pm-ai.web_search_price_usd'\)/);
 assert.match(provider,/self::reservation/); assert.match(provider,/self::outputAllowance/);
 assert.match(provider,/incomplete_details.*reason/); assert.match(provider,/self::completeEvidenceRows/);
 assert.doesNotMatch(provider,/\$settings\['research_(?:tool_price|reserve)_usd'\]/);
});
test('review and explicit release use separate approved-only publication actions',()=>{
 const ui=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
 assert.match(ui,/Review & approve/); assert.match(ui,/releaseRow\(row\)/); assert.doesNotMatch(ui,/window\.confirm/); assert.match(ui,/readyDraftId/);
 const service=read('app/Domain/AI/Services/AiEditorialService.php');
 assert.match(service,/releaseTrendNow && \$draft->feature !== 'trend_draft'/);
 assert.match(service,/! \$releaseTrendNow && \$draft->publication_at/);
 assert.match(service,/DRAFT_NOT_APPROVED/); assert.match(service,/COVER_IMAGE_NOT_READY/);
 assert.match(read('routes/web.php'),/career-trends\/drafts\/\{draft\}\/release/);
});

test('structured evidence and bounded compatibility fallback preserve the safety boundary',()=>{
 const provider=read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php');
 const job=read('app/Domain/Careers/Jobs/ResearchCareerTrend.php');
 const ui=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
 assert.match(provider,/json_schema/); assert.match(provider,/'strict' => true/);
 assert.match(provider,/formatUnsupported/); assert.match(provider,/json_object/);
 assert.match(job,/TREND_SEARCH_SCHEMA_UNSUPPORTED/); assert.doesNotMatch(job,/TREND_SEARCH_CONTENT_REJECTED/);
 assert.match(provider,/TREND_SEARCH_CONTENT_REJECTED/); assert.match(ui,/format_recovered/);
 const safety=read('app/Domain/AI/Providers/ProviderSafety.php');
 assert.match(safety,/TREND_INSTRUCTIONS/); assert.match(safety,/trendScreeningInput/);
 assert.match(safety,/\$this->assertAllowed\(\$decision\)/);
});

test('duplicates are kept private and approval and release recheck committed history',()=>{
 const execution=read('app/Domain/AI/Services/AiExecutionService.php');
 assert.match(execution,/\$trendReviewCode = 'TREND_REPEATED_CONTENT'/);
 assert.doesNotMatch(execution,/throw new AiFailure\('TREND_REPEATED_CONTENT'/);
 const editorial=read('app/Domain/AI/Services/AiEditorialService.php');
 assert.equal((editorial.match(/\$this->assertTrendDistinct\(\$draft, \$data\)/g)??[]).length,2);
 const history=read('app/Domain/AI/Services/EditorialHistory.php');
 assert.match(history,/where\('id', '!=', \$draftId\)/);
 assert.match(history,/\$committedOnly \? \['approved', 'scheduled'\]/);
 assert.match(read('app/Domain/AI/Services/AiGateway.php'),/previous_quality_feedback/);
});
