<?php

namespace Tests\Feature\AI;

use App\Models\User;
use App\Domain\AI\Services\AiExecutionService;
use App\Domain\AI\Services\FeatureConnectionStatus;
use Illuminate\Support\Facades\Queue;
use App\Services\Exam\PmpExamSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class FeatureSettingsTest extends TestCase
{
    use RefreshDatabase;

    // --local-test (zero-credit chat) is retired; the command requires explicit approved rates and tariffs.
    private const PMP_SETUP = ['--input-rate' => '0.40', '--cached-rate' => '0.10', '--output-rate' => '1.60', '--explain-credits' => '2', '--followup-credits' => '1'];

    /** Safety screening is a Responses classifier call whose schema has a single "allowed" property. */
    private static function classifierResponse($request): ?\GuzzleHttp\Promise\PromiseInterface
    {
        if (! str_ends_with($request->url(), '/responses') || ! str_contains($request->body(), '"allowed"')) return null;
        return Http::response(['id' => 'synthetic-classifier', 'status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => json_encode(['allowed' => true])]]]], 'usage' => ['input_tokens' => 5, 'output_tokens' => 3]]);
    }

    private function admin(): User
    {
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        return $admin;
    }


    public function test_settings_pages_and_actions_require_only_an_active_verified_admin(): void
    {
        $this->withoutVite();
        $pages = ['/pmwayadmin/ai/pmp-settings', '/pmwayadmin/ai/daily-challenge', '/pmwayadmin/ai/daily-challenge/workspace', '/pmwayadmin/ai/career-trends', '/pmwayadmin/ai/insights'];
        // The settings updates live on these routes (/career-trends is a GET-only legacy redirect).
        $updates = ['/pmwayadmin/ai/pmp-settings', '/pmwayadmin/ai/daily-challenge', '/pmwayadmin/ai/insights'];
        $admin = $this->admin();
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $admin->id]);
        // /daily-challenge and /career-trends now redirect; assert the pages they lead to render.
        foreach (['/pmwayadmin/ai/pmp-settings', '/pmwayadmin/ai/daily-challenge/workspace', '/pmwayadmin/ai/insights'] as $url) {
            $this->actingAs($admin)->get($url)->assertOk();
        }
        foreach ([
            User::factory()->create(['is_admin' => false]),
            User::factory()->unverified()->create(['is_admin' => true]),
            User::factory()->create(['is_admin' => true, 'status' => 'suspended']),
        ] as $actor) {
            // Even historical grants cannot bypass administrator account checks.
            DB::table('ai_admin_permissions')->insert(['user_id' => $actor->id, 'permission' => 'ai.manage_features', 'created_at' => now()]);
            $this->actingAs($actor);
            foreach ($pages as $url) {
                $this->get($url)->assertForbidden();
            }
            foreach ($updates as $url) {
                $this->putJson($url, [])->assertForbidden();
            }
            foreach (['pmp', 'daily-challenge'] as $feature) {
                $this->postJson('/pmwayadmin/ai/feature-connection/'.$feature)->assertForbidden();
            }
            $this->postJson('/pmwayadmin/ai/daily-challenge/generate')->assertForbidden();
        }
    }

    public function test_pmp_ai_update_never_changes_exam_configuration_or_usage_limits(): void
    {
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        $this->artisan('pm-ai:setup-pmp-chat', self::PMP_SETUP)->assertExitCode(0);
        $examBefore = app(PmpExamSettings::class)->get();
        $limitsBefore = DB::table('ai_chat_limit_policies')->orderBy('id')->get()->toArray();
        $featuresBefore = DB::table('ai_features')->where('code', 'pmp_explain')->first();
        $url = '/pmwayadmin/ai/pmp-settings';
        $this->actingAs($this->admin())->from($url)->put($url, ['features' => [
            'pmp_explain' => ['enabled' => true, 'model' => 'gpt-5-nano'],
            'pmp_followup' => ['enabled' => false, 'model' => 'gpt-5-nano'],
        ], 'full_question_count' => 1, 'credit_tariff' => 900])->assertRedirect($url);
        $this->assertSame($examBefore, app(PmpExamSettings::class)->get());
        $this->assertEquals($limitsBefore, DB::table('ai_chat_limit_policies')->orderBy('id')->get()->toArray());
        $this->assertSame((int) $featuresBefore->credit_tariff, (int) DB::table('ai_features')->where('code', 'pmp_explain')->value('credit_tariff'));
        $this->assertFalse((bool) DB::table('ai_features')->where('code', 'pmp_followup')->value('enabled'));
        $this->assertDatabaseHas('ai_audit_events', ['action' => 'pmp_ai.settings.update']);
        $this->putJson($url, ['features' => [
            'pmp_explain' => ['enabled' => false, 'model' => 'gpt-5-nano'],
            'pmp_followup' => ['enabled' => true, 'model' => 'gpt-5-nano'],
        ]])->assertUnprocessable()->assertJsonValidationErrors('features.pmp_followup.enabled');
    }

    public function test_pmp_tutor_switches_preserve_the_latest_saved_connection_models(): void
    {
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        $this->artisan('pm-ai:setup-pmp-chat', self::PMP_SETUP)->assertExitCode(0);
        $before = DB::table('ai_features')->whereIn('code', ['pmp_explain', 'pmp_followup'])->pluck('model', 'code')->all();
        $url = '/pmwayadmin/ai/pmp-settings';
        $this->actingAs($this->admin())->from($url)->put($url, ['features' => [
            'pmp_explain' => ['enabled' => false],
            'pmp_followup' => ['enabled' => false],
        ]])->assertRedirect($url)->assertSessionHasNoErrors();
        $this->assertEquals($before, DB::table('ai_features')->whereIn('code', ['pmp_explain', 'pmp_followup'])->pluck('model', 'code')->all());
        $this->assertDatabaseHas('ai_features', ['code' => 'pmp_explain', 'enabled' => false]);
        $this->assertDatabaseHas('ai_features', ['code' => 'pmp_followup', 'enabled' => false]);
    }

    public function test_workspace_feature_switches_are_reflected_in_pmp_settings(): void
    {
        $this->withoutVite();
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        $this->artisan('pm-ai:setup-pmp-chat', self::PMP_SETUP)->assertExitCode(0);
        $this->actingAs($this->admin());
        $route = ['primary_model' => 'gpt-5-nano', 'strategy' => 'primary_only', 'enabled' => false];
        $this->putJson('/pmwayadmin/ai/workspace/features/pmp_followup', $route)->assertOk();
        $this->putJson('/pmwayadmin/ai/workspace/features/pmp_explain', $route)->assertOk();
        $this->get('/pmwayadmin/ai/pmp-settings')->assertOk()->assertInertia(fn ($page) => $page
            ->where('features.pmp_explain.enabled', false)->where('features.pmp_followup.enabled', false));
        $this->putJson('/pmwayadmin/ai/workspace/features/pmp_followup', [...$route, 'enabled' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('enabled');
        $this->putJson('/pmwayadmin/ai/workspace/features/pmp_explain', [...$route, 'enabled' => true])->assertOk();
        $this->putJson('/pmwayadmin/ai/workspace/features/pmp_followup', [...$route, 'enabled' => true])->assertOk();
        $this->get('/pmwayadmin/ai/pmp-settings')->assertOk()->assertInertia(fn ($page) => $page
            ->where('features.pmp_explain.enabled', true)->where('features.pmp_followup.enabled', true));
    }

    private function configureGenerationDiagnostic(): void
    {
        Queue::fake();
        config()->set([
            'pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true,
            'pm-ai.allowed_models' => ['gpt-5-nano'], 'pm-ai.api_key' => 'synthetic-pmp-secret',
            'pm-ai.daily_challenge_api_key' => 'synthetic-daily-secret', 'pm-ai.post_check_api_key' => 'synthetic-moderation-secret',
            'pm-ai.daily_challenge_skip_generation_moderation' => false, 'pm-ai.pmp_external_moderation' => false,
            'pm-ai.global_daily_budget_usd' => 10, 'pm-ai.editorial_budget_usd' => 5,
        ]);
        foreach (['scenario_generate', 'pmp_explain'] as $code) {
            DB::table('ai_features')->insert(['code' => $code, 'enabled' => true, 'model' => 'gpt-5-nano', 'created_at' => now(), 'updated_at' => now()]);
        }
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0.1, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        Http::preventStrayRequests();
    }

    public function test_daily_and_pmp_connection_use_real_generation_with_dedicated_keys_and_metering(): void
    {
        $this->configureGenerationDiagnostic();
        $daily = ['title' => 'Test', 'summary' => 'Test', 'situation' => 'Test', 'known_facts' => ['One', 'Two'],
            'topics' => ['Schedule'], 'difficulty' => 'Moderate', 'focus' => 'Test', 'learner_prompt' => 'Test',
            'rubric_criteria' => [['key' => 'a', 'description' => 'Test', 'max_points' => 5], ['key' => 'b', 'description' => 'Test', 'max_points' => 5]]];
        Http::fake(function ($request) use ($daily) {
            if ($classified = self::classifierResponse($request)) return $classified;
            if (str_ends_with($request->url(), '/moderations')) return Http::response(['results' => [['flagged' => false]]]);
            $payload = $request->hasHeader('Authorization', 'Bearer synthetic-daily-secret') ? $daily : ['explanation' => 'Test', 'nextStep' => null];
            return Http::response(['id' => 'test-response', 'status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => json_encode($payload)]]]], 'usage' => ['input_tokens' => 50, 'output_tokens' => 30]]);
        });
        $admin = $this->admin();
        $this->actingAs($admin);
        $pmpBefore = app(PmpExamSettings::class)->get();
        foreach (['daily-challenge', 'pmp'] as $feature) {
            $url = '/pmwayadmin/ai/feature-connection/'.$feature;
            $receipt = $this->postJson($url)->assertOk()->assertJsonPath('pending', true)->assertDontSee('synthetic-daily-secret')->json();
            // The test runs inline after commit, so the request is already settled; re-executing must not resend.
            $row = DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->first();
            $this->assertNull($row->user_id);
            $this->assertDatabaseHas('ai_request_budget_allocations', ['request_id' => $row->id]);
            app(AiExecutionService::class)->execute($row->id);
            $this->getJson($url.'/'.$receipt['request_id'])->assertOk()->assertJsonPath('connected', true)->assertJsonPath('verification', 'generation');
            $this->assertDatabaseHas('ai_requests', ['id' => $row->id, 'status' => 'completed', 'final_charge' => 0]);
            $this->assertDatabaseHas('ai_request_budget_allocations', ['request_id' => $row->id, 'finalized' => true]);
            $this->assertTrue(app(FeatureConnectionStatus::class)->status($feature, 'gpt-5-nano')['connected']);
            $this->actingAs($this->admin())->getJson($url.'/'.$receipt['request_id'])->assertNotFound();
            $this->actingAs($admin);
        }
        $this->assertSame($pmpBefore, app(PmpExamSettings::class)->get());
        $this->assertDatabaseCount('ai_editorial_drafts', 0);
        $this->assertDatabaseCount('pmp_exam_attempts', 0);
        Http::assertSentCount(4);
        foreach (['synthetic-daily-secret', 'synthetic-pmp-secret'] as $key) {
            Http::assertSent(fn ($request) => str_ends_with($request->url(), '/responses') && $request->hasHeader('Authorization', 'Bearer '.$key));
        }
        // Screening is a Responses classifier call made with the dedicated Daily Challenge key.
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/responses') && str_contains($request->body(), '"allowed"') && $request->hasHeader('Authorization', 'Bearer synthetic-daily-secret'));
    }

    public function test_shared_openai_primary_can_be_assigned_to_daily_operations_and_diagnostics_use_that_key(): void
    {
        $this->configureGenerationDiagnostic();
        config()->set('pm-ai.daily_challenge_api_key', null);
        DB::table('ai_features')->updateOrInsert(['code' => 'daily_challenge_review'], ['enabled' => true, 'model' => 'gpt-5-nano', 'created_at' => now(), 'updated_at' => now()]);
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');
        $key = DB::table('ai_workspace_credentials')->insertGetId([
            'slot' => 'api_key', 'provider_id' => $provider, 'name' => 'Shared Responses', 'suffix' => 'cret', 'secret_encrypted' => \Illuminate\Support\Facades\Crypt::encryptString('synthetic-shared-secret'),
            'enabled' => true, 'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $moderation = DB::table('ai_workspace_credentials')->insertGetId([
            'slot' => 'post_check_api_key', 'provider_id' => $provider, 'name' => 'Isolated moderation', 'suffix' => 'cret', 'secret_encrypted' => \Illuminate\Support\Facades\Crypt::encryptString('synthetic-isolated-secret'),
            'enabled' => true, 'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->actingAs($this->admin());
        $routing = app(\App\Domain\AI\Services\AiFeatureRouting::class);
        $this->assertFalse($routing->primaryConfigured('scenario_generate', 'daily_challenge_api_key'));
        $results = [
            'scenario_generate' => ['title' => 'Test', 'summary' => 'Test', 'situation' => 'Test', 'known_facts' => ['One', 'Two'], 'topics' => ['Schedule'], 'difficulty' => 'Moderate', 'focus' => 'Test', 'learner_prompt' => 'Test', 'rubric_criteria' => [['key' => 'a', 'description' => 'Test', 'max_points' => 5], ['key' => 'b', 'description' => 'Test', 'max_points' => 5]]],
            'daily_challenge_review' => ['criteria' => [['key' => 'risk', 'points' => 10, 'evidence' => 'Risk identified']], 'strengths' => ['Risk owner'], 'gaps' => ['Add details'], 'next_actions' => ['Track risk'], 'disclaimer' => 'Educational'],
        ];
        $payload = [];
        Http::fake(function ($request) use (&$payload) {
            if ($classified = self::classifierResponse($request)) return $classified;
            if (str_ends_with($request->url(), '/moderations')) return Http::response(['results' => [['flagged' => false]]]);
            return Http::response(['id' => 'test-shared', 'status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => json_encode($payload)]]]], 'usage' => ['input_tokens' => 50, 'output_tokens' => 30]]);
        });
        foreach ($results as $operation => $payload) {
            $url = '/pmwayadmin/ai/workspace/connection/'.$operation;
            $options = $this->getJson($url)->assertOk()->assertJsonPath('default_name', null)->assertJsonPath('credentials.0.id', (string) $key)->assertJsonPath('credentials.0.shared', true)->assertDontSee('synthetic-shared-secret')->json();
            $this->assertNotContains((string) $moderation, array_column($options['credentials'], 'id'));
            $data = ['credential_id' => $key, 'expected' => 'default', 'primary_model' => 'gpt-5-nano', 'expected_model' => 'gpt-5-nano'];
            $this->putJson($url, [...$data, 'credential_id' => $moderation])->assertUnprocessable();
            $this->putJson($url, $data)->assertOk();
            $this->getJson($url)->assertOk()->assertJsonPath('connection.configured', true)->assertJsonPath('connection.connected', false);
            $diagnostic = '/pmwayadmin/ai/feature-connection/'.($operation === 'scenario_generate' ? 'daily-challenge' : 'daily-challenge-review');
            $receipt = $this->postJson($diagnostic)->assertOk()->assertJsonPath('pending', true)->json();
            $row = DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->first();
            $this->assertNull($row->user_id);
            $snapshot = json_decode($row->routing_snapshot, true);
            $this->assertSame('daily_challenge_api_key', $snapshot[0]['slot']);
            $this->assertSame($key, $snapshot[0]['id']);
            app(AiExecutionService::class)->execute($row->id);
            $this->getJson($diagnostic.'/'.$receipt['request_id'])->assertOk()->assertJsonPath('connected', true);
            $this->assertDatabaseHas('ai_requests', ['id' => $row->id, 'credential_ref' => 'credential:'.$key, 'status' => 'completed', 'final_charge' => 0]);
        }
        $this->assertDatabaseHas('ai_workspace_credentials', ['id' => $key, 'slot' => 'api_key']);
        $this->assertDatabaseCount('ai_editorial_drafts', 0);
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/responses') && $request->hasHeader('Authorization', 'Bearer synthetic-shared-secret'));
        // Screening is a Responses classifier call made with the same shared operation key.
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/responses') && str_contains($request->body(), '"allowed"') && $request->hasHeader('Authorization', 'Bearer synthetic-shared-secret'));
        Http::assertNotSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer synthetic-isolated-secret'));
    }

    public function test_career_review_diagnostics_use_synthetic_data_and_do_not_charge_members(): void
    {
        $this->configureGenerationDiagnostic();
        $results = [
            'resume_analyze' => ['score' => 75, 'strengths' => ['Clear experience'], 'improvements' => ['Add detail'], 'role_alignment' => 'Relevant', 'disclaimer' => 'Educational'],
            'resume_rewrite' => ['suggested_text' => 'Coordinated project risk reviews.', 'reason' => 'Concise wording'],
            'interview_answer_review' => ['has_substantive_answer' => true, 'summary' => 'Clear approach', 'strengths' => ['Risk owner'], 'improvements' => ['Add outcome'], 'suggested_answer' => 'Track risk mitigation.', 'criteria' => array_fill_keys(['relevance', 'accuracy', 'reasoning', 'communication'], ['points' => 7, 'evidence' => 'Identifies a risk owner.'])],
        ];
        $payload = [];
        Http::fake(function ($request) use (&$payload) {
            if ($classified = self::classifierResponse($request)) return $classified;
            if (str_ends_with($request->url(), '/moderations')) return Http::response(['results' => [['flagged' => false]]]);
            return Http::response(['id' => 'synthetic-review', 'status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => json_encode($payload)]]]], 'usage' => ['input_tokens' => 50, 'output_tokens' => 30]]);
        });
        foreach ($results as $code => $result) {
            $payload = $result;
            DB::table('ai_features')->where('code', $code)->update(['enabled' => true, 'model' => 'gpt-5-nano']);
            $url = '/pmwayadmin/ai/feature-connection/'.$code;
            $receipt = $this->actingAs($this->admin())->postJson($url)->assertOk()->assertJsonPath('pending', true)->json();
            $row = DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->first();
            $this->assertNull($row->user_id);
            app(AiExecutionService::class)->execute($row->id);
            $this->getJson($url.'/'.$receipt['request_id'])->assertOk()->assertJsonPath('connected', true);
            $this->assertDatabaseHas('ai_requests', ['id' => $row->id, 'status' => 'completed', 'final_charge' => 0]);
        }
    }

    public function test_daily_review_unknown_outcome_allows_fresh_budgeted_test_without_reconciliation(): void
    {
        $this->configureGenerationDiagnostic();
        DB::table('ai_features')->updateOrInsert(['code' => 'daily_challenge_review'], [
            'enabled' => true, 'model' => 'gpt-5-nano', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $admin = $this->admin();
        $this->actingAs($admin);
        $url = '/pmwayadmin/ai/feature-connection/daily-challenge-review';
        $envelope = static fn (array $payload) => ['id' => 'synthetic-review', 'status' => 'completed',
            'output' => [['content' => [['type' => 'output_text', 'text' => json_encode($payload)]]]],
            'usage' => ['input_tokens' => 50, 'output_tokens' => 30]];
        Http::fakeSequence()->push($envelope(['allowed' => true]))->push(['error' => ['code' => 'server_error']], 503)
            ->push($envelope(['allowed' => true]))
            ->push($envelope(['criteria' => [['key' => 'risk', 'points' => 8, 'evidence' => 'Risk identified']], 'strengths' => ['Risk awareness'], 'gaps' => ['Specify impact'], 'next_actions' => ['Track risk'], 'disclaimer' => 'Educational feedback']))
            ->push($envelope(['allowed' => true]));
        $first = $this->postJson($url)->assertOk()->assertJsonPath('pending', true)->json('request_id');
        $row = DB::table('ai_requests')->where('request_uuid', $first)->first();
        app(AiExecutionService::class)->execute($row->id);
        $this->getJson($url.'/'.$first)->assertOk()->assertJsonPath('code', 'PROVIDER_STATUS_UNKNOWN')->assertJsonPath('request_id', $first);
        Http::assertSentCount(2);
        $this->assertDatabaseHas('ai_requests', ['id' => $row->id, 'status' => 'provider_status_unknown', 'input_tokens' => 50, 'output_tokens' => 30]);
        $this->assertTrue(DB::table('ai_request_budget_allocations')->where('request_id', $row->id)->where('finalized', false)->exists());
        $second = $this->postJson($url)->assertOk()->assertJsonPath('pending', true)->json('request_id');
        $this->assertNotSame($first, $second);
        $this->postJson($url)->assertOk()->assertJsonPath('request_id', $second);
        Http::assertSentCount(2);
        $fresh = DB::table('ai_requests')->where('request_uuid', $second)->first();
        app(AiExecutionService::class)->execute($fresh->id);
        $this->getJson($url.'/'.$second)->assertOk()->assertJsonPath('connected', true);
        Http::assertSentCount(5);
        // The second diagnostic succeeds without claiming that the earlier cost is known.
        $this->assertDatabaseHas('ai_requests', ['id' => $row->id, 'status' => 'provider_status_unknown']);
        $this->assertTrue(DB::table('ai_request_budget_allocations')->where('request_id', $row->id)->where('finalized', false)->exists());
        $this->getJson($url.'/'.$first)->assertOk()->assertJsonPath('code', 'PROVIDER_STATUS_UNKNOWN');
        $this->assertTrue(app(FeatureConnectionStatus::class)->status('daily-challenge-review', 'gpt-5-nano')['connected']);
        // Optional, authorized financial settlement remains independent of testing.
        $this->postJson('/pmwayadmin/ai/requests/'.$first.'/refund-unknown', ['reason' => 'Confirmed provider outcome in billing records.', 'upstream_reconciled' => false])->assertUnprocessable();
        $this->postJson('/pmwayadmin/ai/requests/'.$first.'/refund-unknown', ['reason' => 'Confirmed provider outcome in billing records.', 'upstream_reconciled' => true])->assertOk();
        $this->assertDatabaseHas('ai_requests', ['id' => $row->id, 'status' => 'failed', 'error_code' => 'RECONCILED_NO_DELIVERABLE']);
        $this->assertFalse(DB::table('ai_request_budget_allocations')->where('request_id', $row->id)->where('finalized', false)->exists());
        $this->assertTrue(DB::table('ai_request_budget_allocations')->where('request_id', $row->id)->where('actual_usd', '>', 0)->exists());
        $this->assertTrue(app(FeatureConnectionStatus::class)->status('daily-challenge-review', 'gpt-5-nano')['connected']);
    }

    public function test_generation_connection_respects_budget_and_does_not_send_when_disabled(): void
    {
        $this->configureGenerationDiagnostic();
        config()->set('pm-ai.global_daily_budget_usd', 0);
        Http::fake();
        $this->actingAs($this->admin())->postJson('/pmwayadmin/ai/feature-connection/pmp')->assertOk()->assertJsonPath('code', 'BUDGET_NOT_CONFIGURED');
        config()->set('pm-ai.enabled', false);
        $this->postJson('/pmwayadmin/ai/feature-connection/daily-challenge')->assertOk()->assertJsonPath('code', 'FEATURE_DISABLED');
        $this->assertDatabaseCount('ai_requests', 0);
        Http::assertNothingSent();
    }


    public function test_diagnostic_throttle_is_independent_for_each_feature_and_action(): void
    {
        config()->set('pm-ai.daily_challenge_api_key', null);
        config()->set('pm-ai.api_key', null);
        config()->set('pm-ai.post_check_api_key', null);
        config()->set('pm-ai.post_check_provider', 'responses');
        Http::fake();
        $this->actingAs($this->admin());
        $daily = '/pmwayadmin/ai/feature-connection/daily-challenge';
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson($daily)->assertOk();
        }
        $this->postJson($daily)->assertStatus(429)->assertHeader('Retry-After');
        $this->postJson('/pmwayadmin/ai/feature-connection/pmp')->assertOk();
        $this->postJson('/pmwayadmin/ai/feature-connection/feed-moderation')->assertNotFound();
        $this->postJson('/pmwayadmin/ai/feed-moderation/test')->assertNotFound();
        $this->postJson('/pmwayadmin/ai/insights/connection-test', ['provider' => 'openai'])->assertOk();
        $this->getJson('/pmwayadmin/ai/insights/connection-test/11111111-1111-4111-8111-111111111111')->assertNotFound();
        Http::assertNothingSent();
        $this->travel(61)->seconds();
        $this->postJson($daily)->assertOk();
    }

}
