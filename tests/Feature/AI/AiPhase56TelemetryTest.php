<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiProviderUsageReport;
use App\Domain\AI\Support\AiHttp;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class AiPhase56TelemetryTest extends TestCase
{
    use RefreshDatabase;

    public function test_observed_calls_exclude_local_cooldown_and_status_reads(): void
    {
        config(['cache.default' => 'array']);
        Http::preventStrayRequests();
        $sent = 0;
        Http::fake(function () use (&$sent) {
            return ++$sent === 2
                ? Http::response(['error' => ['code' => 'rate_limit_exceeded']], 429, ['Retry-After' => '120'])
                : Http::response(['usage' => ['input_tokens' => 20, 'output_tokens' => 10, 'input_tokens_details' => ['cached_tokens' => 5]]], 200, ['x-request-id' => 'req_synthetic']);
        });
        $url = 'https://api.openai.com/v1/responses';
        $send = fn () => AiHttp::client(feature: 'lesson_ai_assistant', operation: 'safety')
            ->withToken('synthetic-secret')->post($url, ['model' => 'test-model', 'input' => 'private-message']);
        AiHttp::forRequest(123, false, $send);
        AiHttp::forRequest(123, false, $send);
        $this->assertSame(429, $send()->status());
        $this->assertNotNull(AiHttp::status($url, 'synthetic-secret'));
        AiHttp::client(verification: true, feature: 'pmp_explain')->withToken('independent-key')->post($url);
        $this->assertSame(3, $sent);
        $this->assertDatabaseCount('ai_provider_calls', 3);
        $this->assertDatabaseHas('ai_provider_calls', ['ai_request_id' => 123, 'feature_code' => 'lesson_ai_assistant', 'operation' => 'safety', 'http_status' => 200, 'input_tokens' => 20, 'cached_tokens' => 5, 'provider_request_id' => 'req_synthetic']);
        $this->assertDatabaseHas('ai_provider_calls', ['ai_request_id' => null, 'feature_code' => 'pmp_explain', 'operation' => 'diagnostic']);
        $this->assertDatabaseHas('ai_provider_calls', ['http_status' => 429, 'input_tokens' => null, 'output_tokens' => null]);
        $data = json_encode(DB::table('ai_provider_calls')->get(), JSON_THROW_ON_ERROR);
        $this->assertStringNotContainsString('synthetic-secret', $data);
        $this->assertStringNotContainsString('private-message', $data);
        $report = app(AiProviderUsageReport::class)->since(now()->subDay());
        $this->assertSame(3, $report['calls']);
        $this->assertSame(1, $report['throttled']);
        $this->assertSame(1, $report['unknown_usage']);
        $this->assertSame(10, $report['cached_tokens']);
    }

    public function test_release_check_rejects_unsafe_queue_timeout_without_provider_calls(): void
    {
        Http::preventStrayRequests();
        Http::fake();
        config(['queue.default' => 'database', 'queue.connections.database.retry_after' => 180,
            'cache.default' => 'database', 'pm-ai.queue' => 'ai-interactive', 'pm-ai.editorial_queue' => 'ai-editorial',
            'pm-ai.resume_extract_queue' => 'ai-interactive', 'pm-ai.lease_seconds' => 300, 'pm-ai.shared_assistant_allowance' => true]);
        $this->artisan('ai:release-check')->assertExitCode(0);
        config(['queue.connections.database.retry_after' => 100]);
        $this->artisan('ai:release-check')->assertExitCode(1);
        Http::assertNothingSent();
    }
}
