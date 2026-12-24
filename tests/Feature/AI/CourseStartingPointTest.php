<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Services\AiCreditService;
use App\Domain\AI\Services\AiExecutionService;
use App\Domain\AI\Services\CourseStartingPoint;
use App\Models\LearningCourse;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

final class CourseStartingPointTest extends TestCase
{
    use RefreshDatabase;

    private User $member;
    private array $preferences = ['level' => 'Beginner', 'topic' => 'Starting point test', 'goal' => 'Understand the fundamentals', 'weekly_hours' => 1, 'access' => 'free'];

    protected function setUp(): void
    {
        parent::setUp();
        Queue::fake();
        config()->set('pm-ai.enabled', true);
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        config()->set('pm-ai.api_key', 'test-never-sent');
        config()->set('pm-ai.global_daily_budget_usd', 10);
        $this->member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $plan = DB::table('plans')->insertGetId(['code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->insertGetId(['plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $this->member->id, 'plan_price_id' => $price, 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'effective_from' => now()->subDay(), 'input_usd_per_m' => '0.40', 'cached_input_usd_per_m' => '0.10', 'output_usd_per_m' => '1.60', 'created_at' => now(), 'updated_at' => now()]);
        app(AiCreditService::class)->grant($this->member->id, 'test', 'starting-point-grant', 10, now()->addWeek());
        $this->course('eligible');
        $this->course('unpublished', ['is_published' => false]);
        $this->course('paid', ['access_tier' => 'paid']);
        $this->course('wrong-level', ['level' => 'Advanced']);
        $this->course('wrong-topic', ['category' => 'Other']);
        $this->course('deleted')->delete();
    }

    private function course(string $slug, array $attributes = []): LearningCourse
    {
        return LearningCourse::query()->create(array_replace([
            'slug' => $slug, 'title' => 'Course '.$slug, 'summary' => 'Learn planning', 'overview' => 'Overview',
            'category' => $this->preferences['topic'], 'level' => 'Beginner', 'minutes' => 60, 'thumbnail' => 1,
            'access_tier' => 'free', 'is_published' => true, 'objectives' => [], 'outline' => [],
            'lessons' => [['title' => 'Private lesson', 'body' => 'Never send this lesson body']],
        ], $attributes));
    }

    private function input(array $preferences = []): array
    {
        return ['feature' => CourseStartingPoint::FEATURE, 'client_request_key' => (string) Str::uuid(),
            'subject' => ['starting_point' => array_replace($this->preferences, $preferences)], 'accepted_max_credits' => 1];
    }

    private function provider(string $slug): void
    {
        $this->app->instance(AiProvider::class, new class($slug) implements AiProvider {
            public function __construct(private readonly string $slug) {}

            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                \PHPUnit\Framework\Assert::assertSame('gpt-5-nano', $model);
                \PHPUnit\Framework\Assert::assertSame(['eligible'], array_column($context['context']['courses'], 'slug'));
                \PHPUnit\Framework\Assert::assertSame(1, $context['context']['preferences']['weekly_hours']);
                \PHPUnit\Framework\Assert::assertStringNotContainsString('Never send this lesson body', json_encode($context));
                \PHPUnit\Framework\Assert::assertTrue($useExternalModeration);
                return ['id' => 'test-recommendation', 'model' => $model, 'result' => ['recommendations' => [['slug' => $this->slug, 'reason' => 'Suitable for learning fundamentals.']]], 'input_tokens' => 100, 'cached_tokens' => 0, 'output_tokens' => 50];
            }
        });
    }

    public function test_matching_catalog_recommendation_is_idempotent_and_charged_once(): void
    {
        $this->actingAs($this->member);
        $input = $this->input();
        $receipt = $this->postJson('/ai/requests', $input)->assertAccepted()->json();
        $this->postJson('/ai/requests', $input)->assertAccepted()->assertJsonPath('request_id', $receipt['request_id']);
        $this->provider('eligible');
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status', 'completed')->assertJsonPath('credits_charged', 1)->assertJsonPath('result.recommendations.0.slug', 'eligible');
        $this->assertDatabaseCount('ai_requests', 1);
        $other = User::factory()->create(['onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($other)->getJson('/ai/requests/'.$receipt['request_id'])->assertNotFound();
    }

    public function test_ai_cannot_recommend_unpublished_or_invented_course(): void
    {
        $receipt = $this->actingAs($this->member)->postJson('/ai/requests', $this->input())->assertAccepted()->json();
        $this->provider('unpublished');
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status', 'failed')->assertJsonPath('code', 'INVALID_AI_RESPONSE')->assertJsonPath('credits_charged', 0);
    }

    public function test_empty_catalog_invalid_selection_and_free_member_are_denied_before_reservation(): void
    {
        $this->actingAs($this->member)->postJson('/ai/requests', $this->input(['topic' => 'No such topic']))->assertUnprocessable()->assertJsonPath('code', 'NO_MATCHING_COURSES');
        $this->postJson('/ai/requests', $this->input(['weekly_hours' => 999]))->assertUnprocessable();
        $free = User::factory()->create(['onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($free)->postJson('/ai/requests', $this->input())->assertForbidden();
        $this->assertDatabaseCount('ai_requests', 0);
    }

    public function test_each_preference_is_required_before_admitting_a_recommendation(): void
    {
        $this->actingAs($this->member);
        foreach (array_keys($this->preferences) as $field) {
            // 10 POSTs exceed the 6/min member-ai-submit limiter; reset it so validation is what is tested.
            \Illuminate\Support\Facades\RateLimiter::clear(md5('member-ai-submit'.$this->member->getAuthIdentifier()));
            $input = $this->input();
            unset($input['subject']['starting_point'][$field]);
            $this->postJson('/ai/requests', $input)->assertUnprocessable()
                ->assertJsonValidationErrors('subject.starting_point.'.$field);
            $this->postJson('/ai/requests', $this->input([$field => '']))->assertUnprocessable()
                ->assertJsonValidationErrors('subject.starting_point.'.$field);
        }
        $this->assertDatabaseCount('ai_requests', 0);
        Queue::assertNothingPushed();
    }

    public function test_catalog_changes_before_queue_execution_release_credit_without_calling_provider(): void
    {
        $receipt = $this->actingAs($this->member)->postJson('/ai/requests', $this->input())->assertAccepted()->json();
        LearningCourse::query()->where('slug', 'eligible')->update(['summary' => 'Updated summary']);
        $this->mock(AiProvider::class)->shouldNotReceive('generate');
        app(AiExecutionService::class)->execute(DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->value('id'));
        $this->getJson('/ai/requests/'.$receipt['request_id'])->assertOk()->assertJsonPath('status', 'failed')->assertJsonPath('code', 'COURSE_CATALOG_CHANGED')->assertJsonPath('credits_charged', 0);
    }
}
