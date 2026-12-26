<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiRuntimeSettings;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class AiWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/ai/workspace';

    private function administrator(): User
    {
        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
    }

    private function configureCredentialDiagnostic(): void
    {
        config()->set([
            'pm-ai.allowed_models' => ['gpt-5-nano'],
            'pm-ai.global_daily_budget_usd' => 10,
            'pm-ai.editorial_budget_usd' => 5,
        ]);
        DB::table('ai_features')->insert(['code' => 'pmp_explain', 'enabled' => true, 'model' => 'gpt-5-nano', 'created_at' => now(), 'updated_at' => now()]);
        // Daily Challenge diagnostics resolve their own configured model, not the PMP model.
        DB::table('ai_features')->updateOrInsert(
            ['code' => 'scenario_generate'],
            ['enabled' => true, 'model' => 'gpt-5-nano', 'created_at' => now(), 'updated_at' => now()],
        );
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => .1, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        Http::preventStrayRequests();
    }

    private function diagnosticResponse(): array
    {
        return ['status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => 'OK']]]], 'usage' => ['input_tokens' => 10, 'output_tokens' => 5]];
    }

    public function test_workspace_sections_are_admin_only_and_do_not_need_separate_feature_permission(): void
    {
        $this->withoutVite();
        $admin = $this->administrator();
        $this->actingAs($admin);
        foreach (\App\Http\Controllers\Admin\AI\AiWorkspaceController::PAGES as $section) {
            $response = $this->get(self::BASE.'/'.$section);
            if ($section === 'course-assistant') {
                // The legacy workspace URL intentionally redirects to dedicated settings.
                $response->assertRedirect(route('admin.ai.course-assistant-settings.index'));
                $this->get(route('admin.ai.course-assistant-settings.index'))
                    ->assertOk()
                    ->assertInertia(fn ($page) => $page->component('admin/CourseAssistantSettings'));
            } else {
                $response->assertOk();
            }
        }
        $member = User::factory()->create(['is_admin' => false]);
        $this->actingAs($member)->get(self::BASE.'/overview')->assertForbidden();
        $this->get(self::BASE.'/course-assistant')->assertForbidden();
        $this->get(route('admin.ai.course-assistant-settings.index'))->assertForbidden();
        $this->postJson(self::BASE.'/credentials', [])->assertForbidden();
    }

    public function test_credentials_are_encrypted_tested_and_activated_only_in_the_compatible_slot(): void
    {
        $this->withoutVite();
        config()->set('pm-ai.api_key', 'environment-test-key');
        Http::preventStrayRequests();
        $this->configureCredentialDiagnostic();
        Http::fake(['https://api.openai.com/v1/responses' => Http::response($this->diagnosticResponse(), 200)]);
        $secret = 'synthetic-credential-secret';
        $admin = $this->administrator();
        $this->actingAs($admin)->postJson(self::BASE.'/credentials', ['slot' => 'api_key', 'name' => 'Replacement', 'enabled' => true, 'secret' => $secret])->assertOk();
        $row = DB::table('ai_workspace_credentials')->first();
        $this->assertNotSame($secret, $row->secret_encrypted);
        $this->assertSame($secret, Crypt::decryptString($row->secret_encrypted));
        $this->assertSame('environment-test-key', app(AiRuntimeSettings::class)->credential('api_key'));
        $this->get(self::BASE.'/keys')->assertOk()->assertDontSee($secret)->assertDontSee($row->secret_encrypted);
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'api_key', 'id' => $row->id])->assertUnprocessable();
        $this->postJson(self::BASE.'/credentials/'.$row->id.'/test')->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer '.$secret));
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'daily_challenge_api_key', 'id' => $row->id])->assertUnprocessable();
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'api_key', 'id' => $row->id])->assertOk();
        $this->assertSame($secret, app(AiRuntimeSettings::class)->credential('api_key'));
        $this->putJson(self::BASE.'/credentials/'.$row->id, ['slot' => 'api_key', 'name' => 'Replacement', 'enabled' => false])->assertUnprocessable();
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'api_key', 'id' => null])->assertOk();
        $this->assertSame('environment-test-key', app(AiRuntimeSettings::class)->credential('api_key'));
        $this->assertDatabaseHas('ai_audit_events', ['action' => 'credential.activate']);
    }

    public function test_failed_rotation_does_not_replace_saved_secret(): void
    {
        Http::preventStrayRequests();
        $this->configureCredentialDiagnostic();
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['error' => ['code' => 'invalid_api_key']], 401)]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/credentials', ['slot' => 'api_key', 'name' => 'Primary', 'enabled' => true, 'secret' => 'original-synthetic-key'])->assertOk();
        $row = DB::table('ai_workspace_credentials')->first();
        $this->postJson(self::BASE.'/credentials/'.$row->id.'/rotate', ['secret' => 'replacement-synthetic-key'])->assertUnprocessable();
        $this->assertSame($row->secret_encrypted, DB::table('ai_workspace_credentials')->where('id', $row->id)->value('secret_encrypted'));
    }

    public function test_rotation_reports_billing_limit_and_keeps_original_key(): void
    {
        $this->configureCredentialDiagnostic();
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['error' => ['code' => 'credit_balance_exhausted']], 429)]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/credentials', [
            'slot' => 'api_key', 'name' => 'Billing rotation', 'enabled' => true, 'secret' => 'original-billing-synthetic-key',
        ])->assertOk();
        $row = DB::table('ai_workspace_credentials')->where('name', 'Billing rotation')->first();
        $response = $this->postJson(self::BASE.'/credentials/'.$row->id.'/rotate', ['secret' => 'replacement-billing-synthetic-key']);
        $response->assertUnprocessable()->assertJsonValidationErrors('secret');
        $this->assertStringContainsString('credits, spending limit or usage quota', $response->json('errors.secret.0'));
        $this->assertSame($row->secret_encrypted, DB::table('ai_workspace_credentials')->where('id', $row->id)->value('secret_encrypted'));
        $this->assertDatabaseHas('ai_requests', ['credential_ref' => 'credential:'.$row->id, 'status' => 'failed', 'error_code' => 'PROVIDER_QUOTA_EXHAUSTED']);
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer replacement-billing-synthetic-key'));
    }

    public function test_model_registry_is_additive_and_budget_is_managed_by_verified_admin(): void
    {
        $admin = $this->administrator();
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        config()->set('pm-ai.global_daily_budget_usd', 5);
        $this->actingAs($admin)->postJson(self::BASE.'/models', ['name' => 'Approved test model', 'code' => 'gpt-test-model', 'enabled' => true])->assertOk();
        $this->assertContains('gpt-test-model', app(AiRuntimeSettings::class)->allowedModels());
        $this->assertContains('gpt-5-nano', app(AiRuntimeSettings::class)->allowedModels());
        $data = ['scope' => 'global_daily_budget_usd', 'daily_usd' => 3];
        $this->putJson(self::BASE.'/budget', $data)->assertOk();
        $this->assertSame(3.0, app(AiRuntimeSettings::class)->budget('global_daily_budget_usd'));
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $admin->id]);
    }
    public function test_same_identifier_can_have_independent_text_and_image_capabilities(): void
    {
        $this->withoutVite();
        $this->actingAs($this->administrator());
        $model = 'gpt-6-luna';
        $text = ['name'=>'Luna text', 'code'=>$model, 'provider'=>'openai', 'capability'=>'Text generation', 'enabled'=>true, 'availability'=>'Active'];
        $image = array_replace($text, ['name'=>'Luna image', 'capability'=>'Image generation']);
        $this->postJson(self::BASE.'/models', $text)->assertOk();
        $this->postJson(self::BASE.'/models', $image)->assertOk();
        $this->postJson(self::BASE.'/models', $image)->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->assertSame(2, DB::table('ai_workspace_models')->where('code', $model)->count());
        $this->get(self::BASE.'/models')->assertOk()->assertSee('Luna text')->assertSee('Luna image');
        $this->assertContains($model, app(AiRuntimeSettings::class)->allowedModels());
        $this->assertContains($model, \App\Domain\AI\Services\EditorialImageConnection::models());
        $this->postJson(self::BASE.'/models', array_replace($image, ['code'=>'claude-test','provider'=>'anthropic']))->assertUnprocessable();
        $id = DB::table('ai_workspace_models')->where('code', $model)->where('capability','Image generation')->value('id');
        $this->putJson(self::BASE.'/models/'.$id, array_replace($image, ['capability'=>'Vision']))->assertUnprocessable();
        $this->putJson(self::BASE.'/models/'.$id, array_replace($image, ['enabled'=>false, 'availability'=>'Disabled']))->assertOk();
        $this->assertNotContains($model, \App\Domain\AI\Services\EditorialImageConnection::models());
        $this->assertContains($model, app(AiRuntimeSettings::class)->allowedModels());
    }

    public function test_image_tool_usage_is_charged_separately_from_mainline_model_usage(): void
    {
        $price = ['input'=>2, 'cached'=>1, 'output'=>10, 'image_tool_price'=>['input'=>5,'cached'=>1.25,'output'=>30]];
        $id = DB::table('ai_requests')->insertGetId([
            'request_uuid'=>(string) \Illuminate\Support\Str::uuid(), 'feature_code'=>'scenario_generate', 'status'=>'running',
            'model'=>'gpt-6-luna', 'payload_encrypted'=>Crypt::encryptString('{}'), 'model_price_snapshot'=>json_encode($price),
            'created_at'=>now(), 'updated_at'=>now(),
        ]);
        app(\App\Domain\AI\Services\AiDirectUsage::class)->settle($id, 100, 20, 10, null, [
            'input_tokens'=>200, 'output_tokens'=>1000, 'input_tokens_details'=>['text_tokens'=>200,'image_tokens'=>0],
        ]);
        $row = DB::table('ai_requests')->where('id',$id)->first();
        $this->assertSame('completed', $row->status);
        $this->assertSame(300, (int) $row->input_tokens);
        $this->assertSame(1020, (int) $row->output_tokens);
        $this->assertEqualsWithDelta(0.03139, (float) $row->cost_usd, 0.000000001);
    }

    public function test_provider_registry_profiles_are_persisted_and_cannot_disable_active_routes(): void
    {
        $this->withoutVite();
        $admin = $this->administrator();
        $this->actingAs($admin)->postJson(self::BASE.'/providers', ['name' => 'Secondary account', 'adapter' => 'openai', 'status' => 'Active'])->assertOk();
        $profile = DB::table('ai_workspace_providers')->where('name', 'Secondary account')->first();
        $this->assertNotNull($profile);
        $this->get(self::BASE.'/providers')->assertOk()->assertSee('Secondary account');
        $this->postJson(self::BASE.'/providers', ['name' => 'Claude account', 'adapter' => 'anthropic', 'status' => 'Active'])->assertOk();
        $this->postJson(self::BASE.'/providers', ['name' => 'Unknown', 'adapter' => 'http://localhost', 'status' => 'Active'])->assertUnprocessable();
        $this->postJson(self::BASE.'/credentials', ['name' => 'Mismatch', 'slot' => 'gemini_api_key', 'provider_id' => $profile->id, 'enabled' => true, 'secret' => 'synthetic-credential-secret'])->assertUnprocessable();
        $this->postJson(self::BASE.'/credentials', ['name' => 'Secondary key', 'slot' => 'api_key', 'provider_id' => $profile->id, 'enabled' => true, 'secret' => 'synthetic-credential-secret', 'priority' => 2])->assertOk();
        $key = DB::table('ai_workspace_credentials')->where('provider_id', $profile->id)->first();
        $this->assertSame(2, (int) $key->priority);
        Http::preventStrayRequests();
        $this->configureCredentialDiagnostic();
        Http::fake(['https://api.openai.com/v1/responses' => Http::response($this->diagnosticResponse(), 200)]);
        $this->postJson(self::BASE.'/credentials/'.$key->id.'/test')->assertOk();
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'api_key', 'id' => $key->id])->assertOk();
        $this->putJson(self::BASE.'/providers/'.$profile->id, ['name' => 'Secondary account', 'adapter' => 'openai', 'status' => 'Disabled'])->assertUnprocessable();
        $this->assertSame('synthetic-credential-secret', app(AiRuntimeSettings::class)->credential('api_key'));
        $this->assertDatabaseHas('ai_audit_events', ['action' => 'provider.configuration.save']);
        $this->actingAs(User::factory()->create(['is_admin' => false]))->postJson(self::BASE.'/providers', ['name' => 'Forbidden', 'adapter' => 'openai', 'status' => 'Active'])->assertForbidden();
    }

    public function test_credential_budget_uses_admin_role_and_preserves_priority(): void
    {
        $admin = $this->administrator();
        $data = ['name' => 'Budgeted credential', 'slot' => 'api_key', 'enabled' => true, 'priority' => 3, 'daily_budget_usd' => 2.5, 'secret' => 'synthetic-credential-secret'];
        $this->actingAs($admin)->postJson(self::BASE.'/credentials', $data)->assertOk();
        $row = DB::table('ai_workspace_credentials')->where('name', $data['name'])->first();
        $this->assertSame(2.5, (float) $row->daily_budget_usd);
        $this->assertSame(3, (int) $row->priority);
        $this->putJson(self::BASE.'/credentials/'.$row->id, ['name' => $row->name, 'slot' => $row->slot, 'enabled' => true, 'priority' => 4])->assertOk();
        $this->assertSame(2.5, (float) DB::table('ai_workspace_credentials')->where('id', $row->id)->value('daily_budget_usd'));
    }
    public function test_credential_reservation_reuses_global_hold_and_reconciles_actual_cost(): void
    {
        $request = DB::table('ai_requests')->insertGetId([
            'request_uuid' => (string) \Illuminate\Support\Str::uuid(), 'feature_code' => 'pmp_explain',
            'status' => 'running', 'model' => 'gpt-5-nano', 'payload_encrypted' => Crypt::encryptString('{}'),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $day = now('UTC')->toDateString();
        $global = DB::table('ai_budget_usage')->insertGetId(['scope' => 'global', 'utc_day' => $day, 'reserved_usd' => .25, 'spent_usd' => 0]);
        DB::table('ai_request_budget_allocations')->insert(['request_id' => $request, 'bucket_id' => $global, 'reserved_usd' => .25]);
        $budget = app(\App\Domain\AI\Services\AiBudgetService::class);
        $ref = 'credential:env:api_key';
        try {
            $budget->reserveCredential($request, ['ref' => $ref, 'limit' => .10]);
            $this->fail('Budgeted credential must reject an excessive hold.');
        } catch (\App\Domain\AI\Support\AiFailure $failure) {
            $this->assertSame('DAILY_AI_BUDGET_REACHED', $failure->safeCode);
        }
        $this->assertDatabaseMissing('ai_budget_usage', ['scope' => $ref]);
        $budget->reserveCredential($request, ['ref' => $ref, 'limit' => .50]);
        $this->assertSame(.25, (float) DB::table('ai_budget_usage')->where('scope', $ref)->value('reserved_usd'));
        DB::transaction(fn () => $budget->finish($request, '0.100000000'));
        $this->assertSame(.10, (float) DB::table('ai_budget_usage')->where('scope', $ref)->value('spent_usd'));
        $this->assertSame(0.0, (float) DB::table('ai_budget_usage')->where('scope', $ref)->value('reserved_usd'));
        $this->assertSame(0, DB::table('ai_request_budget_allocations')->where('request_id', $request)->where('finalized', false)->count());
    }
    public function test_custom_pool_label_does_not_change_the_internal_route(): void
    {
        $this->withoutVite();
        config()->set('pm-ai.api_key', 'environment-test-key');
        $this->actingAs($this->administrator())->postJson(self::BASE.'/credentials', [
            'name' => 'Custom pool key', 'slot' => 'api_key', 'pool_label' => 'My PMP team',
            'enabled' => true, 'secret' => 'synthetic-key-for-test',
        ])->assertOk();
        $row = DB::table('ai_workspace_credentials')->where('name', 'Custom pool key')->first();
        $this->assertSame('My PMP team', $row->pool_label);
        $this->putJson(self::BASE.'/credentials/'.$row->id, [
            'name' => 'Custom pool key', 'slot' => 'api_key', 'pool_label' => 'New custom label', 'enabled' => true,
        ])->assertOk();
        $this->assertDatabaseHas('ai_workspace_credentials', ['id' => $row->id, 'slot' => 'api_key', 'pool_label' => 'New custom label']);
        $this->get(self::BASE.'/keys')->assertOk()->assertSee('New custom label');
        $this->assertSame('environment-test-key', app(AiRuntimeSettings::class)->credential('api_key'));
    }

    public function test_environment_edit_and_rotation_create_safe_managed_credentials(): void
    {
        $this->withoutVite();
        config()->set('pm-ai.api_key', 'original-environment-secret');
        Http::preventStrayRequests();
        $this->configureCredentialDiagnostic();
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()->push(['error' => ['code' => 'invalid_api_key']], 401)->push($this->diagnosticResponse(), 200)]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/credentials', [
            'name' => 'Managed environment copy', 'slot' => 'api_key', 'pool_label' => 'Interactive team', 'enabled' => true,
            'import_environment' => true,
        ])->assertOk();
        $copy = DB::table('ai_workspace_credentials')->where('name', 'Managed environment copy')->first();
        $this->assertSame('original-environment-secret', Crypt::decryptString($copy->secret_encrypted));
        $this->postJson(self::BASE.'/environment/api_key/rotate', ['name' => 'Replacement', 'secret' => 'new-synthetic-secret'])->assertUnprocessable();
        $this->assertDatabaseMissing('ai_workspace_credentials', ['name' => 'Replacement']);
        // Outlast the 60s provider auth cooldown recorded for this secret by the rejected attempt.
        $this->travel(61)->seconds();
        $this->postJson(self::BASE.'/environment/api_key/rotate', ['name' => 'Replacement', 'secret' => 'new-synthetic-secret'])->assertOk();
        $replacement = DB::table('ai_workspace_credentials')->where('name', 'Replacement')->first();
        $this->assertSame('OPERATION_VERIFIED', $replacement->health_code);
        $this->assertSame('original-environment-secret', app(AiRuntimeSettings::class)->credential('api_key'));
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'api_key', 'id' => $replacement->id])->assertOk();
        $this->assertSame('new-synthetic-secret', app(AiRuntimeSettings::class)->credential('api_key'));
        $this->get(self::BASE.'/keys')->assertOk()->assertDontSee('original-environment-secret')->assertDontSee('new-synthetic-secret');
        $this->assertDatabaseHas('ai_audit_events', ['action' => 'credential.rotate', 'subject_id' => $replacement->id]);
    }

    public function test_model_capability_must_match_implemented_model(): void
    {
        $this->actingAs($this->administrator())->postJson(self::BASE.'/models', [
            'name' => 'Incompatible', 'code' => 'gpt-test-model', 'provider' => 'openai', 'capability' => 'Moderation', 'enabled' => true,
        ])->assertUnprocessable();
        $this->postJson(self::BASE.'/models', [
            'name' => 'Generation', 'code' => 'gpt-test-model', 'provider' => 'openai', 'capability' => 'Text generation', 'enabled' => true,
        ])->assertOk();
    }
    public function test_daily_key_test_uses_actual_responses_permission_and_never_checks_model_list(): void
    {
        $this->configureCredentialDiagnostic();
        config()->set('pm-ai.daily_challenge_api_key', 'working-daily-key');
        Http::fake([
            'https://api.openai.com/v1/models*' => Http::response(['error' => ['code' => 'missing_scope']], 403),
            'https://api.openai.com/v1/responses' => Http::response($this->diagnosticResponse()),
        ]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/environment/daily_challenge_api_key/test')
            ->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED')->assertDontSee('working-daily-key');
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request->method() === 'POST' && str_ends_with($request->url(), '/responses') && $request->hasHeader('Authorization', 'Bearer working-daily-key') && $request['model'] === 'gpt-5-nano');
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'scenario_generate', 'subject_type' => 'workspace_credential_test', 'credential_ref' => 'credential:env:daily_challenge_api_key', 'status' => 'completed', 'cost_usd' => .00002]);
        $this->assertDatabaseCount('ai_editorial_drafts', 0);
    }

    public function test_generic_daily_credential_uses_assigned_model_and_explicit_replacement_can_be_verified(): void
    {
        $this->configureCredentialDiagnostic();
        config()->set('pm-ai.allowed_models', ['gpt-5-nano', 'gpt-6-luna']);
        app(AiRuntimeSettings::class)->forget();
        DB::table('ai_model_prices')->insert(['model' => 'gpt-6-luna', 'effective_from' => now()->subDay(), 'input_usd_per_m' => .1, 'cached_input_usd_per_m' => .01, 'output_usd_per_m' => .5, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_features')->where('code', 'scenario_generate')->update(['model' => 'gpt-6-luna']);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/credentials', [
            'slot' => 'api_key', 'name' => 'Assigned daily connection', 'enabled' => true, 'secret' => 'synthetic-assigned-key',
        ])->assertOk();
        $id = DB::table('ai_workspace_credentials')->where('name', 'Assigned daily connection')->value('id');
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'scenario_generate'], ['primary_credential_id' => $id, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        Http::fake(['https://api.openai.com/v1/responses' => Http::response($this->diagnosticResponse())]);
        $this->postJson(self::BASE.'/credentials/'.$id.'/test')->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request['model'] === 'gpt-6-luna' && $request->hasHeader('Authorization', 'Bearer synthetic-assigned-key'));
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'scenario_generate', 'model' => 'gpt-6-luna', 'credential_ref' => 'credential:'.$id]);
        $this->postJson(self::BASE.'/credentials/'.$id.'/test', ['feature' => 'interview_answer_review', 'model' => 'gpt-6-luna'])->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSentCount(2);
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'interview_answer_review', 'model' => 'gpt-6-luna', 'credential_ref' => 'credential:'.$id]);
        $this->assertDatabaseHas('ai_features', ['code' => 'scenario_generate', 'model' => 'gpt-6-luna']);
    }

    public function test_scope_denied_is_distinguished_and_budget_denial_never_dispatches(): void
    {
        $this->configureCredentialDiagnostic();
        config()->set('pm-ai.daily_challenge_api_key', 'working-daily-key');
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['error' => ['code' => 'missing_scope']], 401)]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/environment/daily_challenge_api_key/test')
            ->assertOk()->assertJsonPath('code', 'PROVIDER_PERMISSION_DENIED');
        config()->set('pm-ai.global_daily_budget_usd', 0);
        app(AiRuntimeSettings::class)->forget();
        // Outlast the missing_scope cooldown so the budget check (not the cooldown) is what denies.
        $this->travel(61)->seconds();
        $this->postJson(self::BASE.'/environment/daily_challenge_api_key/test')->assertOk()->assertJsonPath('code', 'BUDGET_NOT_CONFIGURED');
        Http::assertSentCount(1);
    }

    public function test_image_only_key_denied_on_text_activation_gets_image_setup_guidance(): void
    {
        $this->configureCredentialDiagnostic();
        $this->withoutVite();
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['error' => ['code' => 'missing_scope']], 403)]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/credentials', [
            'slot' => 'daily_challenge_api_key', 'name' => 'Image only', 'enabled' => true, 'secret' => 'synthetic-image-key',
        ])->assertOk();
        $id = DB::table('ai_workspace_credentials')->where('name', 'Image only')->value('id');
        $before = DB::table('ai_workspace_slots')->whereIn('slot', ['daily_challenge_api_key', 'editorial_image_api_key'])->pluck('credential_id', 'slot')->all();
        $this->postJson(self::BASE.'/credentials/test-and-activate', ['slot' => 'daily_challenge_api_key', 'id' => $id])
            ->assertUnprocessable()->assertJsonValidationErrors('credential')->assertJsonPath('errors.credential.0', 'OpenAI denied the text-generation test (POST /v1/responses). For a text key, check Responses Write access and project model permissions. For an image-only key, use Editorial image connection to test and assign the image operation instead. The current default is unchanged.');
        $this->assertSame($before, DB::table('ai_workspace_slots')->whereIn('slot', ['daily_challenge_api_key', 'editorial_image_api_key'])->pluck('credential_id', 'slot')->all());
        $this->get(self::BASE.'/keys?slot=editorial_image_api_key&image_key='.$id)->assertOk()->assertInertia(fn (\Inertia\Testing\AssertableInertia $page) => $page->where('initialImageKey', (string) $id));
        $this->getJson(self::BASE.'/image-connection')->assertOk()->assertJsonFragment(['name' => 'Image only'])->assertDontSee('synthetic-image-key');
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request->method() === 'POST'
            && $request->url() === 'https://api.openai.com/v1/responses'
            && $request->hasHeader('Authorization', 'Bearer synthetic-image-key')
            && $request['model'] === 'gpt-5-nano');
    }

    private function imageSetupPayload(int $id, bool $move = false): array
    {
        $slot = DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->first();
        return ['credential_id' => $id, 'model' => 'gpt-image-credential-test', 'size' => '1024x1024',
            'expected_model' => $slot->model ?? config('pm-ai.daily_cover_model'), 'expected_size' => $slot->image_size,
            'expected_credential_id' => $slot->credential_id, 'move_to_image' => $move];
    }

    private function configureImageDiagnostic(): void
    {
        $this->configureCredentialDiagnostic();
        config()->set('pm-ai.daily_cover_budget_hold_usd', 0.30);
        DB::table('ai_workspace_models')->insert(['code' => 'gpt-image-credential-test', 'name' => 'Synthetic image model', 'enabled' => true, 'availability' => 'Active', 'capability' => 'Image generation', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-image-credential-test', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function imageDiagnosticResponse(): array
    {
        // Valid lossless 1024x1024 WebP fixture, no GD or network dependency.
        return ['data' => [['b64_json' => 'UklGRlAAAABXRUJQVlA4TEMAAAAv/8P/AAfQ//73v/8BgUCyv/kERfQ/4z//+c9//vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//zfAA==']], 'usage' => ['input_tokens' => 10, 'output_tokens' => 20]];
    }

    public function test_legacy_image_only_key_moves_after_exact_image_probe_without_touching_text_default(): void
    {
        $this->configureImageDiagnostic();
        Http::fake(['https://api.openai.com/v1/images/generations' => Http::response($this->imageDiagnosticResponse())]);
        $this->actingAs($this->administrator());
        $id = (int) $this->postJson(self::BASE.'/credentials', ['slot' => 'daily_challenge_api_key', 'name' => 'Legacy image', 'secret' => 'synthetic-image-only-key', 'enabled' => true])->assertOk()->json('credential_id');
        $row = DB::table('ai_workspace_credentials')->where('id', $id)->first();
        DB::table('ai_workspace_credentials')->where('id', $id)->update(['health_code' => 'PROVIDER_PERMISSION_DENIED']);
        DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->update(['credential_id' => $id]);
        $defaults = DB::table('ai_workspace_slots')->where('slot', '!=', 'editorial_image_api_key')->pluck('credential_id', 'slot')->all();
        $this->postJson(self::BASE.'/credentials/'.$id.'/test')->assertUnprocessable()->assertJsonValidationErrors('credential');
        Http::assertNothingSent();
        $this->putJson(self::BASE.'/image-connection', $this->imageSetupPayload($id, true))->assertOk();
        $this->assertDatabaseHas('ai_workspace_credentials', ['id' => $id, 'slot' => 'editorial_image_api_key', 'health_code' => 'OPERATION_VERIFIED', 'revision' => $row->revision + 1, 'secret_encrypted' => $row->secret_encrypted]);
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'editorial_image_api_key', 'credential_id' => $id, 'model' => 'gpt-image-credential-test', 'image_size' => '1024x1024']);
        $this->assertSame($defaults, DB::table('ai_workspace_slots')->where('slot', '!=', 'editorial_image_api_key')->pluck('credential_id', 'slot')->all());
        $this->assertDatabaseHas('ai_requests', ['credential_ref' => 'credential:'.$id, 'status' => 'completed']);
        $this->postJson(self::BASE.'/credentials/test-and-activate', ['slot' => 'daily_challenge_api_key', 'id' => $id])->assertUnprocessable();
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request->url() === 'https://api.openai.com/v1/images/generations' && $request['size'] === '1024x1024' && $request->hasHeader('Authorization', 'Bearer synthetic-image-only-key'));
    }

    public function test_image_move_cannot_detach_a_text_default_and_rejected_probe_keeps_original_slot(): void
    {
        $this->configureImageDiagnostic();
        Http::fake(['https://api.openai.com/v1/images/generations' => Http::response(['error' => ['code' => 'missing_scope']], 403)]);
        $this->actingAs($this->administrator());
        $id = (int) $this->postJson(self::BASE.'/credentials', ['slot' => 'daily_challenge_api_key', 'name' => 'Existing text', 'secret' => 'synthetic-image-shared-key', 'enabled' => true])->assertOk()->json('credential_id');
        DB::table('ai_workspace_slots')->where('slot', 'daily_challenge_api_key')->update(['credential_id' => $id]);
        $this->putJson(self::BASE.'/image-connection', $this->imageSetupPayload($id, true))->assertUnprocessable();
        Http::assertNothingSent();
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'daily_challenge_api_key', 'credential_id' => $id]);
        DB::table('ai_workspace_slots')->where('slot', 'daily_challenge_api_key')->update(['credential_id' => null]);
        $this->putJson(self::BASE.'/image-connection', $this->imageSetupPayload($id, true))->assertUnprocessable();
        $this->assertDatabaseHas('ai_workspace_credentials', ['id' => $id, 'slot' => 'daily_challenge_api_key']);
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'editorial_image_api_key', 'credential_id' => null]);
        Http::assertSentCount(1);
    }

    public function test_new_dedicated_image_key_is_saved_on_standby_and_verified_only_by_image_setup(): void
    {
        $this->configureImageDiagnostic();
        Http::fake(['https://api.openai.com/v1/images/generations' => Http::response($this->imageDiagnosticResponse())]);
        $this->actingAs($this->administrator());
        $id = (int) $this->postJson(self::BASE.'/credentials', ['slot' => 'editorial_image_api_key', 'name' => 'New image', 'secret' => 'synthetic-new-image-key', 'enabled' => true])->assertOk()->json('credential_id');
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'editorial_image_api_key', 'credential_id' => null]);
        $this->postJson(self::BASE.'/credentials/test-and-activate', ['slot' => 'editorial_image_api_key', 'id' => $id])->assertUnprocessable();
        Http::assertNothingSent();
        $this->putJson(self::BASE.'/image-connection', $this->imageSetupPayload($id))->assertOk();
        $this->assertDatabaseHas('ai_workspace_credentials', ['id' => $id, 'slot' => 'editorial_image_api_key', 'health_code' => 'OPERATION_VERIFIED']);
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'editorial_image_api_key', 'credential_id' => $id]);
        Http::assertSentCount(1);
    }

    public function test_unknown_diagnostic_preserves_reservation_and_blocks_duplicate(): void
    {
        $this->configureCredentialDiagnostic();
        config()->set('pm-ai.daily_challenge_api_key', 'working-daily-key');
        Http::fake(['https://api.openai.com/v1/responses' => Http::response([], 503)]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/environment/daily_challenge_api_key/test')->assertOk()->assertJsonPath('code', 'PROVIDER_STATUS_UNKNOWN');
        // Outlast the 5xx cooldown so the unresolved-request guard is what blocks the duplicate.
        $this->travel(61)->seconds();
        $this->postJson(self::BASE.'/environment/daily_challenge_api_key/test')->assertOk()->assertJsonPath('code', 'PROVIDER_STATUS_UNKNOWN');
        Http::assertSentCount(1);
        $this->assertDatabaseHas('ai_requests', ['subject_type' => 'workspace_credential_test', 'status' => 'provider_status_unknown']);
        $this->assertGreaterThan(0, (float) DB::table('ai_budget_usage')->where('scope', 'global')->value('reserved_usd'));
    }

    public function test_old_model_list_success_does_not_authorize_activation(): void
    {
        $this->actingAs($this->administrator())->postJson(self::BASE.'/credentials', ['slot' => 'daily_challenge_api_key', 'name' => 'Old tested key', 'enabled' => true, 'secret' => 'synthetic-old-key'])->assertOk();
        $id = DB::table('ai_workspace_credentials')->where('name', 'Old tested key')->value('id');
        DB::table('ai_workspace_credentials')->where('id', $id)->update(['health_code' => 'ACCESS_VERIFIED', 'checked_at' => now()]);
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'daily_challenge_api_key', 'id' => $id])->assertUnprocessable();
    }

    public function test_daily_rotation_uses_candidate_secret_then_activation_changes_feature_route(): void
    {
        $this->configureCredentialDiagnostic();
        config()->set('pm-ai.daily_challenge_api_key', 'original-daily-secret');
        Http::fake(['https://api.openai.com/v1/responses' => Http::response($this->diagnosticResponse())]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/environment/daily_challenge_api_key/rotate', [
            'name' => 'New Daily Challenge', 'secret' => 'replacement-daily-secret',
        ])->assertOk();
        $row = DB::table('ai_workspace_credentials')->where('name', 'New Daily Challenge')->first();
        Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer replacement-daily-secret'));
        $routing = app(\App\Domain\AI\Services\AiFeatureRouting::class);
        $this->assertSame('original-daily-secret', $routing->primarySecret('scenario_generate', 'daily_challenge_api_key'));
        $this->postJson(self::BASE.'/credentials/activate', ['slot' => 'daily_challenge_api_key', 'id' => $row->id])->assertOk();
        $this->assertSame('replacement-daily-secret', $routing->primarySecret('scenario_generate', 'daily_challenge_api_key'));
        $this->assertSame('replacement-daily-secret', $routing->primarySecret('daily_challenge_review', 'daily_challenge_api_key'));
    }

    public function test_gemini_and_anthropic_use_generation_endpoints_with_correct_provider_accounting(): void
    {
        $this->configureCredentialDiagnostic();
        config()->set(['pm-ai.gemini_api_key' => 'synthetic-gemini-secret', 'pm-ai.gemini_trend_model' => 'gemini-test', 'pm-ai.anthropic_api_key' => 'synthetic-claude-secret']);
        DB::table('ai_workspace_models')->insert(['name' => 'Claude test', 'code' => 'claude-test', 'enabled' => true, 'availability' => 'Active', 'capability' => 'Text generation', 'created_at' => now(), 'updated_at' => now()]);
        foreach (['gemini-test', 'claude-test'] as $model) DB::table('ai_model_prices')->insert(['model' => $model, 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => .1, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        Http::fake([
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent' => Http::response(['candidates' => [['finishReason' => 'STOP', 'content' => ['parts' => [['text' => 'OK']]]]], 'usageMetadata' => ['promptTokenCount' => 10, 'candidatesTokenCount' => 5, 'thoughtsTokenCount' => 2]]),
            'https://api.anthropic.com/v1/messages' => Http::response(['stop_reason' => 'end_turn', 'content' => [['type' => 'text', 'text' => 'OK']], 'usage' => ['input_tokens' => 10, 'output_tokens' => 5]]),
        ]);
        $this->actingAs($this->administrator())->postJson(self::BASE.'/environment/gemini_api_key/test')->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        $this->postJson(self::BASE.'/environment/anthropic_api_key/test')->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSentCount(2);
        $this->assertDatabaseHas('ai_requests', ['provider' => 'gemini', 'output_tokens' => 7, 'subject_type' => 'workspace_credential_test']);
        $this->assertDatabaseHas('ai_requests', ['provider' => 'anthropic', 'output_tokens' => 5, 'subject_type' => 'workspace_credential_test']);
    }

}
