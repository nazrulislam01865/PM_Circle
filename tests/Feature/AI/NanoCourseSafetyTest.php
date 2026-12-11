<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Providers\OpenAiResponsesProvider;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Support\AiFailure;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class NanoCourseSafetyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('pm-ai.api_key', 'synthetic-nano-key');
        Http::preventStrayRequests();
    }

    private function response(array $body): array
    {
        return ['id' => 'resp_test', 'model' => 'gpt-5-nano', 'status' => 'completed',
            'output' => [['content' => [['type' => 'output_text', 'text' => json_encode($body, JSON_THROW_ON_ERROR)]]]],
            'usage' => ['input_tokens' => 100, 'output_tokens' => 20, 'input_tokens_details' => ['cached_tokens' => 10]]];
    }

    private function generate(): array
    {
        return app(OpenAiResponsesProvider::class)->generate('gpt-5-nano', 'Explain the lesson.',
            ['_ai_feature_code' => AiFeatureCatalog::LESSON_ASSISTANT, 'message' => 'Why review feedback?'],
            app(AiFeatureCatalog::class)->schema(AiFeatureCatalog::LESSON_ASSISTANT), 500);
    }

    public function test_malformed_answer_is_rejected_before_output_screening(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()
            ->push($this->response(['allowed' => true]))
            ->push($this->response(['answer' => 'Missing required fields']))]);
        try {
            $this->generate();
            $this->fail('Malformed answer should not be returned');
        } catch (AiFailure $failure) {
            $this->assertSame('INVALID_AI_RESPONSE', $failure->safeCode);
            $this->assertSame(200, $failure->usage['input_tokens']);
            $this->assertSame(40, $failure->usage['output_tokens']);
        }
        Http::assertSentCount(2);
        $this->assertDatabaseCount('ai_provider_calls', 2);
        $this->assertSame(1, DB::table('ai_provider_calls')->where('operation', 'safety')->count());
    }

    public function test_all_three_stages_use_nano_and_sum_usage(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()
            ->push($this->response(['allowed' => true]))
            ->push($this->response(['answer' => 'Review feedback to learn.', 'nextStep' => 'None', 'references' => [], 'suggested_followups' => []]))
            ->push($this->response(['allowed' => true]))]);
        $result = $this->generate();
        $this->assertSame(300, $result['input_tokens']);
        $this->assertSame(30, $result['cached_tokens']);
        $this->assertSame(60, $result['output_tokens']);
        Http::assertSentCount(3);
        $this->assertSame(2, DB::table('ai_provider_calls')->where('operation', 'safety')->count());
        $this->assertSame(1, DB::table('ai_provider_calls')->where('operation', 'generation')->count());
        $this->assertSame(300, (int) DB::table('ai_provider_calls')->sum('input_tokens'));
        foreach (Http::recorded() as [$request]) {
            $this->assertSame('https://api.openai.com/v1/responses', $request->url());
            $this->assertSame('gpt-5-nano', $request['model']);
            $this->assertTrue($request->hasHeader('Authorization', 'Bearer synthetic-nano-key'));
            $this->assertFalse($request['store']);
        }
    }

    public function test_luna_uses_selected_model_in_generation_and_both_safety_checks(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()
            ->push($this->response(['allowed' => true]))
            ->push($this->response(['answer' => 'Review feedback to learn.', 'nextStep' => 'None', 'references' => [], 'suggested_followups' => []]))
            ->push($this->response(['allowed' => true]))]);
        $result = app(OpenAiResponsesProvider::class)->generate('gpt-6-luna', 'Explain the lesson.',
            ['_ai_feature_code' => AiFeatureCatalog::LESSON_ASSISTANT, 'message' => 'Why review feedback?'],
            app(AiFeatureCatalog::class)->schema(AiFeatureCatalog::LESSON_ASSISTANT), 500);
        $this->assertSame(300, $result['input_tokens']);
        Http::assertSentCount(3);
        foreach (Http::recorded() as [$request]) {
            $this->assertSame('gpt-6-luna', $request['model']);
            $this->assertSame('low', $request['reasoning']['effort']);
            $this->assertFalse($request['store']);
            $this->assertTrue($request->hasHeader('Authorization', 'Bearer synthetic-nano-key'));
        }
    }

    public function test_course_question_and_history_are_distinct_turns_and_safety_checks_only_new_input(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()
            ->push($this->response(['allowed' => true]))
            ->push($this->response(['answer' => 'দলের প্রয়োজন অনুযায়ী বোর্ড ব্যবহার করা যায়।', 'nextStep' => 'None', 'references' => [], 'suggested_followups' => []]))
            ->push($this->response(['allowed' => true]))]);
        $question = 'Explain in simple Bangla';
        $history = [['role' => 'user', 'content' => 'Why review feedback?'], ['role' => 'assistant', 'content' => 'Feedback improves decisions.']];
        app(OpenAiResponsesProvider::class)->generate('gpt-5-nano', 'Answer the latest question in Bangla.',
            ['_ai_feature_code' => AiFeatureCatalog::LESSON_ASSISTANT, 'context' => ['lesson_title' => 'Feedback'], 'history' => $history, 'message' => $question],
            app(AiFeatureCatalog::class)->schema(AiFeatureCatalog::LESSON_ASSISTANT), 500);
        $calls = Http::recorded();
        $this->assertSame($question, $calls[0][0]['input'][0]['content']);
        $turns = $calls[1][0]['input'];
        $this->assertStringContainsString('Authorized lesson reference', $turns[0]['content']);
        $this->assertSame([...$history, ['role' => 'user', 'content' => $question]], array_slice($turns, 1));
        $this->assertStringContainsString('দলের', json_decode($calls[2][0]['input'][0]['content'], true)['answer']);
    }

    public function test_rejected_output_has_a_distinct_error_and_records_all_usage(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()
            ->push($this->response(['allowed' => true]))
            ->push($this->response(['answer' => 'Synthetic answer', 'nextStep' => 'None', 'references' => [], 'suggested_followups' => []]))
            ->push($this->response(['allowed' => false]))]);
        try { $this->generate(); $this->fail('Expected output rejection'); }
        catch (AiFailure $failure) {
            $this->assertSame('COURSE_OUTPUT_REJECTED', $failure->safeCode);
            $this->assertSame(300, $failure->usage['input_tokens']);
        }
        Http::assertSentCount(3);
    }

    public function test_rejected_input_never_calls_generation(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()->push($this->response(['allowed' => false]))]);
        try { $this->generate(); $this->fail('Expected safety rejection'); }
        catch (AiFailure $failure) {
            $this->assertSame('CONTENT_REJECTED', $failure->safeCode);
            $this->assertSame(100, $failure->usage['input_tokens']);
            $this->assertFalse($failure->retrySafe);
        }
        Http::assertSentCount(1);
    }

    public function test_invalid_output_safety_is_fail_closed_and_metered(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()
            ->push($this->response(['allowed' => true]))
            ->push($this->response(['answer' => 'Feedback', 'nextStep' => 'None', 'references' => [], 'suggested_followups' => []]))
            ->push($this->response(['allowed' => 'true']))]);
        try { $this->generate(); $this->fail('Expected safety failure'); }
        catch (AiFailure $failure) {
            $this->assertSame('MODERATION_UNAVAILABLE', $failure->safeCode);
            $this->assertSame(300, $failure->usage['input_tokens']);
            $this->assertFalse($failure->retrySafe);
        }
        Http::assertSentCount(3);
    }

    public function test_provider_quota_failure_after_paid_stage_is_not_retried(): void
    {
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()
            ->push($this->response(['allowed' => true]))
            ->push(['error' => ['code' => 'insufficient_quota']], 429)]);
        try { $this->generate(); $this->fail('Expected quota failure'); }
        catch (AiFailure $failure) {
            $this->assertSame('PROVIDER_QUOTA_EXHAUSTED', $failure->safeCode);
            $this->assertSame(100, $failure->usage['input_tokens']);
            $this->assertFalse($failure->retrySafe);
        }
        Http::assertSentCount(2);
    }
}
