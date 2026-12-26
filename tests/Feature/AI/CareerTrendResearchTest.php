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

    private function structuredArticle(array $report, array $urls, ?array $quality = null): array
    {
        $sources = DB::table('trend_sources')->whereIn('canonical_url', $urls)->orderBy('id')->get()->map(fn ($row) => [
            'id' => 'S'.$row->id, 'publisher' => $row->publisher, 'title' => 'Career evidence',
            'published_date' => substr((string) $row->published_at, 0, 10), 'url' => $row->canonical_url,
        ])->all();
        $ids = array_column($sources, 'id');
        $pinned = DB::table('ai_editorial_drafts')->where('feature','trend_draft')->latest('id')->value('trend_research_context');
        $topic = $pinned ? (json_decode(\Illuminate\Support\Facades\Crypt::decryptString($pinned), true)['settings']['rotation_topic'] ?? null) : null;
        $tags = array_values(array_unique(array_filter(['Planning','Communication','Delivery',$topic])));
        $paragraph = trim(str_repeat('Project delivery teams can use evidence to improve planning and communication across responsibilities. ', 7));
        $sections = [
            // Schema v5 requires every rich-block key; unused ones are null.
            array_fill_keys(['title','attribution','items','headers','rows','unit','note','chart_type','ordered','photo','alt','caption','level'],null)+['kind'=>'article_body','heading'=>null,'paragraphs'=>[$paragraph,$paragraph,$paragraph,$paragraph,$paragraph],'source_ids'=>$ids],
        ];
        return ['status'=>'ready','reason'=>null,'article'=>[
            'title'=>$report['title'],'summary'=>$report['summary'],'category'=>'Career Trends','article_type'=>'Trend Analysis',
            'geography'=>['Global'],'language'=>'en','event_date'=>now('UTC')->toDateString(),'tags'=>$tags,
            'sections'=>$sections,'sources'=>$sources,'image_brief'=>null,'image_alt'=>null,
        ], ...($quality === null ? [] : ['quality'=>$quality])];
    }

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


    public function test_invalid_structured_research_retries_in_json_mode_without_loosening_provenance(): void
    {
        $settings = $this->configure(['minimum_sources'=>'2']);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:format-recovery','status'=>'researching','created_at'=>now(),'updated_at'=>now()]);
        $calls = 0;
        $row = ['page_age'=>now('UTC')->toDateString(),'title'=>'Project management evidence','description'=>'Project management teams reported schedule and risk planning findings.'];
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>function ($request) use (&$calls,$row) {
            ++$calls;
            $this->assertSame($calls === 1 ? 'json_schema' : 'json_object', $request['text']['format']['type']);
            return Http::response(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                ['type'=>'web_search_call','status'=>'completed','action'=>['type'=>'search','sources'=>[['url'=>'https://pmi.org/report']]]],
                ['type'=>'web_search_call','status'=>'completed','action'=>['type'=>'open_page','url'=>'https://ilo.org/report']],
                ['type'=>'message','content'=>[['type'=>'output_text','text'=>$calls === 1 ? 'No structured content' : json_encode(['sources'=>[$row+['url'=>'https://pmi.org/report'],$row+['url'=>'https://ilo.org/report'],$row+['url'=>'https://invalid.example/invented']]])]]],
            ]]);
        }]);
        $research = app(CareerTrendResearch::class);
        try {
            $research->discover($settings,null,$draft);
            $this->fail('Invalid evidence must not be admitted.');
        } catch (\App\Domain\AI\Support\AiFailure $failure) {
            $this->assertSame('TREND_SEARCH_INVALID_OUTPUT', $failure->safeCode);
        }
        $this->assertCount(2, $research->discover($settings,null,$draft));
        $this->assertDatabaseMissing('trend_sources',['canonical_url'=>'https://invalid.example/invented']);
        $this->assertSame(2,$calls);
    }

    public function test_uncertain_article_reuses_anchor_but_requires_real_new_evidence_before_writing(): void
    {
        $settings = $this->configure(['minimum_sources'=>'1','max_sources'=>'3','research_retry'=>false]);
        $old = 'https://pmi.org/first'; $new = 'https://ilo.org/corroboration';
        $first = DB::table('trend_sources')->insertGetId(['canonical_url'=>$old,'publisher'=>'pmi.org','published_at'=>now()->subDay()->startOfDay(),'content_hash'=>hash('sha256',$old),'rights_status'=>'research','excerpt_encrypted'=>\Illuminate\Support\Facades\Crypt::encryptString("Planning report\nA project planning team reported a concrete finding."),'created_at'=>now(),'updated_at'=>now()]);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:corroborate','status'=>'researching','source_refs_json'=>json_encode([$first]),'created_at'=>now(),'updated_at'=>now()]);
        $calls = 0;
        $row = ['page_age'=>now('UTC')->toDateString(),'title'=>'Independent planning evidence','description'=>'A dated report corroborates a specific project planning finding.'];
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>function ($request) use (&$calls,$old,$new,$row) {
            $context = json_decode($request['input'],true);
            $this->assertSame($old,$context['carried_evidence'][0]['url']);
            $this->assertSame('Corroborate the reported finding.',$context['previous_editorial_decision']['reason']);
            $url = ++$calls === 1 ? $old : $new;
            return Http::response(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>[['url'=>$url]]]],
                ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>[$row+['url'=>$url]]])]]],
            ]]);
        }]);
        $research = app(CareerTrendResearch::class);
        $decision = ['kind'=>'needs_review','reason'=>'Corroborate the reported finding.','previous_urls'=>[$old]];
        try {
            $research->discover($settings,null,$draft,true,[],$decision);
            $this->fail('The same evidence cannot trigger a new writing request.');
        } catch (\App\Domain\AI\Support\AiFailure $failure) {
            $this->assertSame('INSUFFICIENT_SOURCES',$failure->safeCode);
        }
        $this->assertCount(2,$research->discover($settings,null,$draft,true,[],$decision));
        $this->assertDatabaseHas('trend_sources',['canonical_url'=>$old]);
        $this->assertDatabaseHas('trend_sources',['canonical_url'=>$new]);
    }

    public function test_insufficient_live_search_uses_only_related_editor_verified_stored_evidence(): void
    {
        $settings = $this->configure(['minimum_sources'=>'2','keywords'=>'Project management']);
        $admin = User::factory()->create(['is_admin'=>true]);
        $make = function ($url,$excerpt,$rights) use ($admin) {
            return DB::table('trend_sources')->insertGetId(['canonical_url'=>$url,'publisher'=>parse_url($url,PHP_URL_HOST),'published_at'=>now()->subDay(),'content_hash'=>hash('sha256',$url),'rights_status'=>$rights,'verified_by'=>$rights==='verified'?$admin->id:null,'excerpt_encrypted'=>\Illuminate\Support\Facades\Crypt::encryptString($excerpt),'created_at'=>now(),'updated_at'=>now()]);
        };
        $expected = $make('https://pmi.org/verified','Project management planning research with attributable results.','verified');
        $irrelevant = $make('https://other.example/unrelated','A football match summary.','verified');
        $unverified = $make('https://other.example/unverified','Project management data.','research');
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:stored-supplement','status'=>'researching','created_at'=>now(),'updated_at'=>now()]);
        $row = ['page_age'=>now('UTC')->toDateString(),'title'=>'Project management findings','description'=>'A report about planning practices.','url'=>'https://ilo.org/new'];
        $this->fakeResearch([$row],[$row['url']]);
        $ids = app(CareerTrendResearch::class)->discover($settings,null,$draft);
        $this->assertCount(2,$ids);
        $this->assertContains($expected,$ids);
        $this->assertNotContains($irrelevant,$ids);
        $this->assertNotContains($unverified,$ids);
        $this->assertSame(1,json_decode(DB::table('ai_editorial_drafts')->where('id',$draft)->value('trend_research_diagnostics'),true)['stored_added']);
    }

    public function test_research_admission_is_async_idempotent_and_admin_only(): void
    {
        $this->configure();
        Queue::fake(); Http::fake();
        $member = User::factory()->create(['is_admin'=>false]);
        $admin = User::factory()->create(['is_admin'=>true]);
        $url = '/pmwayadmin/ai/insights/drafts';
        $body = ['slot_key'=>'trend:research-test', 'brief'=>'Legacy override must not be used', 'automatic'=>false, 'source_ids'=>[999999]];
        $this->actingAs($member)->postJson($url,$body)->assertForbidden();
        $receipt = $this->actingAs($admin)->postJson($url,$body)->assertStatus(202)->assertJsonPath('status','research_queued')->json();
        $this->postJson($url,$body)->assertStatus(202)->assertJsonPath('draft_id',$receipt['draft_id']);
        $this->assertDatabaseCount('trend_sources',0);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$receipt['draft_id'],'request_id'=>null]);
        $context = json_decode(\Illuminate\Support\Facades\Crypt::decryptString(DB::table('ai_editorial_drafts')->where('id',$receipt['draft_id'])->value('trend_research_context')),true);
        $this->assertSame($body['brief'], $context['brief']); // Admin brief is now an intended focus input (6dcfcfd6).
        $this->assertTrue($context['settings']['automatic_research']);
        Http::assertNothingSent();
    }

    public function test_candidate_filters_dates_and_accepts_worldwide_publishers_and_canonicalizes_urls(): void
    {
        $settings = array_replace(CareerTrendSettings::defaults(),['preferred_domains'=>'pmi.org','lookback_days'=>'7']);
        $row = ['url'=>'https://www.pmi.org/report?utm_source=test#section','page_age'=>now()->subDay()->toDateString(),'title'=>'Project management careers','description'=>str_repeat('Project managers need relevant communication skills. ',3)];
        $this->assertSame('https://www.pmi.org/report',CareerTrendResearch::candidate($row,$settings)['url']);
        $this->assertSame('other.example', CareerTrendResearch::candidate(array_replace($row,['url'=>'https://other.example/report']),$settings)['publisher']);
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
        Http::assertSent(fn($request)=>$request->hasHeader('Authorization','Bearer test-configured-ai-key') && $request['model']==='gpt-4.1-mini' && $request['tools'][0]['type']==='web_search' && $request['text']['format']['strict']===true && $request['text']['format']['type']==='json_schema');
        $this->assertDatabaseHas('ai_requests',['feature_code'=>'trend_draft','subject_type'=>'trend_web_research','subject_id'=>$draft,'status'=>'completed','cost_usd'=>'0.010300000']);
        $this->assertDatabaseHas('trend_sources',['canonical_url'=>'https://pmi.org/a','rights_status'=>'research','verified_by'=>null]);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$draft,'trend_search_calls'=>1]);
    }

    public function test_insufficient_search_results_hold_without_generation(): void
    {
        $this->configure(['research_retry'=>false]);
        Queue::fake(); $this->fakeResearch([], []);
        $id = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->admit('trend:empty-search',null)['draft_id'];
        (new ResearchCareerTrend($id))->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'cancelled','trend_research_error'=>'INSUFFICIENT_SOURCES','request_id'=>null]);
        Queue::assertNotPushed(\App\Domain\AI\Jobs\ExecuteAiRequest::class);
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

    public function test_rejected_dates_have_distinct_diagnostics_and_external_sources_are_eligible(): void
    {
        $settings = $this->configure(['lookback_days'=>'30']);
        $row = ['url'=>'https://pmi.org/a','title'=>'Career research','description'=>'Career evidence.'];
        $reason = null;
        $this->assertNull(CareerTrendResearch::candidate($row,$settings,$reason));
        $this->assertSame('missing_date',$reason);
        $this->assertNull(CareerTrendResearch::candidate($row+['page_age'=>now('UTC')->subDays(60)->toDateString()],$settings,$reason));
        $this->assertSame('outside_date_window',$reason);
        $this->assertSame('other.example', CareerTrendResearch::candidate(array_replace($row,['url'=>'https://other.example/a','page_age'=>now('UTC')->toDateString()]),$settings,$reason)['publisher']);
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
    public function test_explicit_schema_incompatibility_retries_with_json_mode_and_same_model(): void
    {
        $settings = $this->configure(['minimum_sources'=>'2','research_retry'=>true,'research_attempts'=>'3']);
        Queue::fake();
        $id = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->admit('trend:format-fallback',null)['draft_id'];
        $urls = ['https://pmi.org/a','https://ilo.org/b'];
        $row = ['page_age'=>now('UTC')->toDateString(),'title'=>'Career evidence','description'=>'Project management employment research.'];
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>Http::sequence()
            ->push(['error'=>['param'=>'text.format.type','code'=>'unsupported_value','message'=>'json_schema is not supported']],400)
            ->push(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>array_map(fn ($url)=>['url'=>$url],$urls)]],
                ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>array_map(fn ($url)=>$row+['url'=>$url],$urls)])]]],
            ]])]);
        $job = new ResearchCareerTrend($id);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'research_queued','trend_research_error'=>'TREND_SEARCH_SCHEMA_UNSUPPORTED']);
        $this->travel(11)->seconds();
        Queue::assertPushed(ResearchCareerTrend::class);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'queued']);
        $this->assertDatabaseCount('trend_sources',2);
        Http::assertSentCount(2);
        Http::assertSent(fn($request)=>$request['model']==='gpt-4.1-mini' && $request['text']['format']['type']==='json_object');
    }

    public function test_research_rate_limit_defers_without_replaying_before_provider_delay(): void
    {
        $this->configure(['research_retry'=>true,'research_attempts'=>'3']);
        Queue::fake();
        $id = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->admit('trend:research-cooldown',null)['draft_id'];
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>Http::response([
            'error'=>['code'=>'rate_limit_exceeded'],
        ],429,['Retry-After'=>'120'])]);
        $job = new ResearchCareerTrend($id);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $draft = DB::table('ai_editorial_drafts')->find($id);
        $this->assertSame('research_queued', $draft->status);
        $this->assertSame('TREND_SEARCH_RATE_LIMITED', $draft->trend_research_error);
        $this->assertGreaterThanOrEqual(now()->addSeconds(119)->timestamp, \Illuminate\Support\Carbon::parse($draft->trend_research_due_at)->timestamp);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        Http::assertSentCount(1);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'trend_research_attempts'=>1,'request_id'=>null]);
    }

    public function test_research_refusal_does_not_auto_retry_or_create_report(): void
    {
        $this->configure(['research_retry'=>true,'research_attempts'=>'3']);
        Queue::fake();
        $id = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class)->admit('trend:research-refused',null)['draft_id'];
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>Http::response([
            'status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>[['url'=>'https://pmi.org/a']]]],
                ['type'=>'message','content'=>[['type'=>'refusal','refusal'=>'declined']]],
            ],
        ])]);
        (new ResearchCareerTrend($id))->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'failed','trend_research_error'=>'TREND_SEARCH_CONTENT_REJECTED','request_id'=>null]);
        $this->assertDatabaseCount('trend_sources',0);
        Http::assertSentCount(1);
    }

    public static function reportCorrectionCases(): array
    {
        return ['truncation' => [true], 'invalid template' => [false]];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('reportCorrectionCases')]
    public function test_report_correction_reuses_evidence_and_only_expands_on_truncation(bool $truncated): void
    {
        $existingArticles = DB::table('trend_articles')->orderBy('id')->pluck('id')->all();
        $this->configure(['minimum_sources'=>'2','quality_enabled'=>false,'research_retry'=>true,'research_attempts'=>'3','cover_enabled'=>false]);
        config(['pm-ai.trend_generation_output_tokens'=>4096,'pm-ai.trend_generation_retry_output_tokens'=>8192]);
        Queue::fake();
        DB::table('ai_features')->where('code','trend_draft')->update(['max_output_tokens'=>1200]);
        $urls = ['https://pmi.org/a','https://ilo.org/b'];
        $sources = array_map(fn ($url) => ['url'=>$url,'page_age'=>now('UTC')->toDateString(),'title'=>'Career evidence','description'=>'Project teams benefit from communication and planning skills.'], $urls);
        $report = ['title'=>'Communication and planning skills matter for modern project managers','summary'=>'Two recent sources discuss communication and planning skills for project managers, outlining practical ways that teams can improve coordination and make more informed decisions about delivery.','body_markdown'=>'## Skills to watch\nFocus on communication and planning.','source_urls'=>$urls];
        $searchCalls = 0;
        $generationCalls = 0;
        $response = static fn ($content) => Http::response(['id'=>'response-test','status'=>'completed','model'=>'gpt-4.1-mini','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode($content)]]]]]);
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>function ($request) use (&$searchCalls,&$generationCalls,$sources,$urls,$report,$response,$truncated) {
            if (isset($request['tools'])) {
                ++$searchCalls;
                return Http::response(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                    ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>array_map(fn ($url)=>['url'=>$url],$urls)]],
                    ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>$sources])]]],
                ]]);
            }
            if (isset($request['text']['format']['schema']['properties']['allowed'])) return $response(['allowed'=>true]);
            ++$generationCalls;
            if ($generationCalls === 1) return $truncated
                ? Http::response(['status'=>'incomplete','incomplete_details'=>['reason'=>'max_output_tokens'],'usage'=>['input_tokens'=>100,'output_tokens'=>4096],'output'=>[]])
                : $response(['status'=>'ready','reason'=>null,'article'=>null]);
            return $response($this->structuredArticle($report, $urls));
        }]);
        $queue = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class);
        $id = $queue->admit('trend:report-retry',null)['draft_id'];
        (new ResearchCareerTrend($id))->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $draft = DB::table('ai_editorial_drafts')->find($id);
        $first = DB::table('ai_requests')->find($draft->request_id);
        $this->assertEquals(4096,$first->max_output_tokens);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($first->id);
        $this->assertDatabaseHas('ai_requests',['id'=>$first->id,'status'=>'failed','error_code'=>$truncated ? 'OUTPUT_TRUNCATED' : 'TREND_TEMPLATE_MISMATCH']);
        $this->assertSame($truncated ? 'generation' : 'validation',json_decode(DB::table('ai_requests')->where('id',$first->id)->value('generation_diagnostics'),true)['stage']);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'queued']);
        $this->travel(11)->seconds();
        $queue->retryRejectedOutput();
        $retry = DB::table('ai_editorial_drafts')->find($id);
        $this->assertNotEquals($first->id,$retry->request_id);
        $this->assertEquals($draft->source_refs_json,$retry->source_refs_json);
        $this->assertEquals(2,$retry->generation_attempts);
        $this->assertEquals($truncated ? 8192 : 4096,DB::table('ai_requests')->find($retry->request_id)->max_output_tokens);
        $queue->retryRejectedOutput(); // cannot duplicate a queued request
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($retry->request_id);
        $this->assertSame(1,$searchCalls);
        $this->assertSame(2,$generationCalls);
        Http::assertSentCount(6); // research, input+invalid generation, input+valid generation+output
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'pending_review']);
        $this->assertSame($existingArticles, DB::table('trend_articles')->orderBy('id')->pluck('id')->all());
        $admin = User::factory()->create(['is_admin'=>true]);
        $this->actingAs($admin)->postJson('/pmwayadmin/ai/editorial/'.$id.'/approve',['reason'=>'Reviewed report evidence'])->assertSuccessful();
        $this->postJson('/pmwayadmin/ai/insights/drafts/'.$id.'/release',['reason'=>'Release approved report'])->assertSuccessful();
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'published']);
        $this->assertDatabaseCount('trend_articles', count($existingArticles) + 1);
        $this->assertDatabaseHas('trend_articles', ['title' => $report['title'], 'status' => 'published']);
    }


    public function test_uncertain_one_source_report_recovers_to_review_using_new_corroboration(): void
    {
        $existingArticles = DB::table('trend_articles')->count(); // migrations seed sample articles
        $this->configure(['minimum_sources'=>'1','max_sources'=>'3','quality_enabled'=>false,'research_retry'=>true,'research_attempts'=>'3','cover_enabled'=>false]);
        Queue::fake();
        $old = 'https://pmi.org/first';
        $new = 'https://ilo.org/corroboration';
        $searches = 0; $writes = 0;
        $response = static fn ($content) => Http::response(['id'=>'response-test','status'=>'completed','model'=>'gpt-4.1-mini','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode($content)]]]]]);
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>function ($request) use (&$searches,&$writes,$old,$new,$response) {
            if (isset($request['tools'])) {
                $url = ++$searches === 1 ? $old : $new;
                if ($searches === 2) {
                    $research = json_decode($request['input'], true);
                    $this->assertSame($old,$research['carried_evidence'][0]['url']);
                    $this->assertSame('needs_review',$research['previous_editorial_decision']['kind']);
                }
                return Http::response(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                    ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>[['url'=>$url]]]],
                    ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>[['url'=>$url,'page_age'=>now('UTC')->toDateString(),'title'=>'Career evidence','description'=>str_repeat('Research evidence describes project management skills, delivery practice and coordination. ', 10)]]])]]],
                ]]);
            }
            if (isset($request['text']['format']['schema']['properties']['allowed'])) return $response(['allowed'=>true]);
            if (++$writes === 1) return $response(['status'=>'needs_review','reason'=>'Independent corroboration is needed.','article'=>null]);
            return $response($this->structuredArticle(['title'=>'Communication and planning skills matter for modern project managers','summary'=>'Two recent sources discuss communication and planning skills for project managers, outlining practical ways that teams can improve coordination and make more informed decisions about delivery.'],[$old,$new]));
        }]);
        $queue = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class);
        $id = $queue->admit('trend:uncertain-recovery',null)['draft_id'];
        $job = new ResearchCareerTrend($id);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $first = DB::table('ai_editorial_drafts')->find($id);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($first->request_id);
        $this->assertDatabaseHas('ai_requests',['id'=>$first->request_id,'status'=>'completed','error_code'=>'TREND_NEEDS_REVIEW']);
        $this->assertTrue($queue->correct($id,(int)$first->request_id));
        $this->assertFalse($queue->correct($id,(int)$first->request_id));
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $second = DB::table('ai_editorial_drafts')->find($id);
        $this->assertEqualsCanonicalizing([$old,$new],DB::table('trend_sources')->whereIn('id',json_decode($second->source_refs_json,true))->pluck('canonical_url')->all());
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($second->request_id);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'pending_review']);
        $this->assertDatabaseCount('trend_articles',$existingArticles);
        $this->assertSame(2,$searches);
        $this->assertSame(2,$writes);
    }

    public function test_editorial_skip_researches_distinct_evidence_once_and_never_forces_publication(): void
    {
        $this->configure(['minimum_sources'=>'2','max_sources'=>'4','quality_enabled'=>false,'research_retry'=>true,'research_attempts'=>'3','cover_enabled'=>false]);
        Queue::fake();
        $oldUrls = ['https://pmi.org/first','https://ilo.org/first'];
        $freshUrls = ['https://pmi.org/second','https://ilo.org/second'];
        $searches = 0; $writes = 0;
        $response = static fn ($content) => Http::response(['id'=>'response-test','status'=>'completed','model'=>'gpt-4.1-mini','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode($content)]]]]]);
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>function ($request) use (&$searches,&$writes,$oldUrls,$freshUrls,$response) {
            if (isset($request['tools'])) {
                $urls = $searches++ === 0 ? $oldUrls : [$oldUrls[0], ...$freshUrls];
                if ($searches === 2) {
                    $context = json_decode($request['input'], true);
                    $this->assertEqualsCanonicalizing($oldUrls, $context['previously_unsuitable_evidence_urls']);
                }
                return Http::response(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                    ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>array_map(fn ($url)=>['url'=>$url],$urls)]],
                    ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>array_map(fn ($url)=>['url'=>$url,'page_age'=>now('UTC')->toDateString(),'title'=>'Career evidence','description'=>str_repeat('Research evidence describes practical project management skills, delivery practices and coordination. ', 10)],$urls)])]]],
                ]]);
            }
            if (isset($request['text']['format']['schema']['properties']['allowed'])) return $response(['allowed'=>true]);
            ++$writes;
            return $response(['status'=>'no_publish','reason'=>'Evidence is insufficient for a distinct report.','article'=>null]);
        }]);
        $queue = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class);
        $id = $queue->admit('trend:editorial-recovery',null)['draft_id'];
        $job = new ResearchCareerTrend($id);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $first = DB::table('ai_editorial_drafts')->find($id);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($first->request_id);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'queued']);
        $this->assertDatabaseHas('ai_requests',['id'=>$first->request_id,'status'=>'completed','error_code'=>'TREND_NO_PUBLISH']);
        $this->assertTrue($queue->correct($id,(int)$first->request_id));
        $this->assertFalse($queue->correct($id,(int)$first->request_id));
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $second = DB::table('ai_editorial_drafts')->find($id);
        $this->assertNotEquals($first->request_id,$second->request_id);
        $this->assertEqualsCanonicalizing($freshUrls, DB::table('trend_sources')->whereIn('id',json_decode($second->source_refs_json,true))->pluck('canonical_url')->all());
        $this->assertSame(1,json_decode($second->trend_research_diagnostics,true)['previously_unsuitable']);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($second->request_id);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'cancelled','payload_encrypted'=>null]);
        $this->assertFalse($queue->correct($id,(int)$second->request_id));
        $this->assertSame(2,$searches);
        $this->assertSame(2,$writes);
    }

    public function test_duplicate_output_is_retained_and_cannot_release_until_corrected(): void
    {
        $this->configure(['minimum_sources'=>'2','quality_enabled'=>false,'research_retry'=>false,'research_attempts'=>'3','cover_enabled'=>false]);
        config(['pm-ai.trend_generation_output_tokens'=>4096,'pm-ai.trend_generation_retry_output_tokens'=>8192]);
        Queue::fake();
        DB::table('ai_features')->where('code','trend_draft')->update(['max_output_tokens'=>1200]);
        $urls = ['https://pmi.org/a','https://ilo.org/b'];
        $sources = array_map(fn ($url) => ['url'=>$url,'page_age'=>now('UTC')->toDateString(),'title'=>'Career evidence','description'=>'Project teams benefit from communication and planning skills.'], $urls);
        $report = ['title'=>'Communication and planning skills matter for modern project managers','summary'=>'Two recent sources discuss communication and planning skills for project managers, outlining practical ways that teams can improve coordination and make more informed decisions about delivery.','body_markdown'=>'## Skills to watch\nFocus on communication and planning.','source_urls'=>$urls];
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
            return $response($this->structuredArticle($report, $urls));
        }]);
        $queue = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class);
        $id = $queue->admit('trend:duplicate-review',null)['draft_id'];
        (new ResearchCareerTrend($id))->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $admin = User::factory()->create(['is_admin'=>true]);
        DB::table('trend_articles')->insert([
            'slug'=>'existing-trend', 'title'=>$report['title'], 'summary'=>'An earlier report.',
            'body_markdown'=>'Earlier report', 'status'=>'published', 'approved_by'=>$admin->id,
            'published_at'=>now(), 'created_at'=>now(), 'updated_at'=>now(),
        ]);
        $draft = DB::table('ai_editorial_drafts')->find($id);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($draft->request_id);
        $this->assertDatabaseHas('ai_requests',['id'=>$draft->request_id,'status'=>'completed','error_code'=>'TREND_REPEATED_CONTENT']);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'pending_review']);
        $this->assertSame(1,$searchCalls);
        $this->assertSame(1,$generationCalls);
        $url = '/pmwayadmin/ai/editorial/'.$id;
        $this->actingAs($admin)->getJson($url)->assertOk()->assertJsonPath('content.title',$report['title'])->assertJsonPath('error_code','TREND_REPEATED_CONTENT')->assertJsonPath('duplicate_fields', ['title']);
        $this->postJson($url.'/approve',['reason'=>'Reviewed evidence'])->assertStatus(422)->assertJsonPath('code','TREND_REPEATED_CONTENT')->assertJsonPath('duplicate_fields', ['title']);
        // A retry of the same draft adopts newly saved title guidance without redoing successful research.
        $newGuidance = 'Lead with a verified planning or communication finding.';
        $settings = array_replace(app(CareerTrendSettings::class)->get(), ['template_title' => $newGuidance]);
        DB::table('career_trend_settings')->where('id',1)->update(['settings'=>json_encode($settings)]);
        $this->postJson('/pmwayadmin/ai/insights/drafts/'.$id.'/retry')->assertStatus(202);
        $retry = DB::table('ai_editorial_drafts')->find($id);
        $this->assertNotEquals($draft->request_id, $retry->request_id);
        $request = DB::table('ai_requests')->find($retry->request_id);
        $input = json_decode(\Illuminate\Support\Facades\Crypt::decryptString($request->payload_encrypted), true)['context']['context'];
        $this->assertSame($newGuidance, $input['report_settings']['template_title']);
        $this->assertSame('English', $input['report_settings']['language']);
        $this->assertArrayNotHasKey('title_pattern', $input['report_settings']);
        $this->assertSame(['title'], $input['previous_duplicate_fields']);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($retry->request_id);
        $this->assertSame(1,$searchCalls);
        $this->assertSame(2,$generationCalls);
        $report = $this->getJson($url)->json('content');
        $report['title'] = 'Practical planning habits improve coordination for project delivery teams';
        $this->patchJson($url,['content'=>$report,'reason'=>'Revised repeated headline'])->assertSuccessful();
        $this->getJson($url)->assertOk()->assertJsonPath('duplicate_fields', [])->assertJsonPath('error_code', null);
        $this->postJson($url.'/approve',['reason'=>'Reviewed revised report'])->assertSuccessful();
        $this->postJson('/pmwayadmin/ai/insights/drafts/'.$id.'/release',['reason'=>'Release approved report'])->assertSuccessful();
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'published']);
    }

    public function test_low_quality_candidate_automatically_enriches_evidence_and_passes_on_same_draft(): void
    {
        $existingArticles = DB::table('trend_articles')->orderBy('id')->pluck('id')->all();
        $this->configure(['minimum_sources'=>'2','max_sources'=>'4','quality_enabled'=>true,'quality_minimum'=>'80','research_retry'=>true,'research_attempts'=>'3','cover_enabled'=>false]);
        Queue::fake();
        $urls = ['https://pmi.org/a','https://ilo.org/b','https://pmi.org/c','https://ilo.org/d'];
        $row = ['page_age'=>now('UTC')->toDateString(),'title'=>'Career evidence','description'=>'Recent evidence on project management career skills.'];
        $report = ['title'=>'Planning skills support better coordination across project delivery teams','summary'=>'Recent evidence discusses practical planning and communication skills for delivery teams, highlighting how effective coordination and clearer decisions can help professionals manage responsibilities and changing expectations.','body_markdown'=>'## Recommended actions\nBuild practical planning skills.','source_urls'=>array_slice($urls,0,2)];
        $searches = 0; $writes = 0;
        $response = static fn ($content) => Http::response(['id'=>'response-test','status'=>'completed','model'=>'gpt-4.1-mini','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode($content)]]]]]);
        Http::preventStrayRequests();
        Http::fake([rtrim(config('pm-ai.endpoint'), '/').'/responses'=>function ($request) use (&$searches,&$writes,$urls,$row,$report,$response) {
            if (isset($request['tools'])) {
                $found = array_slice($urls,$searches++ === 0 ? 0 : 2,2);
                return Http::response(['status'=>'completed','usage'=>['input_tokens'=>100,'output_tokens'=>100],'output'=>[
                    ['type'=>'web_search_call','action'=>['type'=>'search','sources'=>array_map(fn ($url)=>['url'=>$url],$found)]],
                    ['type'=>'message','content'=>[['type'=>'output_text','text'=>json_encode(['sources'=>array_map(fn ($url)=>$row+['url'=>$url],$found)])]]],
                ]]);
            }
            if (isset($request['text']['format']['schema']['properties']['allowed'])) return $response(['allowed'=>true]);
            ++$writes;
            $points = $writes === 1 ? 15 : 17;
            return $response($this->structuredArticle($report, $writes === 1 ? array_slice($urls, 0, 2) : $urls, ['accuracy'=>$points,'credibility'=>$points,'relevance'=>$points,'originality'=>$points,'usefulness'=>$points,'notes'=>'Scope and evidence checked.']));
        }]);
        $queue = app(\App\Domain\Careers\Services\CareerTrendResearchQueue::class);
        $id = $queue->admit('trend:quality-correction',null)['draft_id'];
        $job = new ResearchCareerTrend($id);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $first = DB::table('ai_editorial_drafts')->find($id);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($first->request_id);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'queued']);
        $this->assertDatabaseHas('ai_requests',['id'=>$first->request_id,'status'=>'completed','error_code'=>'TREND_QUALITY_BELOW_MINIMUM']);
        $this->assertNotNull(DB::table('ai_editorial_drafts')->where('id',$id)->value('payload_encrypted'));
        Queue::assertPushed(\App\Domain\Careers\Jobs\CorrectCareerTrend::class);
        $this->assertTrue($queue->correct($id,(int)$first->request_id));
        $this->assertFalse($queue->correct($id,(int)$first->request_id));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'research_queued']);
        $job->handle(app(CareerTrendResearch::class),app(AiEditorialService::class));
        $second = DB::table('ai_editorial_drafts')->find($id);
        $this->assertCount(4,json_decode($second->source_refs_json,true));
        $input = json_decode(\Illuminate\Support\Facades\Crypt::decryptString(DB::table('ai_requests')->where('id',$second->request_id)->value('payload_encrypted')),true);
        $this->assertEquals(75,$input['context']['context']['previous_quality_feedback']['score']);
        $this->assertSame($report['title'],$input['context']['context']['previous_report_candidate']['title']);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($second->request_id);
        $done = DB::table('ai_editorial_drafts')->find($id);
        $this->assertSame('pending_review',$done->status);
        $this->assertEquals(85,json_decode($done->trend_quality,true)['score']);
        $this->assertSame(2,$searches);
        $this->assertSame(2,$writes);
        $this->assertDatabaseCount('ai_editorial_drafts',1);
        $this->assertSame($existingArticles, DB::table('trend_articles')->orderBy('id')->pluck('id')->all());
    }

    public function test_private_low_quality_report_cannot_be_approved_or_clear_hold_by_editing(): void
    {
        $existingArticles = DB::table('trend_articles')->orderBy('id')->pluck('id')->all();
        $this->configure(['quality_enabled'=>true,'quality_minimum'=>'80','cover_enabled'=>false]);
        $admin = User::factory()->create(['is_admin'=>true]);
        $urls = ['https://pmi.org/a','https://ilo.org/b'];
        $ids = [];
        foreach ($urls as $url) $ids[] = DB::table('trend_sources')->insertGetId(['canonical_url'=>$url,'publisher'=>parse_url($url,PHP_URL_HOST),'published_at'=>now(),'content_hash'=>hash('sha256',$url),'rights_status'=>'verified','verified_by'=>$admin->id,'excerpt_encrypted'=>\Illuminate\Support\Facades\Crypt::encryptString('Career evidence'),'created_at'=>now(),'updated_at'=>now()]);
        $content = ['title'=>'Career evidence','summary'=>'Two sources provide a limited signal.','body_markdown'=>'## Actions\nBuild relevant skills.','source_urls'=>$urls];
        $id = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:quality-hold','status'=>'pending_review','source_refs_json'=>json_encode($ids),'payload_encrypted'=>\Illuminate\Support\Facades\Crypt::encryptString(json_encode($content)),'trend_quality'=>json_encode(['score'=>75,'minimum'=>80]),'created_at'=>now(),'updated_at'=>now()]);
        $url = '/pmwayadmin/ai/editorial/'.$id;
        $this->actingAs($admin)->postJson($url.'/approve',['reason'=>'Reviewed evidence'])->assertStatus(422)->assertJsonPath('code','TREND_QUALITY_BELOW_MINIMUM');
        $content['summary'] = 'Revised summary, still limited evidence.';
        $this->patchJson($url,['content'=>$content,'reason'=>'Revised report summary'])->assertSuccessful();
        $this->assertEquals(75,json_decode(DB::table('ai_editorial_drafts')->where('id',$id)->value('trend_quality'),true)['score']);
        $this->postJson($url.'/approve',['reason'=>'Reviewed revised report'])->assertStatus(422)->assertJsonPath('code','TREND_QUALITY_BELOW_MINIMUM');
        $this->assertSame($existingArticles, DB::table('trend_articles')->orderBy('id')->pluck('id')->all());
    }

}
