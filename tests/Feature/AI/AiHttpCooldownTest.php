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
    public function test_billing_block_survives_cooldown_and_only_explicit_verification_can_clear_it(): void
    {
        $sent = 0;
        Http::fake(function () use (&$sent) {
            return ++$sent === 1
                ? Http::response(['error' => ['type' => 'insufficient_quota']], 429, ['Retry-After' => '600'])
                : Http::response(['ok' => true]);
        });
        $url = 'https://api.openai.com/v1/responses';
        $key = 'synthetic-quota-remediation';
        AiHttp::client()->withToken($key)->post($url);
        $this->assertTrue(AiHttp::status($url, $key)['remediation_required']);
        AiHttp::client(verification: true)->withToken($key)->post($url);
        $this->assertSame(1, $sent);
        $this->travel(601)->seconds();
        AiHttp::client()->withToken($key)->post($url);
        $this->assertSame(1, $sent);
        $this->assertNull(AiHttp::status($url, $key)['retry_at']);
        $this->assertTrue(AiHttp::client(verification: true)->withToken($key)->post($url)->successful());
        $this->assertNull(AiHttp::status($url, $key));
        $this->assertTrue(AiHttp::client()->withToken($key)->post($url)->successful());
        $this->assertSame(3, $sent);
    }

    public function test_model_permission_failure_does_not_block_other_models_or_credentials(): void
    {
        $sent = 0;
        Http::fake(function () use (&$sent) {
            return ++$sent === 1 ? Http::response(['error' => ['code' => 'model_not_found']], 404) : Http::response(['ok' => true]);
        });
        $url = 'https://api.openai.com/v1/responses';
        $key = 'synthetic-model-scope';
        AiHttp::client()->withToken($key)->post($url, ['model' => 'first-model']);
        $this->assertSame(404, AiHttp::client()->withToken($key)->post($url, ['model' => 'first-model'])->status());
        $this->assertSame(1, $sent);
        $this->assertTrue(AiHttp::client()->withToken($key)->post($url, ['model' => 'second-model'])->successful());
        $this->assertTrue(AiHttp::client()->withToken('independent-key')->post($url, ['model' => 'first-model'])->successful());
        $this->assertSame(3, $sent);
    }

    public function test_unclassified_404_is_not_mislabeled_as_missing_model(): void
    {
        Http::fake(['*' => Http::sequence()->push(['error' => ['message' => 'Not found']], 404)->push(['ok' => true])]);
        $url = 'https://api.openai.com/v1/responses';
        $key = 'synthetic-resource-scope';
        AiHttp::client()->withToken($key)->post($url, ['model' => 'first-model']);
        $this->assertSame('PROVIDER_RESOURCE_NOT_FOUND', AiHttp::status($url, $key, 'first-model')['code']);
        $blocked = AiHttp::client()->withToken($key)->post($url, ['model' => 'first-model']);
        $this->assertSame('1', $blocked->header('X-PM-AI-Cooldown'));
        $this->assertSame('PROVIDER_RESOURCE_NOT_FOUND', ProviderHttpFailure::code($blocked->status(), $blocked->json('error.code')));
        Http::assertSentCount(1);
        $this->assertTrue(AiHttp::client()->withToken($key)->post($url, ['model' => 'second-model'])->successful());
    }

    public function test_provider_unavailability_blocks_later_calls_without_reclassifying_original_response(): void
    {
        $sent = 0;
        Http::fake(function () use (&$sent) {
            $sent++;
            return Http::response(['error' => ['code' => 'server_error']], 503, ['Retry-After' => '90']);
        });
        $url = 'https://api.openai.com/v1/responses';
        $key = 'synthetic-unavailable';
        $this->assertSame(503, AiHttp::client()->withToken($key)->post($url)->status());
        $blocked = AiHttp::client()->withToken($key)->post($url);
        $this->assertSame('1', $blocked->header('X-PM-AI-Cooldown'));
        $this->assertSame('PROVIDER_UNAVAILABLE', ProviderHttpFailure::code($blocked->status(), $blocked->json('error.code')));
        $this->assertSame(1, $sent);
    }
}
