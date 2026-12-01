<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class CourseAssistantConfigurationTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_configure_course_assistant_without_changing_general_chat(): void
    {
        $this->withoutVite();
        config()->set(['pm-ai.enabled' => true, 'pm-ai.allowed_models' => ['gpt-5-nano'], 'pm-ai.api_key' => 'synthetic-course-key', 'pm-ai.global_daily_budget_usd' => 10]);
        $code = AiFeatureCatalog::LESSON_ASSISTANT;
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'enabled' => false]);
        $this->assertDatabaseHas('ai_prompt_versions', ['feature_code' => $code, 'version' => 1]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        foreach (['ai.manage_prompts'] as $permission) {
            DB::table('ai_admin_permissions')->insert(['user_id' => $admin->id, 'permission' => $permission, 'created_at' => now()]);
        }
        $before = DB::table('ai_features')->where('code', 'ask_ai')->first();
        $this->actingAs($admin)->get('/admin/ai/workspace/course-assistant')->assertRedirect('/admin/ai/course-assistant-settings');
        $this->get('/admin/ai/course-assistant-settings')->assertOk()->assertInertia(fn ($page) => $page->component('admin/CourseAssistantSettings'));
        $this->getJson('/admin/ai/workspace/connection/'.$code)->assertOk()->assertJsonPath('feature', $code)->assertJsonPath('model', 'gpt-5-nano')->assertDontSee('synthetic-course-key');
        $this->putJson('/admin/ai/workspace/features/'.$code, ['primary_model' => 'gpt-5-nano', 'strategy' => 'primary_only', 'enabled' => true, 'min_plan' => 'pro', 'credit_tariff' => 3, 'request_daily_limit' => 7, 'output_token_limit' => 900, 'daily_usd' => 2])->assertOk();
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'enabled' => true, 'min_plan' => 'pro', 'credit_tariff' => 3, 'daily_limit' => 7, 'max_output_tokens' => 900, 'tariff_version' => 2]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'daily_usd' => 2]);
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');
        $credential = DB::table('ai_workspace_credentials')->insertGetId(['slot' => 'api_key', 'name' => 'Course selected', 'secret_encrypted' => Crypt::encryptString('synthetic-dedicated-course-key'), 'suffix' => 'key', 'enabled' => true, 'provider_id' => $provider, 'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        $connectionUrl = '/admin/ai/workspace/connection/'.$code;
        $assignment = ['credential_id' => $credential, 'expected' => 'default', 'primary_model' => 'gpt-5-nano', 'expected_model' => 'gpt-5-nano'];
        $this->putJson($connectionUrl, $assignment)->assertOk();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'primary_credential_id' => $credential, 'daily_usd' => 2]);
        $this->getJson($connectionUrl)->assertOk()->assertJsonPath('selected', (string) $credential)->assertDontSee('synthetic-dedicated-course-key');
        $this->putJson($connectionUrl, $assignment)->assertConflict();
        $this->get('/admin/ai/course-assistant-settings')->assertOk()->assertInertia(fn ($page) => $page->where('feature.min_plan', 'pro')->where('feature.credit_tariff', 3));
        $routeBefore = DB::table('ai_workspace_feature_routes')->where('feature_code', $code)->first();
        $this->from('/admin/ai/course-assistant-settings')->put('/admin/ai/course-assistant-settings', ['enabled' => true, 'min_plan' => 'plus', 'credit_tariff' => 4, 'request_daily_limit' => 8, 'output_token_limit' => 1000, 'lesson_context_bytes' => 10000, 'lesson_history_messages' => 4])->assertRedirect('/admin/ai/course-assistant-settings')->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'enabled' => true, 'min_plan' => 'plus', 'credit_tariff' => 4, 'daily_limit' => 8, 'max_output_tokens' => 1000, 'tariff_version' => 3, 'lesson_context_bytes' => 10000, 'lesson_history_messages' => 4]);
        $this->assertEquals($routeBefore, DB::table('ai_workspace_feature_routes')->where('feature_code', $code)->first());
        $this->get('/admin/ai/workspace/features')->assertOk()->assertInertia(fn ($page) => $page->where('features', fn ($features) => collect($features)->contains(fn ($feature) => $feature['code'] === $code && $feature['min_plan'] === 'plus' && (int) $feature['credit_tariff'] === 4)));

        $this->assertEquals($before, DB::table('ai_features')->where('code', 'ask_ai')->first());
        $prompt = $this->getJson('/admin/ai/prompts/'.$code)->assertOk()->json();
        $this->postJson('/admin/ai/prompts', ['feature' => $code, 'template' => 'Explain only the authorized lesson in clear and concise language.', 'evaluation_reference' => 'course-test-v2', 'reason' => 'Approve revised tutoring guidance', 'activate' => true, 'expected_version' => $prompt['version']])->assertCreated();
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'prompt_version' => 2]);
        Queue::fake();
        $this->postJson('/admin/ai/feature-connection/'.$code)->assertOk()->assertJsonPath('pending', true);
        $this->assertDatabaseHas('ai_requests', ['feature_code' => $code, 'subject_type' => 'feature_connection_test', 'user_id' => null]);
        $limited = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($limited)->get('/admin/ai/course-assistant-settings')->assertOk()->assertInertia(fn ($page) => $page->where('canBudget', true));
        $this->from('/admin/ai/course-assistant-settings')->put('/admin/ai/course-assistant-settings', ['enabled' => false, 'min_plan' => 'plus', 'output_token_limit' => 1000, 'credit_tariff' => 0])->assertRedirect('/admin/ai/course-assistant-settings')->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'enabled' => false, 'credit_tariff' => 0]);
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $limited->id]);
        $this->actingAs(User::factory()->create(['is_admin' => false, 'email_verified_at' => now()]));
        $this->putJson('/admin/ai/course-assistant-settings', [])->assertForbidden();
        $this->putJson('/admin/ai/workspace/features/'.$code, [])->assertForbidden();
    }
}
