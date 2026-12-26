<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiExecutionService;
use App\Domain\AI\Services\AiProviderRegistry;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class DynamicAiProviderTest extends TestCase
{
    use RefreshDatabase;

    public function test_future_configured_provider_can_be_connected_without_a_new_adapter_class(): void
    {
        config()->set('pm-ai-providers.compatible.future_test', ['label'=>'Future Test', 'endpoint'=>'https://api.example.com/v1/chat/completions']);
        // Daily Challenge ai_features rows come only from this seeder, not migrations.
        $this->seed(DailyChallengeAiSeeder::class);
        Queue::fake();
        config()->set(['pm-ai.enabled'=>true, 'pm-ai.editorial_enabled'=>true, 'pm-ai.daily_challenge_skip_generation_moderation'=>false, 'pm-ai.global_daily_budget_usd'=>10, 'pm-ai.editorial_budget_usd'=>5]);
        $admin = User::factory()->create(['is_admin'=>true, 'status'=>'active', 'email_verified_at'=>now()]);
        $this->actingAs($admin);
        $base = '/pmwayadmin/ai/workspace';
        $this->postJson($base.'/providers', ['name'=>'Future Test','adapter'=>'future_test','status'=>'Active'])->assertOk();
        $provider = DB::table('ai_workspace_providers')->where('adapter','future_test')->value('id');
        $this->assertDatabaseHas('ai_workspace_slots',['slot'=>'future_test_api_key']);
        $model = 'vendor/new-model:free';
        $this->postJson($base.'/models', ['name'=>'Future model','code'=>$model,'provider'=>'future_test','capability'=>'Text generation','enabled'=>true,'availability'=>'Active'])->assertOk();
        $this->assertDatabaseHas('ai_workspace_models',['code'=>$model,'provider_adapter'=>'future_test']);
        DB::table('ai_model_prices')->insert(['model'=>$model,'effective_from'=>now()->subDay(),'input_usd_per_m'=>0,'cached_input_usd_per_m'=>0,'output_usd_per_m'=>0,'created_at'=>now(),'updated_at'=>now()]);
        Http::preventStrayRequests();
        $daily = ['title'=>'Test', 'summary'=>'Test', 'situation'=>'Test', 'known_facts'=>['One','Two'],
            'topics'=>['Schedule'], 'difficulty'=>'Moderate', 'focus'=>'Test', 'learner_prompt'=>'Test',
            'rubric_criteria'=>[['key'=>'a','description'=>'Test','max_points'=>5], ['key'=>'b','description'=>'Test','max_points'=>5]]];
        Http::fake(['https://api.example.com/v1/chat/completions'=>function ($request) use ($model, $daily) {
            $payload = $request['response_format']['type'] === 'json_schema' ? ['ok'=>true]
                : (str_contains($request['messages'][0]['content'], '"rubric_criteria"') ? $daily : ['allowed'=>true]);
            return Http::response(['id'=>'test','model'=>$model,'choices'=>[['finish_reason'=>'stop','message'=>['content'=>json_encode($payload, JSON_THROW_ON_ERROR)]]], 'usage'=>['prompt_tokens'=>10,'completion_tokens'=>200,'completion_tokens_details'=>['reasoning_tokens'=>180]]]);
        }]);
        $setup = $this->postJson($base.'/connect',['name'=>'Synthetic future key','provider_id'=>$provider,'secret'=>'synthetic-key-for-test-only','modules'=>['daily'],'selected_model'=>$model])->assertOk()->assertJsonCount(1,'tests');
        $token = $setup->json('token');
        $this->postJson($base.'/connect/'.$token.'/test/0')->assertOk()->assertJsonPath('code','OPERATION_VERIFIED');
        $this->postJson($base.'/connect/'.$token.'/finish')->assertOk();
        $credential = DB::table('ai_workspace_credentials')->where('provider_id',$provider)->first();
        foreach (['scenario_generate','daily_challenge_review'] as $feature) {
            $this->assertDatabaseHas('ai_features',['code'=>$feature,'model'=>$model]);
            $this->assertDatabaseHas('ai_workspace_feature_routes',['feature_code'=>$feature,'primary_credential_id'=>$credential->id]);
        }
        $this->assertSame('future_test',AiFeatureRouting::providerForModel($model));
        $this->assertFalse(AiFeatureRouting::supportsAdapter('resume_extract','future_test'));
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request->url() === 'https://api.example.com/v1/chat/completions' && $request->hasHeader('Authorization','Bearer synthetic-key-for-test-only') && $request['response_format']['type']==='json_schema');

        // A deployment operator changes only this model's profile; the existing key and routes remain assigned.
        config()->set('pm-ai-providers.compatible.future_test.models', [$model=>['output_format'=>'json_object','diagnostic_output_tokens'=>2048,'safety_output_tokens'=>1536]]);
        DB::table('ai_features')->where('code', 'scenario_generate')->update(['enabled'=>true]);
        $diagnostic = '/pmwayadmin/ai/feature-connection/daily-challenge';
        // The app now executes diagnostics inline after commit (no queue); hold that call to inspect the open reservation first.
        $held = new class { public array $ids = []; public function execute(int $id): void { $this->ids[] = $id; } public function fail(int $id, string $code): void {} };
        $this->instance(AiExecutionService::class, $held);
        $receipt = $this->postJson($diagnostic)->assertOk()->assertJsonPath('pending', true)->json();
        $this->app->forgetInstance(AiExecutionService::class);
        $request = DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->first();
        $this->assertSame([$request->id], $held->ids);
        $snapshot = json_decode($request->routing_snapshot, true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame(1536, $snapshot[0]['safety_output_tokens']);
        $this->assertSame(AiProviderRegistry::chatFingerprint('future_test', $model), $snapshot[0]['capability_fingerprint']);
        $this->assertSame(2048, (int) $request->max_output_tokens);
        $this->assertDatabaseHas('ai_request_budget_allocations', ['request_id'=>$request->id,'finalized'=>false]);
        app(AiExecutionService::class)->execute($request->id);
        $this->getJson($diagnostic.'/'.$receipt['request_id'])->assertOk()->assertJsonPath('connected', true);
        $this->assertDatabaseHas('ai_requests', ['id'=>$request->id,'status'=>'completed','input_tokens'=>30,'output_tokens'=>600]);
        $this->assertDatabaseHas('ai_request_budget_allocations', ['request_id'=>$request->id,'finalized'=>true]);
        Http::assertSentCount(4);
        Http::assertSent(fn ($request) => $request['response_format']['type']==='json_object' && $request['max_tokens']===1536);
        Http::assertSent(fn ($request) => $request['response_format']['type']==='json_object' && $request['max_tokens']===2048);
        $this->assertDatabaseCount('ai_editorial_drafts', 0);

    }

    public function test_unknown_provider_and_cross_provider_model_registration_are_rejected(): void
    {
        $this->actingAs(User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]));
        $this->postJson('/pmwayadmin/ai/workspace/providers',['name'=>'Unknown','adapter'=>'unknown_transport','status'=>'Active'])->assertUnprocessable();
        $this->postJson('/pmwayadmin/ai/workspace/models',['name'=>'Wrong provider','code'=>'gpt-6-luna','provider'=>'openrouter','capability'=>'Text generation','enabled'=>true])->assertUnprocessable();
        $this->assertFalse(AiProviderRegistry::validModel('unknown_transport','unknown/model'));
    }
}
