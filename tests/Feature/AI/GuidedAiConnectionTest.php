<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class GuidedAiConnectionTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/admin/ai/workspace';
    private const SECRET = 'synthetic-guided-private-key';

    private function configure(): User
    {
        config()->set([
            'pm-ai.allowed_models' => ['gpt-5-nano'],
            'pm-ai.resume_extract_model' => 'your_model',
            'pm-ai.api_key' => 'existing-environment-key',
            'pm-ai.global_daily_budget_usd' => 10,
            'pm-ai.editorial_budget_usd' => 5,
        ]);
        foreach (['lesson_ai_assistant', 'pmp_explain', 'pmp_followup', 'resume_analyze', 'resume_rewrite', 'scenario_generate', 'daily_challenge_review'] as $code) {
            DB::table('ai_features')->updateOrInsert(['code' => $code], ['enabled' => false, 'model' => 'gpt-5-nano', 'created_at' => now(), 'updated_at' => now()]);
        }
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => .1, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        Http::preventStrayRequests();
        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
    }

    private function provider(string $adapter = 'openai'): int
    {
        return (int) DB::table('ai_workspace_providers')->where('adapter', $adapter)->where('is_default', true)->value('id');
    }

    private function payload(array $modules = ['course', 'daily', 'resume']): array
    {
        return ['name' => 'Guided setup', 'provider_id' => $this->provider(), 'secret' => self::SECRET, 'modules' => $modules, 'fallback_model' => 'gpt-5-nano'];
    }

    private function successfulResponse(): array
    {
        return ['status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => 'OK']]]], 'usage' => ['input_tokens' => 10, 'output_tokens' => 5]];
    }

    public function test_selected_features_share_only_compatible_credentials_and_preserve_defaults_and_limits(): void
    {
        $admin = $this->configure();
        Http::fake(['https://api.openai.com/v1/responses' => Http::response($this->successfulResponse())]);
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'resume_analyze'], ['strategy' => 'primary_only', 'daily_usd' => 2.5, 'created_at' => now(), 'updated_at' => now()]);
        $defaults = DB::table('ai_workspace_slots')->pluck('credential_id', 'slot')->all();
        $this->actingAs($admin);
        $response = $this->postJson(self::BASE.'/connect', $this->payload())->assertOk()->assertDontSee(self::SECRET)->assertJsonCount(3, 'tests');
        $token = $response->json('token');
        $this->assertSame(3, DB::table('ai_workspace_credentials')->where('name', 'Guided setup')->count());
        $this->postJson(self::BASE.'/connect/'.$token.'/finish')->assertUnprocessable();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_analyze', 'primary_credential_id' => null]);
        foreach ($response->json('tests') as $index => $test) {
            $this->postJson(self::BASE.'/connect/'.$token.'/test/'.$index)->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        }
        $this->postJson(self::BASE.'/connect/'.$token.'/test/0')->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSentCount(3);
        $this->postJson(self::BASE.'/connect/'.$token.'/finish')->assertOk();
        $this->postJson(self::BASE.'/connect/'.$token.'/finish')->assertOk();
        $keys = DB::table('ai_workspace_credentials')->where('name', 'Guided setup')->get()->keyBy('slot');
        foreach ($keys as $key) {
            $this->assertSame(self::SECRET, Crypt::decryptString($key->secret_encrypted));
            $this->assertNotSame(self::SECRET, $key->secret_encrypted);
        }
        foreach (['lesson_ai_assistant' => 'api_key', 'resume_analyze' => 'api_key', 'resume_rewrite' => 'api_key', 'resume_extract' => 'resume_extract_api_key', 'scenario_generate' => 'daily_challenge_api_key', 'daily_challenge_review' => 'daily_challenge_api_key'] as $code => $slot) {
            $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'primary_credential_id' => $keys[$slot]->id]);
        }
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_extract', 'primary_model' => 'gpt-5-nano']);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_analyze', 'daily_usd' => 2.5]);
        $this->assertDatabaseHas('ai_features', ['code' => 'resume_analyze', 'enabled' => false]);
        $this->assertDatabaseMissing('ai_workspace_feature_routes', ['feature_code' => 'pmp_explain', 'primary_credential_id' => $keys['api_key']->id]);
        $this->assertSame($defaults, DB::table('ai_workspace_slots')->pluck('credential_id', 'slot')->all());
        $this->assertSame(3, DB::table('ai_requests')->where('subject_type', 'workspace_credential_test')->where('status', 'completed')->count());
    }

    public function test_explicit_model_selection_updates_daily_but_preserves_fixed_course_model(): void
    {
        $this->actingAs($this->configure());
        $this->postJson(self::BASE.'/models', ['name'=>'GPT-6 Luna', 'code'=>'gpt-6-luna', 'provider'=>'openai', 'capability'=>'Text generation', 'enabled'=>true, 'availability'=>'Active'])->assertOk();
        $payload = [...$this->payload(['course', 'daily']), 'selected_model'=>'gpt-6-luna'];
        $this->postJson(self::BASE.'/connect', $payload)->assertUnprocessable();
        $this->assertDatabaseMissing('ai_workspace_credentials', ['name'=>'Guided setup']);
        DB::table('ai_model_prices')->insert(['model'=>'gpt-6-luna', 'effective_from'=>now()->subDay(), 'input_usd_per_m'=>.1, 'cached_input_usd_per_m'=>.01, 'output_usd_per_m'=>.5, 'created_at'=>now(), 'updated_at'=>now()]);
        Http::fake(['https://api.openai.com/v1/responses'=>Http::response($this->successfulResponse())]);
        $response = $this->postJson(self::BASE.'/connect', $payload)->assertOk()->assertJsonCount(2, 'tests');
        $token = $response->json('token');
        foreach ($response->json('tests') as $index => $test) {
            $this->postJson(self::BASE.'/connect/'.$token.'/test/'.$index)->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        }
        $this->postJson(self::BASE.'/connect/'.$token.'/finish')->assertOk();
        foreach (['scenario_generate', 'daily_challenge_review'] as $code) {
            $this->assertDatabaseHas('ai_features', ['code'=>$code, 'model'=>'gpt-6-luna', 'enabled'=>false]);
        }
        $this->assertDatabaseHas('ai_features', ['code'=>'lesson_ai_assistant', 'model'=>'gpt-5-nano']);
        Http::assertSent(fn ($request) => $request['model'] === 'gpt-6-luna' && $request['reasoning']['effort'] === 'low');
    }

    public function test_trends_guided_setup_uses_the_migrated_catalog_without_manual_feature_seeding(): void
    {
        $this->actingAs($this->configure());
        $this->assertDatabaseHas('ai_features', ['code' => 'trend_draft', 'model' => 'gpt-5-nano', 'enabled' => false]);
        $response = $this->postJson(self::BASE.'/connect', $this->payload(['trends']))
            ->assertOk()->assertJsonCount(1, 'tests')->assertJsonPath('tests.0.model', 'gpt-5-nano')
            ->assertDontSee(self::SECRET);
        $this->assertNotEmpty($response->json('token'));
        $this->assertDatabaseHas('ai_workspace_credentials', ['name' => 'Guided setup', 'slot' => 'api_key']);
        Http::assertNothingSent();
    }

    public function test_failed_or_unverified_connection_never_replaces_a_feature(): void
    {
        $this->actingAs($this->configure());
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['error' => ['code' => 'invalid_api_key']], 401)]);
        $token = $this->postJson(self::BASE.'/connect', $this->payload(['pmp']))->assertOk()->json('token');
        $this->postJson(self::BASE.'/connect/'.$token.'/test/0')->assertOk()->assertJsonPath('code', 'PROVIDER_AUTH_FAILED');
        $this->postJson(self::BASE.'/connect/'.$token.'/finish')->assertUnprocessable();
        $id = DB::table('ai_workspace_credentials')->where('name', 'Guided setup')->value('id');
        $this->assertDatabaseMissing('ai_workspace_feature_routes', ['primary_credential_id' => $id]);
        $this->assertDatabaseMissing('ai_workspace_slots', ['credential_id' => $id]);
        $this->postJson(self::BASE.'/credentials/test-and-activate', ['id' => $id, 'slot' => 'api_key'])->assertUnprocessable();
        $this->assertDatabaseMissing('ai_workspace_slots', ['credential_id' => $id]);
    }

    public function test_activation_runs_a_test_when_needed_and_reuses_recent_verification(): void
    {
        $this->actingAs($this->configure());
        Http::fake(['https://api.openai.com/v1/responses' => Http::response($this->successfulResponse())]);
        $this->postJson(self::BASE.'/credentials', ['name' => 'Manual key', 'slot' => 'api_key', 'provider_id' => $this->provider(), 'secret' => self::SECRET, 'enabled' => true])->assertOk();
        $id = DB::table('ai_workspace_credentials')->where('name', 'Manual key')->value('id');
        $this->postJson(self::BASE.'/credentials/test-and-activate', ['id' => $id, 'slot' => 'api_key'])->assertOk();
        $this->postJson(self::BASE.'/credentials/test-and-activate', ['id' => $id, 'slot' => 'api_key'])->assertOk();
        Http::assertSentCount(1);
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'api_key', 'credential_id' => $id]);
        $this->postJson(self::BASE.'/credentials/test-and-activate', ['id' => $id, 'slot' => 'resume_extract_api_key'])->assertUnprocessable();
        Http::assertSentCount(1);
    }

    public function test_incompatible_selection_and_other_administrators_cannot_use_setup_token(): void
    {
        $this->actingAs($this->configure());
        $this->postJson(self::BASE.'/connect', [...$this->payload(['resume']), 'provider_id' => $this->provider('gemini')])->assertUnprocessable();
        $this->assertDatabaseMissing('ai_workspace_credentials', ['name' => 'Guided setup']);
        $token = $this->postJson(self::BASE.'/connect', $this->payload(['pmp']))->assertOk()->json('token');
        $other = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($other)->postJson(self::BASE.'/connect/'.$token.'/test/0')->assertConflict();
        $member = User::factory()->create(['is_admin' => false, 'email_verified_at' => now()]);
        $this->actingAs($member)->postJson(self::BASE.'/connect', $this->payload(['pmp']))->assertForbidden();
    }

    public function test_concurrent_feature_edit_rejects_the_whole_assignment(): void
    {
        $this->actingAs($this->configure());
        Http::fake(['https://api.openai.com/v1/responses' => Http::response($this->successfulResponse())]);
        $token = $this->postJson(self::BASE.'/connect', $this->payload(['pmp']))->assertOk()->json('token');
        $this->postJson(self::BASE.'/connect/'.$token.'/test/0')->assertOk();
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'pmp_followup'], ['strategy' => 'primary_only', 'daily_usd' => 4, 'created_at' => now(), 'updated_at' => now()]);
        $this->postJson(self::BASE.'/connect/'.$token.'/finish')->assertConflict();
        $id = DB::table('ai_workspace_credentials')->where('name', 'Guided setup')->value('id');
        $this->assertDatabaseMissing('ai_workspace_feature_routes', ['primary_credential_id' => $id]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'pmp_followup', 'daily_usd' => 4]);
    }
}
