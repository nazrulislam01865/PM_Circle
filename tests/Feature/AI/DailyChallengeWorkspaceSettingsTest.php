<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Services\AiExecutionService;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DailyChallengeWorkspaceSettingsTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/ai/daily-challenge/workspace';
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-11-30 07:00:00', 'Asia/Dhaka'));
        Queue::fake();
        Http::preventStrayRequests();
        config()->set('pm-ai.enabled', true);
        config()->set('pm-ai.editorial_enabled', true);
        config()->set('pm-ai.daily_challenge_api_key', 'synthetic-default-daily-key');

        config()->set('pm-ai.global_daily_budget_usd', 5);
        config()->set('pm-ai.editorial_budget_usd', 1);
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        $this->seed(DailyChallengeAiSeeder::class);
        $this->admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($this->admin);
    }

    public function test_answer_review_settings_are_saved_separately_from_generation(): void
    {
        DB::table('daily_challenge_settings')->where('id', 1)->update(['enabled'=>false, 'auto_publish'=>false, 'auto_review'=>false]);
        DB::table('ai_features')->where('code','daily_challenge_review')->update(['enabled'=>false]);
        $this->put(self::BASE.'/settings', ['tab'=>'review','auto_review'=>true,'max_reviews_per_user_daily'=>7])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('daily_challenge_settings', ['id'=>1,'enabled'=>false,'auto_publish'=>false,'auto_review'=>true,'max_reviews_per_user_daily'=>7]);
        $this->assertDatabaseHas('ai_features', ['code'=>'daily_challenge_review','enabled'=>true]);
        $this->get(self::BASE.'?section=setup&tab=ai')->assertInertia(fn (Assert $page) => $page
            ->component('admin/DailyChallenge')->has('connection')->has('reviewConnection'));
    }

    public function test_daily_models_are_independently_configurable_and_survive_reseeding(): void
    {
        $url = '/pmwayadmin/ai/workspace/connection/scenario_generate';
        $reviewUrl = '/pmwayadmin/ai/workspace/connection/daily_challenge_review';
        $newModel = 'gpt-6-luna';
        $this->postJson('/pmwayadmin/ai/workspace/models', [
            'name' => 'GPT-6 Luna', 'code' => $newModel, 'provider' => 'openai',
            'capability' => 'Text generation', 'enabled' => true, 'availability' => 'Active',
        ])->assertOk();
        $change = ['credential_id' => null, 'expected' => 'default',
            'primary_model' => $newModel, 'expected_model' => 'gpt-5-nano'];
        $this->assertContains($newModel, $this->getJson($url)->assertOk()->json('unpriced_models'));
        $this->assertNotContains($newModel, $this->getJson($url)->assertOk()->json('models'));
        $this->putJson($url, $change)->assertUnprocessable();
        $this->postJson('/pmwayadmin/ai/model-prices', [
            'model' => $newModel, 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0.1,
            'output_usd_per_m' => 2, 'reason' => 'Synthetic regression test pricing',
        ])->assertCreated();
        $this->assertContains($newModel, $this->getJson($url)->assertOk()->json('models'));
        $this->assertNotContains($newModel, $this->getJson($url)->assertOk()->json('unpriced_models'));
        $this->assertContains('gpt-5-nano', $this->getJson($url)->assertOk()->json('models'));
        $this->putJson($url, $change)->assertOk();
        $this->getJson($url)->assertOk()->assertJsonPath('model', $newModel);
        $this->getJson($reviewUrl)->assertOk()->assertJsonPath('model', 'gpt-5-nano');
        $this->putJson($url, $change)->assertConflict();
        $this->seed(DailyChallengeAiSeeder::class);
        $this->assertDatabaseHas('ai_features', ['code' => 'scenario_generate', 'model' => $newModel]);
        $this->assertDatabaseHas('ai_features', ['code' => 'daily_challenge_review', 'model' => 'gpt-5-nano', 'credit_tariff' => 0]);
        $this->putJson($reviewUrl, $change)->assertOk();
        $this->assertDatabaseHas('ai_features', ['code' => 'daily_challenge_review', 'model' => $newModel, 'credit_tariff' => 0, 'min_plan' => 'free']);
        $this->putJson($url, [...$change, 'expected_model' => $newModel, 'primary_model' => 'gpt-image-1'])->assertUnprocessable();
        $this->putJson($url, [...$change, 'expected_model' => $newModel, 'primary_model' => 'gemini-2.5-flash'])->assertUnprocessable();
    }

    private function assignCredential(string $operation): int
    {
        $provider = DB::table('ai_workspace_providers')->insertGetId([
            'name' => 'Editorial OpenAI profile', 'adapter' => 'openai', 'status' => 'Active', 'is_default' => false,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $credential = DB::table('ai_workspace_credentials')->insertGetId([
            'slot' => 'api_key', 'provider_id' => $provider, 'name' => 'Editorial generation key', 'suffix' => 'key1',
            'secret_encrypted' => Crypt::encryptString('synthetic-workspace-key1'), 'enabled' => true,
            'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->putJson('/pmwayadmin/ai/workspace/connection/'.$operation, [
            'credential_id' => $credential, 'expected' => 'default', 'primary_model' => 'gpt-5-nano', 'expected_model' => 'gpt-5-nano',
        ])->assertOk();
        return $credential;
    }

    public function test_workspace_settings_reach_the_real_provider_request_and_test_stays_unpublished(): void
    {
        $credential = $this->assignCredential('scenario_generate');
        $this->withoutVite()->get(self::BASE.'?section=setup&tab=ai')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('admin/DailyChallenge')
                ->where('connection.provider_name', 'Editorial OpenAI profile')
                ->where('connection.model', 'gpt-5-nano')
                ->where('connection.credential_name', 'Editorial generation key'))
            ->assertDontSee('synthetic-workspace-key1');

        $this->put(self::BASE.'/settings', ['tab'=>'schedule','enabled'=>true,'auto_publish'=>false,'frequency'=>'weekdays',
            'generate_time'=>'06:00','publish_time'=>'09:00','expiry_hours'=>24])->assertSessionHasNoErrors();
        $this->put(self::BASE.'/settings', ['tab'=>'content','topics'=>"Procurement\nprocurement",'cooldown'=>7,'similarity'=>85,
            'beginner'=>0,'intermediate'=>0,'advanced'=>100,'tone'=>'Use concise English.','guidance'=>'Use fictional suppliers.'])->assertSessionHasNoErrors();
        $template = array_intersect_key(WorkspaceRules::defaults(), array_flip(['tags','title','situation','question','takeaway','facts','tag_instruction','criteria']));
        $template['tags'] = 'Planning, planning, Negotiation';
        $template['title'] = 'Mention the supplier decision in the title.';
        $template['question'] = 'Ask the reader to choose a negotiation approach.';
        $this->put(self::BASE.'/settings', ['tab'=>'template', ...$template])->assertSessionHasNoErrors();
        $this->put(self::BASE.'/settings', ['tab'=>'ai','timeout'=>30,'retries'=>1,'fallback'=>'backup','notify'=>'Disabled',
            'auto_review'=>false,'max_reviews_per_user_daily'=>3])->assertSessionHasNoErrors();

        $this->post(self::BASE.'/drafts', ['mode'=>'test','key'=>(string) Str::uuid()])->assertSessionHasNoErrors();
        $draft = DB::table('ai_editorial_drafts')->where('slot_key','like','daily-test:%')->first();
        $this->assertNotNull($draft);
        $request = DB::table('ai_requests')->find($draft->request_id);
        $brief = json_decode(Crypt::decryptString($request->payload_encrypted), true)['context']['context']['editorial_brief'];
        $this->assertSame('Procurement', $brief['primary_topic']);
        $this->assertSame('Advanced', $brief['difficulty']);
        $this->assertSame('Planning, Negotiation', $brief['workspace_template']['tags']);
        $this->assertSame($template['title'], $brief['workspace_template']['title']);
        $this->assertSame('Use concise English.', $brief['workspace_template']['tone']);
        $this->assertSame(30, $brief['timeout_seconds']);
        $this->assertSame($credential, json_decode($request->routing_snapshot, true)[0]['id']);

        $output = ['title'=>'Supplier negotiation','summary'=>'Compare options.','situation'=>'A supplier faces a delay.',
            'known_facts'=>['A deadline exists','Negotiation is possible'],'topics'=>['planning','Not approved','Negotiation'],
            'difficulty'=>'Beginner','focus'=>'Other','learner_prompt'=>'Which negotiation approach would you choose?',
            'rubric_criteria'=>\Tests\Support\AiResponsesFixture::rubric(), 'template_issues'=>[]];
        Http::fake(function ($http) use ($output) {
            $properties = $http['text']['format']['schema']['properties'];
            $result = isset($properties['allowed']) ? ['allowed'=>true] : $output;
            if (isset($properties['template_compliant'])) { $result['template_compliant'] = false; $result['template_issues'] = ['TOPIC_MISMATCH']; }
            return Http::response(['id'=>'synthetic-workspace-response','status'=>'completed','output'=>[['content'=>[['type'=>'output_text','text'=>json_encode($result)]]]],'usage'=>['input_tokens'=>100,'output_tokens'=>100]]);
        });
        app(AiExecutionService::class)->execute($request->id);
        $this->assertDatabaseHas('ai_requests', ['id'=>$request->id,'status'=>'completed','error_code'=>'TOPIC_MISMATCH','credential_ref'=>'credential:'.$credential]);
        $diagnostics = json_decode(DB::table('ai_requests')->where('id', $request->id)->value('generation_diagnostics'), true);
        $this->assertSame('validation', $diagnostics['stage']);
        $this->assertContains('TOPIC_MISMATCH', $diagnostics['issues']);
        $this->assertContains('INVALID_TAGS', $diagnostics['issues']);
        $retry = DB::table('ai_editorial_drafts')->find($draft->id);
        $this->assertSame('queued', $retry->status);
        $this->assertSame(2, (int) $retry->generation_attempts);
        $this->assertNotEquals($request->id, $retry->request_id);
        $retryPayload = json_decode(Crypt::decryptString(DB::table('ai_requests')->find($retry->request_id)->payload_encrypted), true);
        $this->assertSame($brief, $retryPayload['context']['context']['editorial_brief']);
        $this->assertStringContainsString('Corrective generation', $retryPayload['instructions']);
        $this->assertContains('INVALID_TAGS', $retryPayload['context']['context']['corrective_generation']['issues']);
        $retryAt = DB::table('ai_requests')->where('id', $retry->request_id)->value('retry_at');
        $this->assertNotNull($retryAt);
        $callsBeforeRetry = Http::recorded()->count();
        app(AiExecutionService::class)->execute($retry->request_id);
        $this->assertDatabaseHas('ai_requests', ['id' => $retry->request_id, 'status' => 'queued']);
        Http::assertSentCount($callsBeforeRetry);
        $this->travelTo(Carbon::parse($retryAt, 'UTC')->addSecond());
        app(AiExecutionService::class)->execute($retry->request_id);
        $this->assertDatabaseHas('ai_requests',['id'=>$retry->request_id,'status'=>'completed','error_code'=>'TOPIC_MISMATCH:GENERATION_RETRY_EXHAUSTED']);
        $this->assertDatabaseCount('ai_requests', 2);
        $this->assertFalse(DB::table('ai_request_budget_allocations')->whereIn('request_id',[$request->id,$retry->request_id])->where('finalized',false)->exists());
        $this->assertDatabaseHas('ai_editorial_drafts', ['id'=>$draft->id,'status'=>'pending_review','publication_at'=>null]);
        $saved = json_decode(Crypt::decryptString(DB::table('ai_editorial_drafts')->where('id',$draft->id)->value('payload_encrypted')), true);
        $this->assertSame(['Planning','Negotiation'], $saved['topics']);
        $this->assertSame('Beginner', $saved['difficulty']);
        $this->assertSame('Other', $saved['focus']);
        $this->assertArrayNotHasKey('template_issues', $saved);
        Http::assertSent(fn ($http) => str_ends_with($http->url(), '/responses')
            && $http->hasHeader('Authorization', 'Bearer synthetic-workspace-key1')
            && str_contains($http['instructions'], $template['question'])
            && $http['text']['verbosity'] === 'medium');
        Http::assertSent(fn ($http) => isset($http['text']['format']['schema']['properties']['template_compliant'])
            && str_contains($http['input'][0]['content'], $template['question']));
        Http::assertSent(fn ($http) => str_contains($http['instructions'], 'Stage: input')
            && isset(json_decode($http['input'][0]['content'], true)['editorial_context']['administrator_editorial_brief']['workspace_template'])
            && str_contains($http['instructions'], 'administrator-configured fictional professional challenge'));
        Http::assertSentCount(6);
        $this->assertDatabaseCount('scenarios', 0);

        // Private test drafts reserve their topic too. The same-day schedule must
        // fail without creating a request or contacting the provider.
        try {
            app(AiEditorialService::class)->queueScenarioSlot('2026-11-30');
            $this->fail('A reserved topic must not be reused within the cooldown.');
        } catch (\App\Domain\AI\Support\AiFailure $failure) {
            $this->assertSame('TOPIC_COOLDOWN', $failure->safeCode);
        }
        $this->assertDatabaseCount('ai_requests', 2);
        $this->assertDatabaseMissing('ai_editorial_drafts', ['slot_key' => 'daily-scenario:2026-11-30']);
        Http::assertSentCount(6);

        // An eligible weekday outside the seven-day cooldown receives the same
        // saved rules, rather than a separate prompt.
        $slot = app(AiEditorialService::class)->queueScenarioSlot('2026-12-14');
        $scheduled = DB::table('ai_editorial_drafts')->find($slot['draft_id']);
        $payload = json_decode(Crypt::decryptString(DB::table('ai_requests')->find($scheduled->request_id)->payload_encrypted), true);
        $this->assertSame($brief, $payload['context']['context']['editorial_brief']);
        $this->assertSame('09:00', Carbon::parse($scheduled->publication_at, 'UTC')->setTimezone('Asia/Dhaka')->format('H:i'));
    }

    public function test_batch_is_bounded_idempotent_and_never_consumes_a_publication_slot(): void
    {
        $this->assignCredential('scenario_generate');
        $this->put(self::BASE.'/settings', ['tab'=>'content','topics'=>"Procurement\nRisk management\nTeam leadership",'cooldown'=>7,'similarity'=>85,
            'beginner'=>100,'intermediate'=>0,'advanced'=>0,'tone'=>'Concise English.','guidance'=>'Fictional workplaces.'])->assertSessionHasNoErrors();
        $key = (string) Str::uuid();
        $this->post(self::BASE.'/drafts', ['mode'=>'test','key'=>$key,'count'=>3])->assertSessionHasNoErrors();
        $this->post(self::BASE.'/drafts', ['mode'=>'test','key'=>$key,'count'=>3])->assertSessionHasNoErrors();
        $drafts = DB::table('ai_editorial_drafts')->where('slot_key','like','daily-test:'.$key.':%')->orderBy('id')->get();
        $this->assertCount(3, $drafts);
        $topics = [];
        foreach ($drafts as $index => $draft) {
            $this->assertNull($draft->publication_at);
            $request = DB::table('ai_requests')->find($draft->request_id);
            $this->assertSame(3, (int) $request->schema_version);
            $payload = json_decode(Crypt::decryptString($request->payload_encrypted), true);
            $topics[] = $payload['context']['context']['editorial_brief']['primary_topic'];
            $this->assertSame($index + 1, $payload['context']['context']['test_sample']['number']);
            $this->assertGreaterThanOrEqual(3000, $request->max_output_tokens);
        }
        $this->assertCount(3, array_unique($topics));
        $this->assertDatabaseCount('ai_requests', 3);
        $this->assertDatabaseCount('scenarios', 0);
        $this->postJson(self::BASE.'/drafts', ['mode'=>'test','key'=>(string) Str::uuid(),'count'=>6])->assertUnprocessable();
        $this->postJson(self::BASE.'/drafts', ['mode'=>'test','key'=>(string) Str::uuid(),'count'=>0])->assertUnprocessable();
        $this->assertDatabaseCount('ai_requests', 3);
        // An incomplete generation cannot be released even if its draft status is approved.
        $id = $drafts[0]->id;
        DB::table('ai_editorial_drafts')->where('id',$id)->update(['status'=>'approved','reviewed_by'=>$this->admin->id,'payload_encrypted'=>Crypt::encryptString('{}')]);
        $this->post(self::BASE.'/drafts/'.$id.'/assign', ['date'=>'2026-12-01'])->assertSessionHasErrors('date');
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($id));
        $this->assertDatabaseCount('scenarios', 0);
    }

    public function test_json_generation_receipt_is_idempotent_and_failed_test_remains_visible(): void
    {
        $this->assignCredential('scenario_generate');
        $this->put(self::BASE.'/settings', ['tab'=>'content','topics'=>"Procurement",'cooldown'=>7,'similarity'=>85,
            'beginner'=>100,'intermediate'=>0,'advanced'=>0,'tone'=>'Concise English.','guidance'=>'Fictional workplaces.'])->assertSessionHasNoErrors();
        $payload = ['mode'=>'test', 'key'=>(string) Str::uuid(), 'count'=>1];
        $receipt = $this->postJson(self::BASE.'/drafts', $payload)->assertStatus(202)
            ->assertJsonStructure(['draft_id','message','redirect_url']);
        $id = $receipt->json('draft_id');
        $this->postJson(self::BASE.'/drafts', $payload)->assertStatus(202)->assertJsonPath('draft_id', $id);
        $this->assertDatabaseCount('ai_editorial_drafts', 1);
        $this->assertDatabaseCount('ai_requests', 1);
        $draft = DB::table('ai_editorial_drafts')->find($id);
        DB::table('ai_requests')->where('id', $draft->request_id)->update(['status'=>'failed','error_code'=>'PROVIDER_RATE_LIMITED','completed_at'=>now()]);
        DB::table('ai_editorial_drafts')->where('id', $id)->update(['status'=>'failed']);
        $this->get(self::BASE.'?section=challenges&list=drafts&status=test')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('drafts.data.0.id', $id)->where('drafts.data.0.status', 'failed'));
        $this->get(self::BASE.'?section=challenges&list=drafts&status=all')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('drafts.data', 0));
        $this->get(self::BASE.'?section=challenges&list=failed')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('drafts.data.0.id', $id));
    }

    public function test_budget_rejection_rolls_back_entire_test_batch(): void
    {
        $this->assignCredential('scenario_generate');
        config()->set('pm-ai.editorial_budget_usd', 0);
        DB::table('ai_workspace_limits')->where('scope','editorial_budget_usd')->update(['daily_usd'=>0]);
        app(\App\Domain\AI\Services\AiRuntimeSettings::class)->forget();
        $this->post(self::BASE.'/drafts', ['mode'=>'test','key'=>(string) Str::uuid(),'count'=>5])->assertSessionHasErrors('action');
        $this->assertDatabaseCount('ai_editorial_drafts', 0);
        $this->assertDatabaseCount('ai_requests', 0);
    }

    public function test_similarity_correction_keeps_screened_candidate_when_next_input_is_rejected(): void
    {
        $this->assignCredential('scenario_generate');
        DB::table('daily_challenge_settings')->where('id',1)->update([
            'enabled'=>true,'auto_publish'=>true,'generate_time'=>'06:00','publish_time'=>'08:00',
            'workspace_rules'=>json_encode(array_replace(WorkspaceRules::defaults(), [
                'topics'=>'Procurement','beginner'=>100,'intermediate'=>0,'advanced'=>0,'cover_enabled'=>false,
                'cooldown'=>0,'similarity'=>75,'retries'=>2,
            ])),
        ]);
        DB::table('scenarios')->insert([
            'slug'=>'earlier-supplier-case','title'=>'Supplier delay','summary'=>'Earlier learning.',
            'situation'=>'A supplier faces a delay.','known_facts'=>json_encode(['Deadline exists']),
            'topics'=>json_encode(['Planning']),'focus'=>'Procurement','status'=>'closed',
            'daily_slot'=>'2026-11-29','published_at'=>now()->subDay(),'created_at'=>now(),'updated_at'=>now(),
        ]);
        $slot = app(AiEditorialService::class)->queueScenarioSlot('2026-11-30');
        $draft = DB::table('ai_editorial_drafts')->find($slot['draft_id']);
        $output = ['title'=>'Supplier delay','summary'=>'Consider alternative suppliers before making a decision.',
            'situation'=>'A supplier faces a delay.','known_facts'=>['A deadline exists','Negotiation is possible'],
            'topics'=>['Planning','Risk'],'difficulty'=>'Beginner','focus'=>'Procurement','learner_prompt'=>'Which approach would you choose?',
            'rubric_criteria'=>\Tests\Support\AiResponsesFixture::rubric(),'template_issues'=>[]];
        Http::fake(function ($http) use ($output) {
            $properties = $http['text']['format']['schema']['properties'];
            $result = isset($properties['allowed']) ? ['allowed'=>true] : $output;
            if (isset($properties['template_compliant'])) { $result['template_compliant'] = true; $result['template_issues'] = []; }
            // Only the corrective attempt is rejected at input. Its generation must never run.
            if (isset($properties['allowed']) && ! isset($properties['template_compliant'])
                && str_contains($http['input'][0]['content'], 'SIMILARITY_VIOLATION')) $result = ['allowed'=>false];
            return Http::response(['id'=>'synthetic-similarity','status'=>'completed','output'=>[['content'=>[['type'=>'output_text','text'=>json_encode($result)]]]],'usage'=>['input_tokens'=>100,'output_tokens'=>100]]);
        });
        app(AiExecutionService::class)->execute($draft->request_id);
        $first = DB::table('ai_requests')->find($draft->request_id);
        $this->assertSame('SIMILARITY_VIOLATION', $first->error_code);
        $this->assertContains('SIMILARITY_VIOLATION', json_decode($first->generation_diagnostics, true)['issues']);
        $retry = DB::table('ai_editorial_drafts')->find($draft->id);
        $this->assertSame('queued', $retry->status);
        $this->assertSame(2, (int) $retry->generation_attempts);
        $retryAt = DB::table('ai_requests')->where('id', $retry->request_id)->value('retry_at');
        $this->assertNotNull($retryAt);
        $callsBeforeRetry = Http::recorded()->count();
        app(AiExecutionService::class)->execute($retry->request_id);
        $this->assertDatabaseHas('ai_requests', ['id' => $retry->request_id, 'status' => 'queued']);
        Http::assertSentCount($callsBeforeRetry);
        $this->travelTo(Carbon::parse($retryAt, 'UTC')->addSecond());
        app(AiExecutionService::class)->execute($retry->request_id);
        $last = DB::table('ai_requests')->find($retry->request_id);
        $this->assertSame('CONTENT_REJECTED', $last->error_code);
        $this->assertSame('input', json_decode($last->generation_diagnostics, true)['stage']);
        $saved = DB::table('ai_editorial_drafts')->find($draft->id);
        $this->assertSame('pending_review', $saved->status);
        $this->assertSame((int) $first->id, (int) $saved->request_id);
        $this->assertNotNull($saved->payload_encrypted);
        $this->assertDatabaseCount('ai_requests', 2);
        $this->assertFalse(DB::table('ai_request_budget_allocations')->whereIn('request_id',[$first->id,$last->id])->where('finalized',false)->exists());
        Http::assertSentCount(4);
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($draft->id));
        $this->assertDatabaseCount('scenarios', 1);
    }

    public function test_scheduled_template_change_requires_editor_review(): void
    {
        $this->assignCredential('scenario_generate');
        DB::table('daily_challenge_settings')->where('id',1)->update(['enabled'=>true,'auto_publish'=>true,'generate_time'=>'06:00','publish_time'=>'08:00',
            'workspace_rules'=>json_encode(array_replace(WorkspaceRules::defaults(), ['topics'=>'Procurement','beginner'=>100,'intermediate'=>0,'advanced'=>0,'cover_enabled'=>false]))]);
        $slot = app(AiEditorialService::class)->queueScenarioSlot('2026-11-30');
        $draft = DB::table('ai_editorial_drafts')->find($slot['draft_id']);
        $output = ['title'=>'Supplier delay','summary'=>'Compare options.','situation'=>'A supplier faces a delay.',
            'known_facts'=>['A deadline exists','Negotiation is possible'],'topics'=>['Planning','Risk'],
            'difficulty'=>'Beginner','focus'=>'Procurement','learner_prompt'=>'Which approach would you choose?',
            'rubric_criteria'=>\Tests\Support\AiResponsesFixture::rubric(),'template_issues'=>[]];
        Http::fake(function ($http) use ($output) {
            $properties = $http['text']['format']['schema']['properties'];
            $result = isset($properties['allowed']) ? ['allowed'=>true] : $output;
            if (isset($properties['template_compliant'])) { $result['template_compliant'] = true; $result['template_issues'] = []; }
            return Http::response(['id'=>'synthetic-template-verified','status'=>'completed','output'=>[['content'=>[['type'=>'output_text','text'=>json_encode($result)]]]],'usage'=>['input_tokens'=>100,'output_tokens'=>100]]);
        });
        app(AiExecutionService::class)->execute($draft->request_id);
        $this->assertDatabaseHas('ai_editorial_drafts', ['id'=>$draft->id,'status'=>'scheduled']);
        $this->assertDatabaseHas('ai_requests', ['id'=>$draft->request_id,'status'=>'completed','error_code'=>null]);
        $rules = WorkspaceRules::get(DB::table('daily_challenge_settings')->find(1));
        $rules['question'] = 'Use a completely different decision question.';
        DB::table('daily_challenge_settings')->where('id',1)->update(['workspace_rules'=>json_encode($rules)]);
        $this->travelTo(Carbon::parse('2026-11-30 09:00:00','Asia/Dhaka'));
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($draft->id));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$draft->id,'status'=>'pending_review']);
        $this->assertDatabaseCount('scenarios',0);
    }

    public function test_unchanged_scheduled_template_publishes_automatically(): void
    {
        $this->assignCredential('scenario_generate');
        DB::table('daily_challenge_settings')->where('id',1)->update(['enabled'=>true,'auto_publish'=>true,'generate_time'=>'06:00','publish_time'=>'08:00',
            'workspace_rules'=>json_encode(array_replace(WorkspaceRules::defaults(), ['topics'=>'Procurement','beginner'=>100,'intermediate'=>0,'advanced'=>0,'cover_enabled'=>false]))]);
        $slot = app(AiEditorialService::class)->queueScenarioSlot('2026-11-30');
        $draft = DB::table('ai_editorial_drafts')->find($slot['draft_id']);
        $output = ['title'=>'Supplier delay','summary'=>'Compare options.','situation'=>'A supplier faces a delay.',
            'known_facts'=>['A deadline exists','Negotiation is possible'],'topics'=>['Planning','Risk'],
            'difficulty'=>'Beginner','focus'=>'Procurement','learner_prompt'=>'Which approach would you choose?',
            'rubric_criteria'=>\Tests\Support\AiResponsesFixture::rubric(),'template_issues'=>[]];
        Http::fake(function ($http) use ($output) {
            $properties = $http['text']['format']['schema']['properties'];
            $result = isset($properties['allowed']) ? ['allowed'=>true] : $output;
            if (isset($properties['template_compliant'])) { $result['template_compliant'] = true; $result['template_issues'] = []; }
            return Http::response(['id'=>'synthetic-template-verified','status'=>'completed','output'=>[['content'=>[['type'=>'output_text','text'=>json_encode($result)]]]],'usage'=>['input_tokens'=>100,'output_tokens'=>100]]);
        });
        app(AiExecutionService::class)->execute($draft->request_id);
        $this->assertDatabaseHas('ai_editorial_drafts', ['id'=>$draft->id,'status'=>'scheduled']);
        $this->assertDatabaseHas('ai_requests', ['id'=>$draft->request_id,'status'=>'completed','error_code'=>null]);
        $this->travelTo(Carbon::parse('2026-11-30 09:00:00','Asia/Dhaka'));
        $scenarioId = app(AiEditorialService::class)->publishAutomatedScenario($draft->id);
        $this->assertNotNull($scenarioId);
        $this->assertDatabaseHas('ai_editorial_drafts', ['id'=>$draft->id,'status'=>'published']);
        $this->assertDatabaseHas('scenarios', ['id'=>$scenarioId,'daily_slot'=>'2026-11-30','status'=>'published']);
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($draft->id));
        $this->assertDatabaseCount('scenarios',1);
    }

    public function test_content_rules_accept_six_thousand_characters_per_field(): void
    {
        // Distinct list entries keep the existing 80-character per-item rule intact.
        $topics = array_map(fn (int $i) => str_pad('Topic '.$i, $i === 1 ? 80 : 79, 'x'), range(1, 75));
        $keywords = array_map(fn (int $i) => str_pad('Keyword '.$i, $i <= 2 ? 79 : 78, 'x'), range(1, 75));
        $content = ['tab' => 'content', 'topics' => implode("\n", $topics), 'keywords' => implode(', ', $keywords),
            'cooldown' => 7, 'similarity' => 85, 'beginner' => 30, 'intermediate' => 50, 'advanced' => 20,
            'tone' => str_repeat('a', 6000), 'guidance' => str_repeat('b', 6000)];
        $fields = ['topics', 'keywords', 'tone', 'guidance'];
        foreach ($fields as $field) {
            $this->assertSame(6000, mb_strlen($content[$field]));
        }
        $this->put(self::BASE.'/settings', $content)->assertSessionHasNoErrors();
        $saved = WorkspaceRules::get(DB::table('daily_challenge_settings')->find(1));
        foreach ($fields as $field) {
            $this->assertSame($content[$field], $saved[$field]);
        }
        foreach ($fields as $field) {
            $this->put(self::BASE.'/settings', array_replace($content, [$field => $content[$field].'x']))
                ->assertSessionHasErrors($field);
        }
        $this->assertSame($saved, WorkspaceRules::get(DB::table('daily_challenge_settings')->find(1)));
    }

    public function test_generation_template_accepts_long_instructions_without_relaxing_tag_rules(): void
    {
        $fields = ['title', 'situation', 'question', 'takeaway', 'facts', 'tag_instruction', 'criteria'];
        $tags = implode(', ', array_map(fn (int $i) => str_pad('Tag '.$i, 80, 'x'), range(1, 40)));
        $template = ['tab' => 'template', 'tags' => $tags] + array_fill_keys($fields, str_repeat('a', 6000));
        $this->put(self::BASE.'/settings', $template)->assertSessionHasNoErrors();
        $saved = WorkspaceRules::get(DB::table('daily_challenge_settings')->find(1));
        foreach ([...$fields, 'tags'] as $field) {
            $this->assertSame($template[$field], $saved[$field]);
        }
        foreach ($fields as $field) {
            $this->put(self::BASE.'/settings', array_replace($template, [$field => str_repeat('a', 6001)]))
                ->assertSessionHasErrors($field);
        }
        $this->put(self::BASE.'/settings', array_replace($template, ['tags' => $tags.', Extra']))
            ->assertSessionHasErrors('tags');
        $this->assertSame($saved, WorkspaceRules::get(DB::table('daily_challenge_settings')->find(1)));
    }

    public function test_review_readiness_uses_review_assignment_not_generation_assignment(): void
    {
        config()->set('pm-ai.daily_challenge_api_key', null);
        $this->assignCredential('daily_challenge_review');
        $policy = app(DailyChallengeSettings::class);
        $this->assertFalse($policy->isReady());
        $this->assertTrue($policy->isReviewReady());
    }
    public function test_assessment_settings_are_saved_and_snapshotted_in_generation_brief(): void
    {
        $this->withoutVite();
        $rubric = [
            ['key'=>'analysis','description'=>'Identify the main constraints','max_points'=>5],
            ['key'=>'decision','description'=>'Explain a justified decision','max_points'=>5],
        ];
        $settings = ['tab'=>'assessment','criteria'=>'Use the saved assessment criteria.','fixed_rubric'=>$rubric];
        $invalid = $settings;
        $invalid['fixed_rubric'][0]['max_points'] = 4;
        $this->putJson(self::BASE.'/settings', $invalid)->assertUnprocessable();
        $this->put(self::BASE.'/settings', $settings)->assertSessionHasNoErrors();
        $this->assertSame($rubric, WorkspaceRules::get(app(DailyChallengeSettings::class)->get())['fixed_rubric']);
        $this->assertSame($rubric, app(\App\Domain\DailyChallenge\Services\DailyChallengeGenerationBrief::class)->forTests('2026-11-30', 1)[0]['workspace_template']['fixed_rubric']);
        $this->get(self::BASE.'?section=setup&tab=content')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('rules.fixed_rubric', $rubric));
        $this->put(self::BASE.'/settings', ['tab'=>'assessment','criteria'=>'Generate scenario-specific criteria.','fixed_rubric'=>[]])->assertSessionHasNoErrors();
        $this->assertSame([], WorkspaceRules::get(app(DailyChallengeSettings::class)->get())['fixed_rubric']);
    }

    public function test_manual_draft_queues_ai_from_entered_case_without_publishing(): void
    {
        $this->assignCredential('scenario_generate');
        $seed = ['title'=>'A supplier decision','focus'=>'Procurement','difficulty'=>'Beginner',
            'situation'=>'A supplier cannot deliver on time. The team must choose a workaround.',
            'learner_prompt'=>'What should the team do first?','summary'=>'Consider the constraints.'];
        $data = ['mode'=>'manual','key'=>(string) Str::uuid(),'content'=>$seed];
        $this->post(self::BASE.'/drafts', $data)->assertSessionHasNoErrors();
        $this->post(self::BASE.'/drafts', $data)->assertSessionHasNoErrors();
        $draft = DB::table('ai_editorial_drafts')->where('slot_key','daily-backup:'.$data['key'])->first();
        $this->assertNotNull($draft);
        $this->assertFalse((bool) $draft->created_by_ai);
        $this->assertSame('queued', $draft->status);
        $payload = json_decode(Crypt::decryptString(DB::table('ai_requests')->find($draft->request_id)->payload_encrypted),true);
        $this->assertSame($seed,$payload['context']['context']['editorial_brief']['manual_seed']);
        $this->assertSame('Procurement',$payload['context']['context']['editorial_brief']['primary_topic']);
        $this->assertDatabaseCount('ai_editorial_drafts',1);
        $this->assertDatabaseCount('scenarios',0);
    }

}
