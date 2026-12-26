<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class CompleteAiSettingsNavigationTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_settings_show_only_the_selected_operations_and_preserve_saved_extraction_status(): void
    {
        $this->withoutVite();
        Http::preventStrayRequests();
        config()->set(['pm-ai.enabled' => false, 'pm-ai.resume_extract_enabled' => true, 'pm-ai.resume_extract_api_key' => 'synthetic-extraction-secret']);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin)->get('/pmwayadmin/ai/workspace/resume-assistant')->assertOk()->assertDontSee('synthetic-extraction-secret')->assertInertia(fn ($page) => $page
            ->component('admin/AiWorkspace')->where('section', 'resume-assistant')->has('features', 3)
            ->where('features', fn ($features) => collect($features)->pluck('code')->sort()->values()->all() === ['resume_analyze', 'resume_extract', 'resume_rewrite'])
            ->where('features.2.configured_enabled', true)->where('features.2.enabled', false));
        $this->get('/pmwayadmin/ai/workspace/interview-assistant')->assertOk()->assertInertia(fn ($page) => $page
            ->component('admin/AiWorkspace')->where('section', 'interview-assistant')->has('features', 1)->where('features.0.code', 'interview_answer_review'));
        $this->get('/pmwayadmin/ai/daily-challenge/workspace?section=setup&tab=ai')->assertOk()->assertInertia(fn ($page) => $page
            ->component('admin/DailyChallenge')->where('section', 'setup')->where('tab', 'ai'));
        $this->actingAs(User::factory()->create(['is_admin' => false, 'email_verified_at' => now()]));
        foreach (['resume-assistant', 'interview-assistant'] as $section) {
            $this->get('/pmwayadmin/ai/workspace/'.$section)->assertForbidden();
        }
        $this->putJson('/pmwayadmin/ai/workspace/features/resume_extract', [])->assertForbidden();
    }

    public function test_interview_admin_ai_tab_reuses_the_central_operation_and_permissions(): void
    {
        $this->withoutVite();
        Http::preventStrayRequests();
        config()->set('pm-ai.enabled', false);
        $this->get('/pmwayadmin/interview-preparation/ai')->assertRedirect();
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($member)->get('/pmwayadmin/interview-preparation/ai')->assertForbidden();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin)->get('/pmwayadmin/interview-preparation/ai')->assertOk()->assertInertia(fn ($page) => $page
            ->component('admin/AiWorkspace')->where('interviewContext', true)->where('section', 'interview-assistant')
            ->has('features', 1)->where('features.0.code', 'interview_answer_review')->where('gatewayEnabled', false));
        $this->get('/pmwayadmin/ai/workspace/interview-assistant')->assertOk()->assertInertia(fn ($page) => $page
            ->component('admin/AiWorkspace')->missing('interviewContext')->has('features', 1)->where('features.0.code', 'interview_answer_review'));
        Http::assertNothingSent();
    }

    public function test_new_resume_page_reads_existing_route_updates_without_altering_other_features(): void
    {
        $this->withoutVite();
        Http::preventStrayRequests();
        config()->set(['pm-ai.enabled' => true, 'pm-ai.allowed_models' => ['gpt-5-nano']]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $before = DB::table('ai_features')->orderBy('code')->get()->all();
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/workspace/features/resume_extract', [
            'primary_model' => 'gpt-5-nano', 'strategy' => 'primary_only', 'enabled' => true,
            'request_daily_limit' => 4, 'output_token_limit' => 5000,
        ])->assertOk();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_extract', 'enabled_override' => true, 'request_daily_limit' => 4]);
        $this->get('/pmwayadmin/ai/workspace/resume-assistant')->assertOk()->assertInertia(fn ($page) => $page
            ->where('features.2.code', 'resume_extract')->where('features.2.model', 'gpt-5-nano')->where('features.2.enabled', true)
            ->where('features.2.daily_limit', 4)->where('features.2.output_token_limit', 5000));
        $this->assertEquals($before, DB::table('ai_features')->orderBy('code')->get()->all());
    }
}
