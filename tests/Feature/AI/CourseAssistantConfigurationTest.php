<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Http;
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
        $this->actingAs($admin)->get('/pmwayadmin/ai/workspace/course-assistant')->assertRedirect('/pmwayadmin/ai/course-assistant-settings');
        $this->get('/pmwayadmin/ai/course-assistant-settings')->assertOk()->assertInertia(fn ($page) => $page->component('admin/CourseAssistantSettings'));
        $this->getJson('/pmwayadmin/ai/workspace/connection/'.$code)->assertOk()->assertJsonPath('feature', $code)->assertJsonPath('model', 'gpt-5-nano')->assertDontSee('synthetic-course-key');
        $this->putJson('/pmwayadmin/ai/workspace/features/'.$code, ['primary_model' => 'gpt-5-nano', 'strategy' => 'primary_only', 'enabled' => true, 'min_plan' => 'pro', 'credit_tariff' => 3, 'output_token_limit' => 900])->assertOk();
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'enabled' => true, 'min_plan' => 'pro', 'credit_tariff' => 3, 'daily_limit' => null, 'max_output_tokens' => 900, 'tariff_version' => 2]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'daily_usd' => null]);
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');
        $credential = DB::table('ai_workspace_credentials')->insertGetId(['slot' => 'api_key', 'name' => 'Course selected', 'secret_encrypted' => Crypt::encryptString('synthetic-dedicated-course-key'), 'suffix' => 'key', 'enabled' => true, 'provider_id' => $provider, 'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        $connectionUrl = '/pmwayadmin/ai/workspace/connection/'.$code;
        $assignment = ['credential_id' => $credential, 'expected' => 'default', 'primary_model' => 'gpt-5-nano', 'expected_model' => 'gpt-5-nano'];
        $this->putJson($connectionUrl, $assignment)->assertOk();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'primary_credential_id' => $credential, 'daily_usd' => null]);
        $this->getJson($connectionUrl)->assertOk()->assertJsonPath('selected', (string) $credential)->assertDontSee('synthetic-dedicated-course-key');
        $this->putJson($connectionUrl, $assignment)->assertConflict();
        $this->get('/pmwayadmin/ai/course-assistant-settings')->assertOk()->assertInertia(fn ($page) => $page->where('feature.min_plan', 'pro')->missing('feature.credit_tariff'));
        $routeBefore = DB::table('ai_workspace_feature_routes')->where('feature_code', $code)->first();
        $limitsUrl = '/pmwayadmin/ai/usage-management/feature-limits/'.$code;
        Http::fake();
        DB::table('ai_workspace_credentials')->where('id', $credential)->update(['health_code' => 'PROVIDER_RATE_LIMITED']);
        $this->putJson($limitsUrl, ['credit_tariff' => 4, 'output_token_limit' => 1000, 'lesson_context_bytes' => 10000, 'lesson_history_messages' => 4])->assertOk()->assertJsonPath('saved', true);
        Http::assertNothingSent();
        $this->get('/pmwayadmin/ai/usage-management?feature='.$code)->assertOk()->assertInertia(fn ($page) => $page->where('initialFeature', $code)->where('featureLimits', fn ($features) => collect($features)->contains(fn ($feature) => $feature['code'] === $code && $feature['output_token_limit'] === 1000 && $feature['lesson_context_bytes'] === 10000 && $feature['lesson_history_messages'] === 4)));
        $this->putJson($limitsUrl, ['output_token_limit' => 5001, 'lesson_context_bytes' => 5999, 'lesson_history_messages' => 3])->assertUnprocessable()->assertJsonValidationErrors(['output_token_limit', 'lesson_context_bytes', 'lesson_history_messages']);
        $this->putJson('/pmwayadmin/ai/usage-management/feature-limits/ask_ai', ['lesson_context_bytes' => 10000])->assertUnprocessable();
        $this->putJson('/pmwayadmin/ai/course-assistant-settings', ['enabled' => true, 'min_plan' => 'plus', 'output_token_limit' => 1200])->assertUnprocessable()->assertJsonValidationErrors('output_token_limit');
        $this->from('/pmwayadmin/ai/course-assistant-settings')->put('/pmwayadmin/ai/course-assistant-settings', ['enabled' => true, 'min_plan' => 'plus'])->assertRedirect('/pmwayadmin/ai/course-assistant-settings')->assertSessionHasNoErrors();
        DB::table('ai_workspace_credentials')->where('id', $credential)->update(['health_code' => 'OPERATION_VERIFIED']);
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'enabled' => true, 'min_plan' => 'plus', 'credit_tariff' => 4, 'daily_limit' => null, 'max_output_tokens' => 1000, 'tariff_version' => 3, 'lesson_context_bytes' => 10000, 'lesson_history_messages' => 4]);
        $this->assertEquals($routeBefore, DB::table('ai_workspace_feature_routes')->where('feature_code', $code)->first());
        $this->get('/pmwayadmin/ai/workspace/features')->assertOk()->assertInertia(fn ($page) => $page->where('features', fn ($features) => collect($features)->contains(fn ($feature) => $feature['code'] === $code && $feature['min_plan'] === 'plus' && (int) $feature['credit_tariff'] === 4)));

        $this->assertEquals($before, DB::table('ai_features')->where('code', 'ask_ai')->first());
        $prompt = $this->getJson('/pmwayadmin/ai/prompts/'.$code)->assertOk()->json();
        $this->postJson('/pmwayadmin/ai/prompts', ['feature' => $code, 'template' => 'Explain only the authorized lesson in clear and concise language.', 'evaluation_reference' => 'course-test-v2', 'reason' => 'Approve revised tutoring guidance', 'activate' => true, 'expected_version' => $prompt['version']])->assertCreated();
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'prompt_version' => 2]);
        Queue::fake();
        $this->postJson('/pmwayadmin/ai/feature-connection/'.$code)->assertOk()->assertJsonPath('pending', true);
        $this->assertDatabaseHas('ai_requests', ['feature_code' => $code, 'subject_type' => 'feature_connection_test', 'user_id' => null]);
        $limited = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($limited)->get('/pmwayadmin/ai/course-assistant-settings')->assertOk()->assertInertia(fn ($page) => $page->where('canBudget', true));
        $this->from('/pmwayadmin/ai/course-assistant-settings')->put('/pmwayadmin/ai/course-assistant-settings', ['enabled' => false, 'min_plan' => 'plus'])->assertRedirect('/pmwayadmin/ai/course-assistant-settings')->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_features', ['code' => $code, 'enabled' => false, 'credit_tariff' => 4, 'max_output_tokens' => 1000]);
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $limited->id]);
        $this->actingAs(User::factory()->create(['is_admin' => false, 'email_verified_at' => now()]));
        $this->putJson('/pmwayadmin/ai/course-assistant-settings', [])->assertForbidden();
        $this->putJson('/pmwayadmin/ai/workspace/features/'.$code, [])->assertForbidden();
        $this->putJson($limitsUrl, ['output_token_limit' => 1200])->assertForbidden();
    }
}
