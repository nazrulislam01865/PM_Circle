<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Providers\OpenAiResponsesProvider;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Support\AiFailure;
use App\Domain\DailyChallenge\Services\DailyChallengeModerationProbe;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\Support\AiResponsesFixture as Fixture;
use Tests\TestCase;

final class DailyChallengeModerationProviderTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('pm-ai.daily_challenge_api_key', 'daily-responses-test-key');
        config()->set('pm-ai.post_check_api_key', 'post-omni-test-key');
        config()->set('pm-ai.api_key', 'exam-test-key');
        config()->set('pm-ai.global_daily_budget_usd', 5);
        config()->set('pm-ai.editorial_budget_usd', 1);
        config()->set('pm-ai.timeout_seconds', 8);
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        config()->set('pm-ai.global_monthly_budget_usd', 100);
        $this->seed(DailyChallengeAiSeeder::class);
        Http::preventStrayRequests();
    }

    private function generate(string $feature, array $context): array
    {
        return app(OpenAiResponsesProvider::class)->generate('gpt-5-nano', 'Educational challenge',
            ['_ai_feature_code' => $feature, ...$context], app(AiFeatureCatalog::class)->schema($feature), 1700);
    }

    private function assertSafetyAndGeneration(string $generationField): void
    {
        Http::assertSentCount(3);
        $calls = Http::recorded();
        foreach ($calls as [$request]) {
            $this->assertTrue(str_ends_with($request->url(), '/responses'));
            $this->assertTrue($request->hasHeader('Authorization', 'Bearer daily-responses-test-key'));
            $this->assertSame('gpt-5-nano', $request['model']);
        }
        $this->assertArrayHasKey('allowed', $calls[0][0]['text']['format']['schema']['properties']);
        $this->assertArrayHasKey($generationField, $calls[1][0]['text']['format']['schema']['properties']);
        $this->assertArrayHasKey('allowed', $calls[2][0]['text']['format']['schema']['properties']);
    }

    public function test_malformed_successful_safety_payload_fails_closed(): void
    {
        Http::fake(['*/responses' => Http::sequence()->push(Fixture::completed(['allowed' => 'true']))]);
        try {
            $this->generate('scenario_generate', ['context' => ['topic' => 'Project management']]);
            $this->fail('Malformed safety result should block generation.');
        } catch (AiFailure $error) {
            $this->assertSame('MODERATION_UNAVAILABLE', $error->safeCode);
            $this->assertSame('input', $error->details['stage']);
        }
        Http::assertSentCount(1);
    }

    public function test_daily_challenge_uses_daily_key_for_both_safety_checks_and_responses(): void
    {
        Http::fake(['*/responses' => Http::sequence()
            ->push(Fixture::completed(['allowed' => true]))
            ->push(Fixture::completed(Fixture::challenge()))
            ->push(Fixture::completed(['allowed' => true]))]);
        $result = $this->generate('scenario_generate', ['context' => ['topic' => 'Project management']]);
        $this->assertSame('Project scenario', $result['result']['title']);
        $this->assertSafetyAndGeneration('title');
        $this->assertSame(210, $result['input_tokens']);
    }

    public function test_daily_challenge_member_review_uses_daily_key_for_safety(): void
    {
        $rubric = Fixture::rubric();
        $review = ['criteria' => array_map(fn ($row) => ['key' => $row['key'], 'points' => $row['max_points'], 'evidence' => 'The answer addresses the criterion.'], $rubric),
            'strengths' => ['Clear response'], 'gaps' => [], 'next_actions' => ['Compare options'], 'disclaimer' => 'Educational feedback'];
        Http::fake(['*/responses' => Http::sequence()
            ->push(Fixture::completed(['allowed' => true]))
            ->push(Fixture::completed($review))
            ->push(Fixture::completed(['allowed' => true]))]);
        $result = $this->generate('daily_challenge_review', ['context' => ['answer' => 'Assess risks and communicate before choosing a response.'],
            'rubric' => ['criteria' => $rubric, 'max_score' => 10]]);
        $this->assertSame($review, $result['result']);
        $this->assertSafetyAndGeneration('criteria');
    }

    public function test_daily_challenge_fails_closed_without_daily_key(): void
    {
        config()->set('pm-ai.daily_challenge_api_key', null);
        Http::fake();
        try {
            $this->generate('daily_challenge_review', ['context' => ['answer' => 'Safe']]);
            $this->fail('Missing key must block review before sending data.');
        } catch (AiFailure $error) {
            $this->assertSame('PROVIDER_NOT_CONFIGURED', $error->safeCode);
        }
        Http::assertNothingSent();
    }

    public function test_daily_challenge_probe_uses_daily_key(): void
    {
        Http::fake(['*/responses' => Http::response(Fixture::completed(['allowed' => true]), 200)]);
        $result = app(DailyChallengeModerationProbe::class)->check();
        $this->assertTrue($result['ok'], $result['code']);
        $this->assertSame(200, $result['http_status']);
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/responses')
            && $request->hasHeader('Authorization', 'Bearer daily-responses-test-key')
            && isset($request['text']['format']['schema']['properties']['allowed']));
    }

    public function test_daily_challenge_rejects_responses_permission_denial_before_generation(): void
    {
        Http::fake(['*/responses' => Http::sequence()->push(['error' => ['code' => 'missing_scope']], 403)]);
        try {
            $this->generate('scenario_generate', ['context' => ['topic' => 'Project management']]);
            $this->fail('Denied safety request must block generation.');
        } catch (AiFailure $error) {
            $this->assertSame('PROVIDER_PERMISSION_DENIED', $error->safeCode);
            $this->assertSame('input', $error->details['stage']);
        }
        Http::assertSentCount(1);
    }

    public function test_malformed_challenge_skips_output_safety_without_losing_usage(): void
    {
        Http::fake(['*/responses' => Http::sequence()->push(Fixture::completed(['allowed' => true]))
            ->push(Fixture::completed(['title' => 'Missing required fields']))]);
        try {
            $this->generate('scenario_generate', ['context' => ['topic' => 'Project management']]);
            $this->fail('Incomplete challenge must not be returned.');
        } catch (AiFailure $error) {
            $this->assertSame('INVALID_AI_RESPONSE', $error->safeCode);
            $this->assertSame('validation', $error->details['stage']);
            $this->assertSame(140, $error->usage['input_tokens']);
        }
        Http::assertSentCount(2);
    }
}
