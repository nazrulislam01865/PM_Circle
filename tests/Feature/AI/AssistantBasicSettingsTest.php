<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class AssistantBasicSettingsTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/pmwayadmin/ai/workspace/assistant-settings/resume-assistant';

    private function setupFeatures(): User
    {
        Http::preventStrayRequests();
        config()->set(['pm-ai.allowed_models' => ['gpt-4.1-mini', 'gpt-5-nano'], 'pm-ai.resume_extract_model' => 'your_model', 'pm-ai.resume_extract_enabled' => true]);
        DB::table('ai_model_prices')->insertOrIgnore(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_features')->whereIn('code', ['resume_analyze', 'resume_rewrite'])->update(['model' => 'gpt-4.1-mini', 'enabled' => false]);
        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
    }

    private function change(string $code, array $values = []): array
    {
        return ['code' => $code, 'expected_model' => 'gpt-4.1-mini', 'expected_credential_id' => null, 'expected_enabled' => false, ...$values];
    }

    public function test_shared_model_save_preserves_other_settings_and_operations(): void
    {
        $admin = $this->setupFeatures();
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'resume_analyze'], ['daily_usd' => 4, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $other = DB::table('ai_features')->whereNotIn('code', ['resume_analyze', 'resume_rewrite'])->orderBy('code')->get();
        $before = DB::table('ai_features')->whereIn('code', ['resume_analyze', 'resume_rewrite'])->orderBy('code')->get(['min_plan', 'credit_tariff', 'daily_limit', 'max_output_tokens', 'prompt_version']);
        $this->actingAs($admin)->putJson(self::URL, ['changes' => [
            $this->change('resume_analyze', ['primary_model' => 'gpt-5-nano']),
            $this->change('resume_rewrite', ['primary_model' => 'gpt-5-nano']),
        ]])->assertOk();
        $this->assertDatabaseHas('ai_features', ['code' => 'resume_analyze', 'model' => 'gpt-5-nano', 'enabled' => false]);
        $this->assertDatabaseHas('ai_features', ['code' => 'resume_rewrite', 'model' => 'gpt-5-nano', 'enabled' => false]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_analyze', 'daily_usd' => 4]);
        $this->assertEquals($before, DB::table('ai_features')->whereIn('code', ['resume_analyze', 'resume_rewrite'])->orderBy('code')->get(['min_plan', 'credit_tariff', 'daily_limit', 'max_output_tokens', 'prompt_version']));
        $this->assertEquals($other, DB::table('ai_features')->whereNotIn('code', ['resume_analyze', 'resume_rewrite'])->orderBy('code')->get());
        $this->assertDatabaseMissing('ai_workspace_feature_routes', ['feature_code' => 'resume_extract']);
        Http::assertNothingSent();
    }

    public function test_invalid_second_operation_rolls_back_first_and_stale_or_foreign_changes_are_rejected(): void
    {
        $this->actingAs($this->setupFeatures());
        $before = DB::table('ai_audit_events')->count();
        $this->putJson(self::URL, ['changes' => [
            $this->change('resume_analyze', ['primary_model' => 'gpt-5-nano']),
            $this->change('resume_rewrite', ['primary_model' => 'not-approved']),
        ]])->assertUnprocessable()->assertJsonValidationErrors('changes');
        $this->assertDatabaseHas('ai_features', ['code' => 'resume_analyze', 'model' => 'gpt-4.1-mini']);
        $this->assertSame($before, DB::table('ai_audit_events')->count());
        $this->putJson(self::URL, ['changes' => [$this->change('resume_analyze', ['expected_model' => 'gpt-5-nano', 'enabled' => true])]])->assertConflict();
        $this->putJson(self::URL, ['changes' => [$this->change('pmp_explain', ['enabled' => false])]])->assertUnprocessable();
        $this->actingAs(User::factory()->create(['is_admin' => false, 'email_verified_at' => now()]))->putJson(self::URL, ['changes' => []])->assertForbidden();
    }

    public function test_invalid_legacy_extraction_model_can_be_disabled_without_replacing_it(): void
    {
        $this->actingAs($this->setupFeatures());
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'resume_extract'], ['primary_model' => 'your_model', 'enabled_override' => true, 'request_daily_limit' => 7, 'output_token_limit' => 6000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $this->putJson(self::URL, ['changes' => [$this->change('resume_extract', ['expected_model' => 'your_model', 'expected_enabled' => true, 'enabled' => false])]])->assertOk();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_extract', 'primary_model' => 'your_model', 'enabled_override' => false, 'request_daily_limit' => 7, 'output_token_limit' => 6000]);
    }
    public function test_extraction_output_limit_can_be_changed_in_basic_form(): void
    {
        $this->actingAs($this->setupFeatures());
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'resume_extract'], ['primary_model' => 'your_model', 'enabled_override' => true, 'request_daily_limit' => 7, 'output_token_limit' => 6000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $change = $this->change('resume_extract', ['expected_model' => 'your_model', 'expected_enabled' => true, 'expected_output_token_limit' => 6000, 'output_token_limit' => 10000]);
        $this->putJson(self::URL, ['changes' => [$change]])->assertOk();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_extract', 'primary_model' => 'your_model', 'enabled_override' => true, 'request_daily_limit' => 7, 'output_token_limit' => 10000]);
        $this->putJson(self::URL, ['changes' => [$change]])->assertConflict();
        $this->putJson(self::URL, ['changes' => [$this->change('resume_rewrite', ['expected_output_token_limit' => 6000, 'output_token_limit' => 10000])]])->assertUnprocessable();
        Http::assertNothingSent();
    }
}
