<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Services\AiCreditService;
use App\Domain\AI\Services\AiExecutionService;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\LessonAiContext;
use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

final class LessonAiAssistantTest extends TestCase
{
    use RefreshDatabase;

    private User $member;
    private LearningCourse $course;
    private array $subject;

    protected function setUp(): void
    {
        parent::setUp();
        Queue::fake();
        config()->set('pm-ai.enabled', true);
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        config()->set('pm-ai.api_key', 'test-never-sent');
        config()->set('pm-ai.global_daily_budget_usd', 10);
        config()->set('pm-ai.hard_chat_daily', 100);
        config()->set('pm-ai.hard_chat_cycle', 100);
        config()->set('pm-ai.hard_chat_conversation', 20);
        config()->set('pm-ai.hard_chat_concurrent', 3);
        $this->member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $plan = DB::table('plans')->insertGetId(['code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->insertGetId(['plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $this->member->id, 'plan_price_id' => $price, 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29), 'created_at' => now(), 'updated_at' => now()]);
        $this->course = LearningCourse::query()->create([
            'slug' => 'lesson-ai-test', 'title' => 'Course', 'summary' => 'Summary', 'overview' => 'Overview', 'category' => 'Project Management', 'level' => 'Beginner', 'minutes' => 30, 'thumbnail' => 1, 'access_tier' => 'free', 'is_published' => true,
            'objectives' => ['Learn planning'], 'outline' => [['title' => 'Introduction', 'topics' => ['Planning', 'Delivery']]],
            'lessons' => [
                ['uid' => (string) Str::uuid(), 'title' => 'Planning', 'body' => "Worked example\nInspect feedback before ordering reports.", 'reading_sections' => [['heading' => 'Worked example', 'body' => 'Inspect feedback before ordering reports.']]],
                ['uid' => (string) Str::uuid(), 'title' => 'Delivery', 'body' => 'Other lesson content.'],
            ],
        ]);
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $this->member->id, 'course_slug' => $this->course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $this->subject = ['course_slug' => $this->course->slug, 'lesson_key' => app(CourseLessonProgress::class)->lessons($this->course)[0]['key']];
        DB::table('ai_features')->where('code', AiFeatureCatalog::LESSON_ASSISTANT)->update(['enabled' => true, 'credit_tariff' => 2, 'max_output_tokens' => 500]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => '0.40', 'cached_input_usd_per_m' => '0.10', 'output_usd_per_m' => '1.60', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_chat_limit_policies')->insert(['version' => 1, 'plan_code' => 'plus', 'feature_scope' => 'feature:ask_ai', 'max_daily' => 5, 'max_cycle' => 40, 'max_per_conversation' => 10, 'max_concurrent' => 3, 'enabled' => true, 'active_from_utc' => now()->subDay(), 'created_at' => now(), 'updated_at' => now()]);
        app(AiCreditService::class)->grant($this->member->id, 'test', 'lesson-test-grant', 10, now()->addWeek());
    }

    public function test_free_course_allowance_includes_legacy_lesson_client_and_excludes_separate_general_chat(): void
    {
        \Illuminate\Support\Facades\Http::preventStrayRequests();
        config(['pmwaypoint.release_stage' => 'free']);
        DB::table('subscriptions')->where('user_id', $this->member->id)->update(['ends_at' => now()->subDay()]);
        $matrix = \App\Domain\Billing\Queries\ModuleAccess::baseline();
        $matrix['lesson_ai'][0] = true;
        DB::table('membership_module_access')->where('id', 1)->update(['published' => json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(\App\Domain\Billing\Queries\ModuleAccess::class)->forget();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active']);
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/usage-management/request-allowances', [
            'enabled' => true, 'feature' => 'group:course', 'period' => 'week', 'responses' => 1, 'reason' => 'Weekly course test',
        ])->assertOk();
        // A historical recommendation is a distinct action but consumes the same group allowance.
        $row = ['user_id' => $this->member->id, 'feature_code' => 'course_starting_point', 'request_uuid' => (string) Str::uuid(),
            'subject_type' => null, 'status' => 'completed', 'model' => 'fixture', 'payload_encrypted' => 'fixture',
            'created_at' => now(), 'updated_at' => now(), 'output_tokens' => 15];
        DB::table('ai_requests')->insert($row);
        $payload = [...$this->input(), 'feature' => 'ask_ai'];
        $this->actingAs($this->member)->postJson('/ai/requests', $payload)->assertStatus(429)->assertJsonPath('code', 'MEMBER_PERIOD_LIMIT_REACHED');
        $this->assertDatabaseCount('ai_requests', 1);
        $this->assertDatabaseCount('ai_request_allocations', 0);
        // Older standalone Ask AI, without lesson context, is not a Course Assistant request.
        DB::table('ai_requests')->where('request_uuid', $row['request_uuid'])->update(['feature_code' => 'ask_ai']);
        $receipt = $this->postJson('/ai/requests', $payload)->assertAccepted()->json();
        $this->postJson('/ai/requests', $payload)->assertAccepted()->assertJsonPath('request_id', $receipt['request_id']);
        $this->postJson('/ai/requests', $this->input())->assertStatus(429)->assertJsonPath('code', 'MEMBER_PERIOD_LIMIT_REACHED');
        $this->assertDatabaseHas('ai_requests', ['request_uuid' => $receipt['request_id'], 'feature_code' => 'lesson_ai_assistant']);
        $this->assertDatabaseCount('ai_request_allocations', 1);
        \Illuminate\Support\Facades\Http::assertNothingSent();
    }

    public function test_admin_course_policy_uses_each_effective_plan_and_publishing_unlocks_the_funded_free_member_route(): void
    {
        $this->withoutVite();
        \Illuminate\Support\Facades\Http::preventStrayRequests();
        $feature = AiFeatureCatalog::LESSON_ASSISTANT;
        $page = '/pmwayadmin/ai/course-assistant-settings';
        $matrixPage = '/pmwayadmin/module-access';
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]);
        DB::table('subscriptions')->where('user_id', $this->member->id)->update(['ends_at' => now()->subDay()]);
        $this->actingAs($admin)->get($page)->assertOk()->assertInertia(fn ($p) => $p
            ->missing('lessonPlanChoices')->where('lessonEligibility.published', false)
            ->where('lessonEligibility.plans.0', ['code'=>'free','name'=>'Free','eligible'=>false])
            ->where('lessonEligibility.plans.1.eligible',true)->where('lessonEligibility.plans.2.eligible',true));
        $this->get($matrixPage.'?feature=lesson_ai')->assertOk()->assertInertia(fn($p) => $p->where('initialFeature','lesson_ai'));
        $this->actingAs($this->member)->getJson($this->sessionUrl())->assertForbidden();
        $matrix = \App\Domain\Billing\Queries\ModuleAccess::baseline();
        $matrix['lesson_ai'] = [true,false,true];
        $rev = \App\Domain\AI\Services\AiAllowancePolicy::revision(\App\Domain\AI\Services\AiAllowancePolicy::current());
        $form = ['allowance_revision'=>$rev, 'matrix'=>$matrix];
        $this->actingAs($admin)->put($matrixPage, $form + ['action'=>'draft','revision'=>0])->assertSessionHasNoErrors();
        $this->actingAs($this->member)->postJson('/ai/requests', $this->input())->assertForbidden();
        $this->actingAs($admin)->put($matrixPage, $form + ['action'=>'publish','revision'=>1])->assertSessionHasNoErrors();
        $this->get($page)->assertOk()->assertInertia(fn($p) => $p->where('lessonEligibility.published',true)
            ->where('lessonEligibility.plans.0.eligible',true)->where('lessonEligibility.plans.1.eligible',false)
            ->where('lessonEligibility.plans.2.eligible',true));
        // An old settings client cannot override the published row through an unrelated save.
        $this->putJson($page, ['enabled'=>true,'min_plan'=>'pro'])->assertUnprocessable()->assertJsonValidationErrors('min_plan');
        $this->put($page, ['enabled'=>true])->assertSessionHasNoErrors();
        $this->actingAs($this->member)->getJson($this->sessionUrl())->assertOk();
        $receipt = $this->postJson('/ai/requests',$this->input())->assertAccepted()->json();
        $this->assertDatabaseHas('ai_requests',['user_id'=>$this->member->id,'feature_code'=>$feature]);
        // An already-queued answer cannot use a newly revoked Free permission.
        $matrix['lesson_ai'][0] = false;
        $this->actingAs($admin)->put($matrixPage, ['allowance_revision'=>$rev, 'matrix'=>$matrix, 'action'=>'publish', 'revision'=>2])->assertSessionHasNoErrors();
        $this->mock(AiProvider::class, fn ($mock) => $mock->shouldNotReceive('generate'));
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->actingAs($this->member)->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status','failed')->assertJsonPath('credits_charged',0);
        $this->getJson($this->sessionUrl())->assertForbidden();
        \Illuminate\Support\Facades\Http::assertNothingSent();
    }

    public function test_existing_custom_plan_restriction_is_never_silently_widened(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]);
        $custom = 'studio';
        DB::table('plans')->insert(['code'=>$custom, 'name'=>'Studio', 'active'=>true,'first_published_at'=>now()]);
        $access = \App\Domain\Billing\Queries\ModuleAccess::baseline();
        $access['lesson_ai'] = [true,true,true,$custom=>true];
        DB::table('membership_module_access')->where('id',1)->update(['published'=>json_encode($access, JSON_THROW_ON_ERROR), 'revision'=>3]);
        DB::table('ai_features')->where('code',AiFeatureCatalog::LESSON_ASSISTANT)->update(['min_plan'=>$custom]);
        $url = '/pmwayadmin/ai/course-assistant-settings';
        $this->actingAs($admin)->get($url)->assertOk()->assertInertia(fn($p)=>$p->where('lessonEligibility.restriction',$custom)
            ->where('lessonEligibility.plans.1.eligible',false)->where('lessonEligibility.plans.3.code',$custom)
            ->where('lessonEligibility.plans.3.eligible',true));
        $this->put($url,['enabled'=>true])->assertSessionHasNoErrors();
        $this->putJson($url,['enabled'=>true,'min_plan'=>'plus'])->assertUnprocessable();
        $this->actingAs($this->member)->postJson('/ai/requests',$this->input())->assertForbidden();
        $adopt = ['adopt_published_policy'=>$custom,'policy_revision'=>3];
        $this->putJson($url,$adopt)->assertForbidden();
        $role = \App\Models\AdminRole::create(['name'=>'Course settings only','level'=>10,'permissions'=>['courses.view','courses.manage','ai_workspace.view','ai_workspace.manage']]);
        $staff = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now(),'admin_role_id'=>$role->id]);
        $this->actingAs($staff)->putJson($url,$adopt)->assertForbidden();
        $this->actingAs($admin)->putJson($url,[...$adopt,'policy_revision'=>2])->assertUnprocessable();
        $this->assertDatabaseHas('ai_features',['code'=>AiFeatureCatalog::LESSON_ASSISTANT,'min_plan'=>$custom]);
        $this->put($url,$adopt)->assertSessionHasNoErrors();
        $this->get($url)->assertInertia(fn($p)=>$p->where('lessonEligibility.restriction',null)->where('lessonEligibility.plans.0.eligible',true)
            ->where('lessonEligibility.plans.1.eligible',true)->where('lessonEligibility.plans.3.eligible',true));
        $this->putJson($url,$adopt)->assertUnprocessable();
        $this->assertDatabaseCount('ai_requests',0);
    }

    private function sessionUrl(?array $subject = null): string
    {
        return '/ai/lesson-session?'.http_build_query($subject ?? $this->subject);
    }

    private function input(): array
    {
        return ['client_request_key' => (string) Str::uuid(), 'feature' => AiFeatureCatalog::LESSON_ASSISTANT, 'subject' => [...$this->subject, 'language' => 'bn'], 'message' => 'Explain in simple Bangla', 'accepted_max_credits' => 2];
    }

    public function test_status_and_session_reads_do_not_consume_submission_throttle(): void
    {
        $this->actingAs($this->member);
        $input = $this->input();
        $receipt = $this->postJson('/ai/requests', $input)->assertAccepted()->json();
        for ($i = 0; $i < 10; $i++) {
            $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk();
            $this->getJson($this->sessionUrl())->assertOk();
        }
        $this->postJson('/ai/requests', $input)->assertAccepted()->assertJsonPath('request_id', $receipt['request_id']);
        $this->assertDatabaseCount('ai_requests', 1);
    }

    public function test_session_requires_enrollment_and_valid_lesson_identity(): void
    {
        $other = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($other)->getJson($this->sessionUrl())->assertNotFound();
        $this->actingAs($this->member)->getJson($this->sessionUrl([...$this->subject, 'lesson_key' => str_repeat('a', 64)]))->assertNotFound();
        $this->getJson($this->sessionUrl())->assertOk()->assertJsonPath('credits', 2)->assertJsonPath('conversation_id', null);
        $this->assertDatabaseCount('ai_conversations', 0);
    }

    public function test_reference_cache_uses_nested_content_version_and_rechecks_access(): void
    {
        config(['cache.default' => 'array']);
        $context = app(LessonAiContext::class);
        [, $first] = $context->authorized($this->member, $this->subject);
        $this->assertSame('Inspect feedback before ordering reports.', $first['reading_sections'][0]['body']);
        $lessons = $this->course->lessons;
        $lessons[0]['reading_sections'][0]['body'] = 'Updated authorized reference.';
        $this->course->update(['lessons' => $lessons]);
        [, $updated] = $context->authorized($this->member, $this->subject);
        $this->assertSame('Updated authorized reference.', $updated['reading_sections'][0]['body']);
        $other = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($other)->getJson($this->sessionUrl())->assertNotFound();
    }

    public function test_idempotent_request_saved_history_and_cross_lesson_isolation(): void
    {
        $this->actingAs($this->member);
        $input = $this->input();
        $receipt = $this->postJson('/ai/requests', $input)->assertAccepted()->json();
        $this->postJson('/ai/requests', $input)->assertAccepted()->assertJsonPath('request_id', $receipt['request_id']);
        $this->assertDatabaseCount('ai_requests', 1);
        $this->getJson($this->sessionUrl())->assertOk()->assertJsonPath('pending.request_id', $receipt['request_id']);
        $this->postJson('/ai/requests', [...$this->input(), 'conversation_id' => $receipt['conversation_id']])->assertConflict()->assertJsonPath('code', 'CONVERSATION_BUSY');
        $otherSubject = [...$this->subject, 'lesson_key' => app(CourseLessonProgress::class)->lessons($this->course)[1]['key']];
        $this->postJson('/ai/requests', [...$this->input(), 'subject' => $otherSubject, 'conversation_id' => $receipt['conversation_id']])->assertNotFound();
        $this->postJson('/ai/requests', [...$this->input(), 'subject' => [], 'conversation_id' => $receipt['conversation_id']])->assertUnprocessable();
        $context = app(LessonAiContext::class)->resolve($this->member, $input['subject'], $input['message']);
        $this->assertSame(50, strlen($context['subject_type']));
        $this->assertSame('bn', $context['context']['requested_language']);
        $this->assertStringNotContainsString('Other lesson content', json_encode($context));
        $this->app->instance(AiProvider::class, new class implements AiProvider {
            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                \PHPUnit\Framework\Assert::assertSame('bn', $context['context']['requested_language']);
                \PHPUnit\Framework\Assert::assertStringContainsString('MANDATORY RESPONSE LANGUAGE: Write the answer and suggested follow-up questions in natural, simple Bangla', $instructions);
                return ['id' => 'lesson-test-reply', 'model' => $model, 'result' => ['answer' => 'মতামত কাজের অগ্রাধিকার ঠিক করতে সাহায্য করে।', 'nextStep' => 'Worked example', 'references' => [1], 'suggested_followups' => ['কীভাবে এটি প্রয়োগ করব?']], 'input_tokens' => 100, 'cached_tokens' => 0, 'output_tokens' => 50];
            }
        });
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status', 'completed')->assertJsonPath('credits_charged', 2);
        $this->getJson($this->sessionUrl())->assertOk()->assertJsonPath('messages.0.text', $input['message'])->assertJsonPath('messages.1.text', 'মতামত কাজের অগ্রাধিকার ঠিক করতে সাহায্য করে।')->assertJsonPath('pending', null);
        $this->getJson($this->sessionUrl($otherSubject))->assertOk()->assertJsonPath('messages', []);
    }

    public function test_shared_course_wallet_charges_each_reply_until_balance_is_exhausted(): void
    {
        config()->set('pm-ai.shared_assistant_allowance', true);
        DB::table('ai_chat_limit_policies')->where('feature_scope', 'feature:ask_ai')->update(['max_daily' => 1, 'max_cycle' => 1, 'max_per_conversation' => 1]);
        $this->app->instance(AiProvider::class, new class implements AiProvider {
            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                return ['id' => 'lesson-'.Str::uuid(), 'model' => $model, 'result' => ['answer' => 'মতামত কাজের অগ্রাধিকার ঠিক করতে সাহায্য করে।', 'nextStep' => 'Worked example', 'references' => [1], 'suggested_followups' => ['কীভাবে এটি প্রয়োগ করব?']], 'input_tokens' => 100, 'cached_tokens' => 0, 'output_tokens' => 50];
            }
        });
        $gateway = app(\App\Domain\AI\Services\AiGateway::class);
        $wallet = app(AiCreditService::class);
        $conversation = null;
        $this->actingAs($this->member);
        foreach ([8, 6, 4, 2, 0] as $remaining) {
            $receipt = $gateway->submit($this->member, [...$this->input(), ...($conversation ? ['conversation_id' => $conversation] : [])]);
            $conversation = $receipt['conversation_id'];
            $id = DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id');
            app(AiExecutionService::class)->execute($id);
            $this->assertDatabaseHas('ai_requests', ['id' => $id, 'status' => 'completed', 'final_charge' => 2]);
            $this->assertSame($remaining, $wallet->balance($this->member->id)['available']);
            $this->getJson($this->sessionUrl())->assertOk()->assertJsonPath('credits_available', $remaining);
        }
        try {
            $gateway->submit($this->member, [...$this->input(), 'conversation_id' => $conversation]);
            $this->fail('A sixth reply must not be free.');
        } catch (\App\Domain\AI\Support\AiFailure $e) { $this->assertSame('INSUFFICIENT_CREDITS', $e->safeCode); }
        $this->assertSame(10, $wallet->balance($this->member->id)['spent_lifetime']);
        $this->assertSame(0, $wallet->balance($this->member->id)['reserved']);
        $this->assertDatabaseCount('ai_requests', 5);
    }

    public function test_typed_bangla_request_cannot_publish_or_charge_for_english_reply(): void
    {
        $this->actingAs($this->member);
        $receipt = $this->postJson('/ai/requests', [...$this->input(), 'subject' => $this->subject])->assertAccepted()->json();
        $this->app->instance(AiProvider::class, new class implements AiProvider {
            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                \PHPUnit\Framework\Assert::assertSame('bn', $context['context']['requested_language']);
                return ['id' => 'wrong-language', 'model' => $model, 'result' => ['answer' => 'This answer is in English.', 'nextStep' => 'None', 'references' => [], 'suggested_followups' => []], 'input_tokens' => 100, 'cached_tokens' => 0, 'output_tokens' => 50];
            }
        });
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status', 'failed')->assertJsonPath('code', 'COURSE_AI_LANGUAGE_MISMATCH')->assertJsonPath('credits_charged', 0);
        $this->getJson($this->sessionUrl())->assertOk()->assertJsonPath('messages', [])->assertJsonPath('pending', null);
    }

    public function test_dedicated_configuration_and_legacy_client_cannot_bypass_disabled_feature(): void
    {
        $this->actingAs($this->member);
        DB::table('ai_features')->where('code', AiFeatureCatalog::LESSON_ASSISTANT)->update(['enabled' => false]);
        $this->getJson($this->sessionUrl())->assertStatus(503)->assertJsonPath('code', 'FEATURE_DISABLED');
        $this->postJson('/ai/requests', [...$this->input(), 'feature' => 'ask_ai'])->assertStatus(503)->assertJsonPath('code', 'FEATURE_DISABLED');
        $this->assertDatabaseCount('ai_requests', 0);
        DB::table('ai_features')->where('code', AiFeatureCatalog::LESSON_ASSISTANT)->update(['enabled' => true]);
        $receipt = $this->postJson('/ai/requests', [...$this->input(), 'feature' => 'ask_ai'])->assertAccepted()->json();
        $this->assertDatabaseHas('ai_requests', ['request_uuid' => $receipt['request_id'], 'feature_code' => AiFeatureCatalog::LESSON_ASSISTANT]);
        $this->assertDatabaseHas('ai_conversations', ['id' => $receipt['conversation_id'], 'feature_scope' => 'feature:ask_ai']);
    }

    public function test_practice_feedback_uses_server_reference_and_separate_session(): void
    {
        $lessons = $this->course->lessons;
        $lessons[0]['practice_scenario'] = ['question' => 'How should you inspect the outcome?', 'answer' => 'Ask stakeholders for feedback and adapt the plan.'];
        $this->course->update(['lessons' => $lessons]);
        $this->actingAs($this->member);
        $subject = [...$this->subject, 'focus' => 'practice_review'];
        $message = 'Ask the users what worked.';
        $this->getJson($this->sessionUrl($subject))->assertOk()->assertJsonPath('conversation_id', null);
        $context = app(LessonAiContext::class)->resolve($this->member, $subject, $message);
        $this->assertSame('Ask stakeholders for feedback and adapt the plan.', $context['context']['practice_scenario']['sample_answer']);
        $this->assertSame(0, $context['lesson_limits']['history']);
        $this->assertStringStartsWith('lprac:', $context['subject_type']);
        $normal = app(LessonAiContext::class)->resolve($this->member, $this->subject, 'Explain the scenario.');
        $this->assertArrayNotHasKey('sample_answer', $normal['context']['practice_scenario']);
        $input = [...$this->input(), 'subject' => $subject, 'message' => $message];
        $receipt = $this->postJson('/ai/requests', $input)->assertAccepted()->json();
        $this->postJson('/ai/requests', $input)->assertAccepted()->assertJsonPath('request_id', $receipt['request_id']);
        $this->getJson($this->sessionUrl())->assertOk()->assertJsonPath('conversation_id', null);
        $this->getJson($this->sessionUrl($subject))->assertOk()->assertJsonPath('pending.request_id', $receipt['request_id']);
        $this->app->instance(AiProvider::class, new class implements AiProvider {
            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                \PHPUnit\Framework\Assert::assertStringContainsString('Practice answer assessment', $instructions);
                \PHPUnit\Framework\Assert::assertSame('Ask stakeholders for feedback and adapt the plan.', $context['context']['practice_scenario']['sample_answer']);
                \PHPUnit\Framework\Assert::assertSame('Ask the users what worked.', $context['message']);
                return ['id' => 'practice-test-reply', 'model' => $model, 'result' => ['answer' => 'What you did well: You asked users. Where to improve: Include other stakeholders. How to improve: Adapt the plan using their feedback.', 'nextStep' => 'None', 'references' => [], 'suggested_followups' => []], 'input_tokens' => 100, 'cached_tokens' => 0, 'output_tokens' => 50];
            }
        });
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status', 'completed')->assertJsonPath('credits_charged', 2);
        $this->getJson($this->sessionUrl($subject))->assertOk()->assertJsonPath('messages.0.text', $message)->assertJsonPath('pending', null);
    }

    public function test_worker_rechecks_enrollment_before_provider_call(): void
    {
        $this->actingAs($this->member);
        $receipt = $this->postJson('/ai/requests', $this->input())->assertAccepted()->json();
        DB::table('learning_demo_course_enrollments')->where('user_id', $this->member->id)->delete();
        $this->mock(AiProvider::class, fn ($mock) => $mock->shouldNotReceive('generate'));
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status', 'failed')->assertJsonPath('credits_charged', 0);
        $this->getJson($this->sessionUrl())->assertNotFound();
    }
}
