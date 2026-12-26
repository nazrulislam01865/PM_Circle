<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiCreditService;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiGateway;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\DailyChallenge\Jobs\QueueDailyChallengeReview;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Models\Scenario;
use App\Models\ScenarioResponse;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

final class MemberAllowanceBoundaryTest extends TestCase
{
    use RefreshDatabase;

    private User $member;
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Queue::fake();
        Http::preventStrayRequests();
        config(['pm-ai.enabled' => true, 'pm-ai.allowed_models' => ['gpt-5-nano'],
            'pm-ai.api_key' => 'synthetic-unused-key', 'pm-ai.daily_challenge_api_key' => 'synthetic-daily-test-key',
            'pm-ai.global_daily_budget_usd' => 10, 'pmwaypoint.release_stage' => 'free']);
        $this->seed(DailyChallengeAiSeeder::class);
        DB::table('daily_challenge_settings')->where('id', 1)->update(['enabled' => true, 'auto_review' => true]);
        $this->admin = User::factory()->create(['is_admin' => true]);
        $this->member = User::factory()->create(['onboarding_step' => 3]);
        // A synthetic paid member also exercises legacy paid API aliases.
        $plan = DB::table('plans')->where('code', 'plus')->value('id') ?? DB::table('plans')->insertGetId([
            'code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->where('plan_id', $plan)->where('active', true)->value('id') ?? DB::table('plan_prices')->insertGetId([
            'plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $this->member->id, 'plan_price_id' => $price, 'status' => 'active',
            'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        foreach (['scenario_review', 'scenario_comment_review'] as $feature) {
            DB::table('ai_features')->updateOrInsert(['code' => $feature], ['enabled' => true, 'min_plan' => 'plus',
                'model' => 'gpt-5-nano', 'credit_tariff' => 1, 'tariff_version' => 1,
                'max_input_chars' => 10000, 'max_output_tokens' => 500, 'prompt_version' => 1,
                'created_at' => now(), 'updated_at' => now()]);
            DB::table('ai_prompt_versions')->updateOrInsert(['feature_code' => $feature, 'version' => 1], [
                'template' => 'Evaluate the educational scenario answer against the rubric.', 'evaluation_reference' => 'test-scenario',
                'output_schema' => json_encode(app(AiFeatureCatalog::class)->schema($feature), JSON_THROW_ON_ERROR),
                'schema_version' => $feature.'-test-v1', 'published_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        }
        app(AiCreditService::class)->grant($this->member->id, 'test', 'legacy-scenario-test', 10);
        $this->publish(ModuleAccess::baseline());
    }

    private function publish(array $matrix): void
    {
        DB::table('membership_module_access')->where('id', 1)
            ->update(['published' => json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
    }

    private function rule(string $feature, int $responses): void
    {
        $this->actingAs($this->admin)->putJson('/pmwayadmin/ai/usage-management/request-allowances', [
            'user_id' => $this->member->id, 'enabled' => true,
            'feature' => $feature, 'period' => 'day', 'responses' => $responses, 'reason' => 'Allowance boundary fixture',
        ])->assertOk();
    }

    private function answer(bool $daily = false): ScenarioResponse
    {
        $scenario = Scenario::create([
            'slug' => (string) Str::uuid(), 'title' => 'Review an educational scenario',
            'summary' => 'Review', 'situation' => 'A project receives a new change request.',
            'known_facts' => ['Change needs approval'], 'topics' => ['Change control'], 'focus' => 'Change control',
            'status' => 'published', 'published_at' => now(), 'daily_slot' => $daily ? now('Asia/Dhaka')->toDateString() : null,
        ]);
        DB::table('scenario_rubric_versions')->insert([
            'scenario_id' => $scenario->id, 'version' => 1,
            'criteria_json' => json_encode([['key' => 'impact', 'description' => 'Assess the impact', 'max_points' => 10]], JSON_THROW_ON_ERROR),
            'max_score' => 10, 'created_at' => now(), 'updated_at' => now(),
        ]);
        return $scenario->responses()->create(['user_id' => $this->member->id, 'body' => 'Assess the change and secure approval.',
            'ai_review_status' => $daily ? 'queued' : null]);
    }

    private function review(string $feature, ScenarioResponse $answer)
    {
        return $this->actingAs($this->member)->postJson('/ai/requests', [
            'feature' => $feature, 'subject' => ['response_id' => $answer->id],
            'client_request_key' => (string) Str::uuid(), 'accepted_max_credits' => 1,
        ]);
    }

    public function test_custom_plan_group_quotas_and_explicit_grants_apply_on_actual_member_requests(): void
    {
        $id = DB::table('plans')->insertGetId(['code'=>'studio','name'=>'Studio','active'=>true,'first_published_at'=>now()]);
        $price = DB::table('plan_prices')->insertGetId(['plan_id'=>$id, 'months'=>1, 'amount_minor'=>1000, 'currency'=>'BDT','version'=>1,'active'=>true]);
        DB::table('subscriptions')->where('user_id', $this->member->id)->update(['plan_price_id'=>$price]);
        $this->app->forgetScopedInstances();
        $form = ['plan'=>'studio', 'enabled'=>true, 'feature'=>'group:scenario', 'period'=>'week','responses'=>1,
            'output_tokens'=>4000,'reason'=>'Approve one scenario review per week.'];
        $this->actingAs($this->member)->putJson('/pmwayadmin/ai/usage-management/request-allowances', $form)->assertForbidden();
        $this->actingAs($this->admin)->putJson('/pmwayadmin/ai/usage-management/request-allowances', $form)->assertOk();
        // Neither unrelated plan nor legacy Free ceilings may silently block Studio.
        $this->putJson('/pmwayadmin/ai/usage-management/request-allowances', ['plan'=>'free','feature'=>'all','responses'=>0]+$form)->assertOk();
        $this->putJson('/pmwayadmin/ai/usage-management/request-allowances', ['plan'=>'pro','feature'=>'all','responses'=>0]+$form)->assertOk();
        $this->getJson('/pmwayadmin/ai/usage-management/request-allowances?plan=studio')->assertOk()
            ->assertJsonPath('policies.0.period','week');
        $this->putJson('/pmwayadmin/ai/usage-management/request-allowances', ['user_id'=>$this->member->id]+$form)->assertUnprocessable();
        $this->putJson('/pmwayadmin/ai/usage-management/request-allowances', ['plan'=>'madeup']+$form)->assertUnprocessable();
        $first = $this->answer();
        $this->review('scenario_review',$first)->assertForbidden()->assertJsonPath('code','NOT_ENTITLED');
        $matrix = ModuleAccess::baseline();
        $matrix['daily']['studio'] = $matrix['scenario_ai']['studio'] = true;
        $matrix['scenario']['studio'] = [1];
        $this->publish($matrix);
        $this->review('scenario_review',$first)->assertAccepted();
        $this->review('scenario_comment_review',$this->answer())->assertTooManyRequests()->assertJsonPath('code','MEMBER_PERIOD_LIMIT_REACHED');
        $this->rule('group:scenario',0);
        $this->review('scenario_review',$this->answer())->assertTooManyRequests();
        $this->assertDatabaseCount('ai_requests',1);
        Http::assertNothingSent();
    }

    public function test_daily_review_cannot_be_requested_through_legacy_scenario_routes(): void
    {
        $answer = $this->answer(daily: true);
        $this->rule('daily_challenge_review', 0);
        $beforeWallet = app(AiCreditService::class)->balance($this->member->id);
        $this->review('scenario_review', $answer)->assertNotFound()->assertJsonPath('code', 'SUBJECT_NOT_ACCESSIBLE');
        $this->review('scenario_comment_review', $answer)->assertNotFound()->assertJsonPath('code', 'SUBJECT_NOT_ACCESSIBLE');
        // Only the canonical automatic job can assess the first Daily Challenge answer.
        (new QueueDailyChallengeReview($answer->id))->handle(app(AiGateway::class), app(DailyChallengeSettings::class));
        $this->assertDatabaseHas('scenario_responses', ['id' => $answer->id, 'body' => $answer->body,
            'ai_review_status' => 'failed', 'ai_review_error_code' => 'MEMBER_PERIOD_LIMIT_REACHED']);
        $this->assertDatabaseCount('ai_requests', 0);
        $this->assertDatabaseCount('ai_request_allocations', 0);
        $this->assertSame($beforeWallet, app(AiCreditService::class)->balance($this->member->id));
        Http::assertNothingSent();
    }

    public function test_standard_scenario_group_and_plan_gate_stay_independent_from_daily_allowance(): void
    {
        $this->rule('daily_challenge_review', 0);
        $this->rule('group:scenario', 1);
        $first = $this->answer();
        $this->review('scenario_review', $first)->assertAccepted();
        $this->assertDatabaseHas('ai_requests', ['subject_id' => $first->id, 'feature_code' => 'scenario_review', 'status' => 'queued']);
        $beforeWallet = app(AiCreditService::class)->balance($this->member->id);
        $second = $this->answer();
        $this->review('scenario_comment_review', $second)->assertStatus(429)->assertJsonPath('code', 'MEMBER_PERIOD_LIMIT_REACHED');
        // No quota override grants access when the published plan disables the scenario library.
        $this->rule('group:scenario', 10);
        $matrix = ModuleAccess::baseline();
        $matrix['scenario'][1] = [];
        $this->publish($matrix);
        $this->review('scenario_review', $second)->assertForbidden()->assertJsonPath('code', 'NOT_ENTITLED');
        $this->assertDatabaseCount('ai_requests', 1);
        $this->assertDatabaseCount('ai_request_allocations', 1);
        $this->assertSame($beforeWallet, app(AiCreditService::class)->balance($this->member->id));
        Http::assertNothingSent();
    }

    public function test_global_module_switches_override_even_generous_member_allowances_on_direct_routes(): void
    {
        $this->rule('all', 100);
        $this->actingAs($this->admin)->put('/pmwayadmin/module-control', [
            'version' => 0, 'modules' => array_fill_keys(['courses', 'exams', 'resume', 'daily_challenge', 'interview', 'newsroom'],
                ['public' => true, 'members' => false]),
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->actingAs($this->member);
        $cases = [
            ['pmp_explain', ['attempt_id' => 1, 'question_id' => 1]],
            ['pmp_followup', ['attempt_id' => 1, 'question_id' => 1]],
            ['lesson_ai_assistant', ['course_slug' => 'fixture', 'lesson_key' => str_repeat('f', 64)]],
            ['ask_ai', []],
            ['course_starting_point', ['starting_point'=>['level'=>'Beginner','topic'=>'Project management',
                'goal'=>'Understand the fundamentals','weekly_hours'=>1,'access'=>'free']]],
            ['resume_analyze', ['resume_id'=>1]],
            ['resume_rewrite', ['resume_id'=>1,'section'=>'Skills']],
            ['interview_answer_review', ['answer_id'=>1,'answer_revision'=>str_repeat('f',64)]],
        ];
        foreach ($cases as [$feature, $subject]) {
            \Illuminate\Support\Facades\RateLimiter::clear(md5('member-ai-submit'.$this->member->getAuthIdentifier()));
            $this->postJson('/ai/requests', ['feature' => $feature, 'subject' => $subject,
                'client_request_key' => (string) Str::uuid(), 'accepted_max_credits' => 100, 'consent' => true,
            ])->assertStatus(503)->assertJsonPath('code', 'FEATURE_DISABLED');
        }
        (new QueueDailyChallengeReview($answer = $this->answer(daily: true)->id))->handle(app(AiGateway::class), app(DailyChallengeSettings::class));
        $this->assertDatabaseHas('scenario_responses', ['id' => $answer, 'ai_review_error_code' => 'FEATURE_DISABLED']);
        $this->getJson('/newsroom')->assertStatus(503);
        config(['insights.enabled' => true]);
        $this->getJson('/insights')->assertStatus(503);
        $this->getJson('/insights/existing-article')->assertStatus(503);
        $this->getJson('/pm-trends')->assertStatus(503);
        $this->assertNull(\App\Support\Admin\PageVisibility::blocked(\App\Support\Admin\ModuleControl::rules(), '/dashboard/features/insights'));
        config(['insights.enabled' => false]);
        $this->get('/insights')->assertRedirect(\App\Support\ApplicationPath::url('/newsroom'));
        $this->getJson('/insights/example/comments')->assertNotFound();
        $this->assertDatabaseCount('ai_requests', 0);
        $this->assertDatabaseCount('ai_request_allocations', 0);
        $this->assertSame(10, app(AiCreditService::class)->balance($this->member->id)['available']);
        Http::assertNothingSent();
    }

    public function test_admin_editorial_features_do_not_leak_into_member_allowances(): void
    {
        $path = '/pmwayadmin/ai/usage-management/request-allowances';
        $features = $this->actingAs($this->admin)->getJson($path)->assertOk()->json('features');
        foreach (['newsletter_scan', 'newsletter_write', 'trend_draft', 'scenario_generate', 'course_outline', 'course_lesson_draft'] as $feature) {
            self::assertNotContains($feature, $features);
            $this->actingAs($this->admin)->putJson($path, ['enabled' => true, 'feature' => $feature, 'period' => 'day',
                'responses' => 1, 'reason' => 'Staff feature cannot be granted'])->assertUnprocessable()->assertJsonValidationErrors('feature');
            $this->actingAs($this->member)->postJson('/ai/requests', ['feature' => $feature,
                'client_request_key' => (string) Str::uuid(), 'accepted_max_credits' => 1])->assertUnprocessable()->assertJsonValidationErrors('feature');
        }
        // Real generation entry points remain admin-only even for a valid subscription.
        $this->postJson('/pmwayadmin/newsroom/drafts', [])->assertForbidden();
        $this->postJson('/pmwayadmin/ai/insights/drafts', [])->assertForbidden();
        $this->assertDatabaseCount('ai_requests', 0);
        $this->assertDatabaseCount('ai_request_allocations', 0);
        Http::assertNothingSent();
    }
}
