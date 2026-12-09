<?php

namespace Tests\Feature\AI;

use App\Domain\Careers\Jobs\ResearchCareerTrend;
use App\Domain\Careers\Services\CareerTrendResearch;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\AI\Services\AiEditorialService;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class CareerTrendResearchTest extends TestCase
{
    use RefreshDatabase;

    private function configure(array $overrides = []): array
    {
        config(['pm-ai.enabled'=>true,'pm-ai.editorial_enabled'=>true,'pm-ai.api_key'=>'test-configured-ai-key',
            'pm-ai.allowed_models'=>['gpt-4.1-mini'], 'pm-ai.global_daily_budget_usd'=>10,'pm-ai.editorial_budget_usd'=>5]);
        DB::table('ai_features')->where('code','trend_draft')->update(['enabled'=>true,'model'=>'gpt-4.1-mini']);
        DB::table('ai_model_prices')->insert(['model'=>'gpt-4.1-mini','effective_from'=>now()->subDay(),'input_usd_per_m'=>1,'cached_input_usd_per_m'=>0.1,'output_usd_per_m'=>2,'created_at'=>now(),'updated_at'=>now()]);
        $settings = array_replace(CareerTrendSettings::defaults(), ['preferred_domains'=>'pmi.org, ilo.org'], $overrides);
        DB::table('career_trend_settings')->where('id',1)->update(['settings'=>json_encode($settings)]);
        return $settings;
    }

    private function fakeResearch(array $rows, array $urls): void
    {
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>Http::response([
            'status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100], 'output'=>[
                ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>array_map(fn($url)=>['url'=>$url],$urls)]],
                ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode($rows)]]],
            ],
        ])]);
    }

    public function test_research_admission_is_async_idempotent_and_admin_only(): void
    {
        $this->configure();
        Queue::fake(); Http::fake();
        $member = User::factory()->create(['is_admin'=>false]);
        $admin = User::factory()->create(['is_admin'=>true]);
        $url = '/admin/ai/career-trends/drafts';
        $body = ['slot_key'=>'trend:research-test','brief'=>'Agile project roles'];
        $this->actingAs($member)->postJson($url,$body)->assertForbidden();
        $receipt = $this->actingAs($admin)->postJson($url,$body)->assertStatus(202)->assertJsonPath('status','research_queued')->json();
        $this->postJson($url,$body)->assertStatus(202)->assertJsonPath('draft_id',$receipt['draft_id']);
        $this->assertDatabaseCount('trend_sources',0);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$receipt['draft_id'],'request_id'=>null]);
        Http::assertNothingSent();
    }

    public function test_candidate_filters_dates_and_domains_and_canonicalizes_urls(): void
    {
        $settings = array_replace(CareerTrendSettings::defaults(),['preferred_domains'=>'pmi.org','lookback_days'=>'7']);
        $row = ['url'=>'https://www.pmi.org/report?utm_source=test#section','page_age'=>now()->subDay()->toDateString(),'title'=>'Project management careers','description'=>str_repeat('Project managers need relevant communication skills. ',3)];
        $this->assertSame('https://www.pmi.org/report',CareerTrendResearch::candidate($row,$settings)['url']);
        $this->assertNull(CareerTrendResearch::candidate(array_replace($row,['url'=>'https://pmi.org.evil.com/report']),$settings));
        $this->assertNull(CareerTrendResearch::candidate(array_replace($row,['page_age'=>now()->subDays(10)->toDateString()]),$settings));
        $this->assertNull(CareerTrendResearch::candidate(array_replace($row,['page_age'=>'2026-02-30']),$settings));
    }

    public function test_search_results_do_not_claim_human_verification_and_deduplicate(): void
    {
        $settings = $this->configure(['minimum_sources'=>'2']);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:search-test','status'=>'researching','created_at'=>now(),'updated_at'=>now()]);
        $row = ['page_age'=>now()->subDay()->toDateString(),'title'=>'Project management careers','description'=>str_repeat('Project management skills and employment opportunities. ',3)];
        $this->fakeResearch([$row+['url'=>'https://pmi.org/a'], $row+['url'=>'https://pmi.org/a?utm_source=test'], $row+['url'=>'https://ilo.org/b'], $row+['url'=>'https://ilo.org/invented'], $row+['url'=>'https://evil.com/c']], ['https://pmi.org/a','https://pmi.org/a?utm_source=test','https://ilo.org/b','https://evil.com/c']);
        $ids = app(CareerTrendResearch::class)->discover($settings,null,$draft);
        $this->assertCount(2,$ids);
        $this->assertDatabaseCount('trend_sources',2);
        Http::assertSent(fn($request)=>$request->hasHeader('Authorization','Bearer test-configured-ai-key') && $request['model']==='gpt-4.1-mini' && $request['tools'][0]['type']==='web_search');
        $this->assertDatabaseHas('ai_requests',['feature_code'=>'trend_draft','subject_type'=>'trend_web_research','subject_id'=>$draft,'status'=>'completed','cost_usd'=>'0.010300000']);
        $this->assertDatabaseHas('trend_sources',['canonical_url'=>'https://pmi.org/a','rights_status'=>'research','verified_by'=>null,'published_at'=>null]);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$draft,'trend_search_calls'=>1]);
    }

    public function test_insufficient_search_results_hold_without_generation(): void
    {
        $this->configure(['research_retry'=>false]);
        Queue::fake(); $this->fakeResearch([], []);
        $id = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->admit('trend:empty-search',null)['draft_id'];
        (new ResearchCareerTrend($id))->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'failed','trend_research_error'=>'INSUFFICIENT_SOURCES','request_id'=>null]);
    }
    public function test_valid_evidence_from_one_publisher_is_not_rejected_and_tracking_urls_match(): void
    {
        $settings = $this->configure(['minimum_sources'=>'3']);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:one-publisher','status'=>'researching','created_at'=>now(),'updated_at'=>now()]);
        $row = ['page_age'=>now('UTC')->toDateString(),'title'=>'Project management careers','description'=>'Three project management roles were advertised.'];
        $this->fakeResearch(['sources'=>[$row+['url'=>'https://pmi.org/a?utm_source=test'], $row+['url'=>'https://pmi.org/b'], $row+['url'=>'https://pmi.org/c'], $row+['url'=>'https://pmi.org/invented']]], ['https://pmi.org/a','https://pmi.org/b','https://pmi.org/c']);
        $ids = app(CareerTrendResearch::class)->discover($settings,null,$draft);
        $this->assertCount(3,$ids);
        $stats = json_decode(DB::table('ai_editorial_drafts')->where('id',$draft)->value('trend_research_diagnostics'), true);
        $this->assertSame(3,$stats['eligible']);
        $this->assertSame(1,$stats['unmatched_urls']);
        $this->assertDatabaseMissing('trend_sources',['canonical_url'=>'https://pmi.org/invented']);
    }

    public function test_retries_accumulate_evidence_for_the_same_draft(): void
    {
        $settings = $this->configure(['minimum_sources'=>'3']);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:accumulate','status'=>'researching','created_at'=>now(),'updated_at'=>now()]);
        $row = ['page_age'=>now('UTC')->toDateString(),'title'=>'Career research','description'=>'Current research about project-management career opportunities.'];
        $response = static fn (array $urls) => ['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100], 'output'=>[
            ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>array_map(fn ($url)=>['url'=>$url],$urls)]],
            ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>array_map(fn ($url)=>$row+['url'=>$url],$urls)])]]],
        ]];
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>Http::sequence()->push($response(['https://pmi.org/a','https://pmi.org/b']))->push($response(['https://ilo.org/c']))]);
        $research = app(CareerTrendResearch::class);
        $this->assertCount(2,$research->discover($settings,null,$draft));
        $this->assertCount(3,$research->discover($settings,null,$draft));
        $stats = json_decode(DB::table('ai_editorial_drafts')->where('id',$draft)->value('trend_research_diagnostics'),true);
        $this->assertSame(2,$stats['carried']);
        $this->assertSame(3,$stats['eligible']);
    }

    public function test_rejected_dates_and_domains_have_distinct_diagnostics(): void
    {
        $settings = $this->configure(['lookback_days'=>'30']);
        $row = ['url'=>'https://pmi.org/a','title'=>'Career research','description'=>'Career evidence.'];
        $reason = null;
        $this->assertNull(CareerTrendResearch::candidate($row,$settings,$reason));
        $this->assertSame('missing_date',$reason);
        $this->assertNull(CareerTrendResearch::candidate($row+['page_age'=>now('UTC')->subDays(60)->toDateString()],$settings,$reason));
        $this->assertSame('outside_date_window',$reason);
        $this->assertNull(CareerTrendResearch::candidate(array_replace($row,['url'=>'https://other.example/a','page_age'=>now('UTC')->toDateString()]),$settings,$reason));
        $this->assertSame('domain_filtered',$reason);
    }
    public function test_truncated_search_preserves_complete_cited_rows_and_uses_independent_output_budget(): void
    {
        config(['pm-ai.trend_research_output_tokens'=>4096,'pm-ai.trend_research_max_output_tokens'=>8192,'pm-ai.web_search_price_usd'=>0.01]);
        $settings = $this->configure(['minimum_sources'=>'2']);
        DB::table('ai_features')->where('code','trend_draft')->update(['max_output_tokens'=>1200]);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:truncated','status'=>'researching','created_at'=>now(),'updated_at'=>now()]);
        $row = ['url'=>'https://pmi.org/a','page_age'=>now('UTC')->toDateString(),'title'=>'Career research','description'=>'Recent career evidence.'];
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>Http::response([
            'status'=>'incomplete','incomplete_details'=>['reason'=>'max_output_tokens'], 'usage'=>['input_tokens'=>100,'output_tokens'=>4096], 'output'=>[
                ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>[['url'=>$row['url']]]]],
                ['type'=>'message','content'=>[['type'=>'output_text','text'=>'{"sources":['.json_encode($row).',{"url":"unfinished']]],
            ],
        ])]);
        $this->assertCount(1, app(CareerTrendResearch::class)->discover($settings,null,$draft));
        Http::assertSent(fn ($request) => $request['max_output_tokens']===4096);
        $stats = json_decode(DB::table('ai_editorial_drafts')->where('id',$draft)->value('trend_research_diagnostics'), true);
        $this->assertTrue($stats['truncated']);
        $this->assertSame(1,$stats['eligible']);
        $this->assertDatabaseHas('ai_requests',['subject_id'=>$draft,'subject_type'=>'trend_web_research','status'=>'completed']);
    }
    public function test_report_truncation_retries_without_research_then_allows_approval_and_release(): void
    {
        $this->configure(['minimum_sources'=>'2','quality_enabled'=>false,'research_retry'=>true,'research_attempts'=>'3','cover_enabled'=>false]);
        config(['pm-ai.trend_generation_output_tokens'=>4096,'pm-ai.trend_generation_retry_output_tokens'=>8192]);
        Queue::fake();
        DB::table('ai_features')->where('code','trend_draft')->update(['max_output_tokens'=>1200]);
        $urls = ['https://pmi.org/a','https://ilo.org/b'];
        $sources = array_map(fn ($url) => ['url'=>$url,'page_age'=>now('UTC')->toDateString(),'title'=>'Career evidence','description'=>'Project teams benefit from communication and planning skills.'], $urls);
        $report = ['title'=>'Communication and planning skills for project managers','summary'=>'Two sources discuss communication and planning skills.','body_markdown'=>'## Skills to watch\nFocus on communication and planning.','source_urls'=>$urls];
        $searchCalls = 0;
        $generationCalls = 0;
        $response = static fn ($content) => Http::response(['id'=>'response-test','status'=>'completed','model'=>'gpt-4.1-mini','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode($content)]]]]]);
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>function ($request) use (&$searchCalls,&$generationCalls,$sources,$urls,$report,$response) {
            if (isset($request['tools'])) {
                ++$searchCalls;
                return Http::response(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                    ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>array_map(fn ($url)=>['url'=>$url],$urls)]],
                    ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>$sources])]]],
                ]]);
            }
            if (isset($request['text']['format']['schema']['properties']['allowed'])) return $response(['allowed'=>true]);
            ++$generationCalls;
            if ($generationCalls === 1) return Http::response(['status'=>'incomplete','incomplete_details'=>['reason'=>'max_output_tokens'],'usage'=>['input_tokens'=>100,'output_tokens'=>4096],'output'=>[]]);
            return $response($report);
        }]);
        $queue = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class);
        $id = $queue->admit('trend:report-retry',null)['draft_id'];
        (new ResearchCareerTrend($id))->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $draft = DB::table('ai_editorial_drafts')->find($id);
        $first = DB::table('ai_requests')->find($draft->request_id);
        $this->assertEquals(4096,$first->max_output_tokens);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($first->id);
        $this->assertDatabaseHas('ai_requests',['id'=>$first->id,'status'=>'failed','error_code'=>'OUTPUT_TRUNCATED']);
        $this->assertSame('generation',json_decode(DB::table('ai_requests')->where('id',$first->id)->value('generation_diagnostics'),true)['stage']);
        $this->travel(6)->minutes();
        $queue->retryRejectedOutput();
        $retry = DB::table('ai_editorial_drafts')->find($id);
        $this->assertNotEquals($first->id,$retry->request_id);
        $this->assertEquals($draft->source_refs_json,$retry->source_refs_json);
        $this->assertEquals(2,$retry->generation_attempts);
        $this->assertEquals(8192,DB::table('ai_requests')->find($retry->request_id)->max_output_tokens);
        $queue->retryRejectedOutput(); // cannot duplicate a queued request
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($retry->request_id);
        $this->assertSame(1,$searchCalls);
        $this->assertSame(2,$generationCalls);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'pending_review']);
        $this->assertDatabaseCount('trend_articles',0);
        $admin = User::factory()->create(['is_admin'=>true]);
        $this->actingAs($admin)->postJson('/admin/ai/editorial/'.$id.'/approve',['reason'=>'Reviewed report evidence'])->assertSuccessful();
        $this->postJson('/admin/ai/career-trends/drafts/'.$id.'/release',['reason'=>'Release approved report'])->assertSuccessful();
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'published']);
    }
}
