<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Support\AiHttp;
use App\Domain\AI\Support\ProviderHttpFailure;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class AiHttpCooldownTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['cache.default' => 'array']);
        Http::preventStrayRequests();
    }

    public function test_one_rejection_blocks_subsequent_calls_with_same_key_across_endpoints(): void
    {
        $sent = 0;
        Http::fake(function () use (&$sent) {
            $sent++;
            return Http::response(['error' => ['code' => 'rate_limit_exceeded']], 429, ['Retry-After' => '120']);
        });
        $first = AiHttp::client()->withToken('synthetic-shared-key')->post('https://api.openai.com/v1/responses');
        $this->assertSame(429, $first->status());
        $second = AiHttp::client()->withToken('synthetic-shared-key')->post('https://api.openai.com/v1/images/generations');
        $this->assertSame(429, $second->status());
        $this->assertSame('1', $second->header('X-PM-AI-Cooldown'));
        $this->assertGreaterThanOrEqual(119, (int) $second->header('Retry-After'));
        $this->assertSame(1, $sent);
        AiHttp::client()->withToken('synthetic-other-key')->post('https://api.openai.com/v1/responses');
        $this->assertSame(2, $sent);
        $this->travel(121)->seconds();
        AiHttp::client()->withToken('synthetic-shared-key')->post('https://api.openai.com/v1/responses');
        $this->assertSame(3, $sent);
    }

    public function test_quota_rejection_preserves_error_category(): void
    {
        $sent = 0;
        Http::fake(function () use (&$sent) {
            $sent++;
            return Http::response(['error' => ['code' => 'insufficient_quota']], 429);
        });
        AiHttp::client()->withToken('synthetic-quota-key')->post('https://api.openai.com/v1/responses');
        $response = AiHttp::client()->withToken('synthetic-quota-key')->post('https://api.openai.com/v1/responses');
        $this->assertSame('PROVIDER_QUOTA_EXHAUSTED', ProviderHttpFailure::code($response->status(), $response->json('error.code')));
        $this->assertSame(1, $sent);
    }

    public function test_permission_error_is_not_a_rate_limit_or_shared_cooldown(): void
    {
        Http::fake(['*' => Http::sequence()->push(['error' => ['code' => 'missing_scope']], 403)->push(['ok' => true])]);
        $response = AiHttp::client()->withToken('synthetic-scope-key')->post('https://api.openai.com/v1/responses');
        $this->assertSame('PROVIDER_PERMISSION_DENIED', ProviderHttpFailure::code($response->status(), $response->json('error.code')));
        $this->assertTrue(AiHttp::client()->withToken('synthetic-scope-key')->post('https://api.openai.com/v1/images/generations')->successful());
    }
}
