<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class AssistantModelManagementTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/ai/workspace';
    private const OPERATIONS = [
        'lesson_ai_assistant' => 'course-assistant',
        'course_starting_point' => 'course-assistant',
        'resume_analyze' => 'resume-assistant',
        'resume_rewrite' => 'resume-assistant',
        'resume_extract' => 'resume-assistant',
        'interview_answer_review' => 'interview-assistant',
    ];

    private function setupModels(): array
    {
        $this->withoutVite();
        config()->set(['pm-ai.allowed_models' => ['gpt-5-nano'], 'pm-ai.global_daily_budget_usd' => 10, 'pm-ai.resume_extract_model' => 'gpt-5-nano']);
        Http::preventStrayRequests();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');
        DB::table('ai_workspace_models')->updateOrInsert(['code' => 'gpt-6-luna', 'capability' => 'Text generation'], ['name' => 'GPT-6 Luna', 'provider_adapter' => 'openai', 'enabled' => true, 'availability' => 'Active', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_model_prices')->insertOrIgnore(['model' => 'gpt-6-luna', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        $keys = [];
        foreach (['api_key', 'resume_extract_api_key'] as $slot) {
            $keys[$slot] = DB::table('ai_workspace_credentials')->insertGetId(['slot' => $slot, 'name' => 'Synthetic '.$slot, 'secret_encrypted' => Crypt::encryptString('synthetic-private-'.$slot), 'suffix' => 'test', 'enabled' => true, 'provider_id' => $provider, 'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        }
        foreach (self::OPERATIONS as $code => $section) {
            DB::table('ai_features')->where('code', $code)->update(['model' => 'gpt-5-nano', 'enabled' => false]);
            $key = $keys[$code === 'resume_extract' ? 'resume_extract_api_key' : 'api_key'];
            DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => $code], ['primary_credential_id' => $key, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now(), ...($code === 'resume_extract' ? ['primary_model' => 'gpt-5-nano', 'enabled_override' => false, 'output_token_limit' => 6000] : [])]);
        }
        $this->actingAs($admin);
        return [$admin, $keys];
    }

    public function test_keys_page_exposes_all_six_current_models_without_secrets_or_provider_calls(): void
    {
        [, $keys] = $this->setupModels();
        $this->get(self::BASE.'/keys')->assertOk()->assertDontSee('synthetic-private-')->assertInertia(fn ($page) => $page
            ->component('admin/AiWorkspace')->has('features', 6)
            ->where('features', fn ($features) => collect($features)->every(fn ($feature) => isset(self::OPERATIONS[$feature['code']]) && $feature['model'] === 'gpt-5-nano' && (int) $feature['primary_credential_id'] === (int) $keys[$feature['code'] === 'resume_extract' ? 'resume_extract_api_key' : 'api_key']))
            ->where('models', fn ($models) => collect($models)->contains(fn ($model) => $model['code'] === 'gpt-6-luna' && $model['price'] !== null && count(array_intersect($model['compatible_features'], array_keys(self::OPERATIONS))) === 6)));
        Http::assertNothingSent();
    }

    public function test_model_only_saves_keep_other_configuration_and_reject_stale_updates(): void
    {
        [, $keys] = $this->setupModels();
        $before = DB::table('ai_features')->orderBy('code')->get(['code', 'enabled', 'min_plan', 'credit_tariff', 'max_output_tokens', 'daily_limit', 'prompt_version']);
        foreach (self::OPERATIONS as $code => $section) {
            $key = $keys[$code === 'resume_extract' ? 'resume_extract_api_key' : 'api_key'];
            $data = ['changes' => [['code' => $code, 'expected_model' => 'gpt-5-nano', 'expected_credential_id' => $key, 'expected_enabled' => false, 'primary_model' => 'gpt-6-luna']]];
            $url = self::BASE.'/assistant-settings/'.$section;
            $this->putJson($url, $data)->assertOk();
            $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'primary_credential_id' => $key, 'strategy' => 'primary_only']);
            if ($code === 'resume_extract') {
                $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'primary_model' => 'gpt-6-luna', 'output_token_limit' => 6000, 'enabled_override' => false]);
            } else {
                $this->assertDatabaseHas('ai_features', ['code' => $code, 'model' => 'gpt-6-luna']);
            }
            $this->putJson($url, $data)->assertConflict();
        }
        $this->assertEquals($before, DB::table('ai_features')->orderBy('code')->get(['code', 'enabled', 'min_plan', 'credit_tariff', 'max_output_tokens', 'daily_limit', 'prompt_version']));
        $this->actingAs(User::factory()->create(['is_admin' => false]))->putJson(self::BASE.'/assistant-settings/course-assistant', ['changes' => []])->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_targeted_probe_uses_selected_model_and_key_without_saving_it(): void
    {
        [, $keys] = $this->setupModels();
        $key = $keys['api_key'];
        DB::table('ai_workspace_credentials')->where('id', $key)->update(['health_code' => 'PROVIDER_MODEL_NOT_FOUND']);
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => 'OK']]]], 'usage' => ['input_tokens' => 10, 'output_tokens' => 5]], 200)]);
        $this->postJson(self::BASE.'/credentials/'.$key.'/test', ['feature' => 'lesson_ai_assistant', 'model' => 'gpt-6-luna'])->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer synthetic-private-api_key') && $request['model'] === 'gpt-6-luna');
        $this->assertDatabaseHas('ai_features', ['code' => 'lesson_ai_assistant', 'model' => 'gpt-5-nano']);
        $this->assertDatabaseHas('ai_workspace_credentials', ['id' => $key, 'health_code' => 'OPERATION_VERIFIED']);
    }

    public function test_failed_text_key_remains_available_and_can_be_repaired_for_all_three_assistants(): void
    {
        [, $keys] = $this->setupModels();
        $key = $keys['api_key'];
        DB::table('ai_workspace_credentials')->where('id', $key)->update(['health_code' => 'PROVIDER_MODEL_NOT_FOUND']);
        // Saved keys are candidates even when a previous model test failed.
        $options = $this->getJson(self::BASE.'/connection/lesson_ai_assistant')->assertOk()
            ->assertDontSee('synthetic-private-api_key')->json('credentials');
        $this->assertTrue(collect($options)->contains(fn ($row) => $row['id'] === (string) $key && $row['eligible'] === false));
        foreach (['resume-assistant', 'interview-assistant'] as $section) {
            $this->get(self::BASE.'/'.$section)->assertOk()->assertDontSee('synthetic-private-api_key')
                ->assertInertia(fn ($page) => $page->where('credentials', fn ($rows) => collect($rows)->contains(fn ($row) => $row['id'] === (string) $key && $row['health_code'] === 'PROVIDER_MODEL_NOT_FOUND')));
        }
        Http::assertNothingSent();
        $change = fn ($code) => ['changes' => [['code' => $code, 'expected_model' => 'gpt-5-nano', 'expected_credential_id' => $key, 'expected_enabled' => false, 'primary_model' => 'gpt-6-luna']]];
        $this->putJson(self::BASE.'/assistant-settings/resume-assistant', $change('resume_analyze'))->assertUnprocessable();
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => 'OK']]]], 'usage' => ['input_tokens' => 10, 'output_tokens' => 5]], 200)]);
        $this->postJson(self::BASE.'/credentials/'.$key.'/test', ['feature' => 'resume_analyze', 'model' => 'gpt-6-luna'])->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        foreach (self::OPERATIONS as $code => $section) {
            if ($code === 'resume_extract') continue;
            $this->putJson(self::BASE.'/assistant-settings/'.$section, $change($code))->assertOk();
            $this->assertDatabaseHas('ai_features', ['code' => $code, 'model' => 'gpt-6-luna']);
            $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $code, 'primary_credential_id' => $key]);
        }
        Http::assertSentCount(1);
    }

    public function test_three_failed_keys_and_healthy_key_are_listed_with_explicit_structural_reasons(): void
    {
        [, $keys] = $this->setupModels();
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');
        $ids = [];
        foreach (['Course AI' => 'PROVIDER_MODEL_NOT_FOUND', 'Resume' => 'PROVIDER_MODEL_NOT_FOUND', 'Interview' => 'PROVIDER_RATE_LIMITED', 'Trend' => 'OPERATION_VERIFIED'] as $name => $health) {
            $ids[$name] = DB::table('ai_workspace_credentials')->insertGetId(['slot' => 'api_key', 'name' => $name, 'secret_encrypted' => Crypt::encryptString('synthetic-private-'.$name), 'suffix' => 'test', 'enabled' => true, 'provider_id' => $provider, 'health_code' => $health, 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        }
        $disabled = DB::table('ai_workspace_credentials')->insertGetId(['slot' => 'api_key', 'name' => 'Disabled key', 'secret_encrypted' => Crypt::encryptString('synthetic-disabled'), 'suffix' => 'test', 'enabled' => false, 'provider_id' => $provider, 'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        foreach (['resume-assistant' => 'resume_analyze', 'interview-assistant' => 'interview_answer_review'] as $section => $feature) {
            $this->get(self::BASE.'/'.$section)->assertOk()->assertDontSee('synthetic-private-')->assertInertia(fn ($page) => $page->where('credentials', function ($rows) use ($ids, $feature, $keys, $disabled) {
                $rows = collect($rows)->keyBy('id');
                foreach ($ids as $name => $id) {
                    if (! $rows->has((string) $id) || $rows->get((string) $id)['selection_issues'][$feature] !== null) return false;
                }
                return $rows->get((string) $keys['resume_extract_api_key'])['selection_issues'][$feature] === 'Private resume extraction only'
                    && $rows->get((string) $disabled)['selection_issues'][$feature] === 'Credential disabled';
            }));
        }
        $course = collect($this->getJson(self::BASE.'/connection/lesson_ai_assistant')->assertOk()->assertDontSee('synthetic-private-')->json('credentials'))->keyBy('id');
        foreach ($ids as $name => $id) {
            $this->assertNull($course->get((string) $id)['selection_issue']);
            $this->assertSame($name === 'Trend', $course->get((string) $id)['eligible']);
        }
        $this->assertSame('Private resume extraction only', $course->get((string) $keys['resume_extract_api_key'])['selection_issue']);
        $this->assertFalse($course->get((string) $disabled)['eligible']);
        Http::assertNothingSent();
    }

}
