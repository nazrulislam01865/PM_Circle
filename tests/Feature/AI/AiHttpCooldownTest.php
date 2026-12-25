<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Support\AiHttp;
use App\Domain\AI\Support\ProviderHttpFailure;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Cache;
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
    public function test_project_spending_limit_is_not_a_temporary_rate_limit(): void
    {
        Http::fake(['*' => Http::response(['error' => ['code' => 'project_spend_limit_exceeded']], 429)]);
        $url = 'https://api.openai.com/v1/responses';
        $key = 'synthetic-project-limit';
        AiHttp::client()->withToken($key)->post($url);
        $this->assertSame('PROVIDER_QUOTA_EXHAUSTED', AiHttp::status($url, $key)['code']);
        $this->assertTrue(AiHttp::status($url, $key)['remediation_required']);
        $blocked = AiHttp::client()->withToken($key)->post($url);
        $this->assertSame('project_spend_limit_exceeded', $blocked->json('error.code'));
        $this->assertSame('cooldown', $blocked->header('X-PM-AI-Admission-Reason'));
        Http::assertSentCount(1);
    }

    public function test_local_capacity_rejection_is_distinguishable_without_provider_call(): void
    {
        config(['pm-ai.provider_max_concurrent' => 1]);
        Http::fake(['*' => Http::response(['ok' => true])]);
        $key = 'synthetic-local-capacity';
        $base = 'pm:ai-http-cooldown:v1:'.hash_hmac('sha256', 'api.openai.com|'.$key, (string) config('app.key'));
        $lock = Cache::lock($base.':capacity:0', 120);
        $this->assertTrue($lock->get());
        try {
            $response = AiHttp::client(verification: true)->withToken($key)->post('https://api.openai.com/v1/responses');
            $this->assertSame(429, $response->status());
            $this->assertSame('capacity', $response->header('X-PM-AI-Admission-Reason'));
            $this->assertSame('LOCAL_AI_CAPACITY_BUSY', ProviderHttpFailure::diagnosticCode($response->status(), $response->json('error.code'), $response->header('X-PM-AI-Admission-Reason')));
            Http::assertNothingSent();
        } finally {
            $lock->release();
        }
    }

    public function test_explicit_course_model_recheck_recovers_only_an_expired_model_block(): void
    {
        $sent = 0;
        Http::fake(function () use (&$sent) {
            return ++$sent === 1 ? Http::response(['error' => ['code' => 'model_not_found']], 404, ['Retry-After' => '30']) : Http::response(['ok' => true]);
        });
        $url = 'https://api.openai.com/v1/responses';
        $key = 'synthetic-course-model';
        $call = fn () => AiHttp::client()->withToken($key)->post($url, ['model' => 'gpt-6-luna']);
        $this->assertSame(404, $call()->status());
        $this->assertSame(404, AiHttp::forRequest(1, true, $call, recheckModel: true)->status());
        $this->assertSame(1, $sent);
        $this->travel(601)->seconds();
        $this->assertSame(404, $call()->status());
        $this->assertSame(1, $sent);
        $this->assertTrue(AiHttp::forRequest(1, true, $call, recheckModel: true)->successful());
        $this->assertNull(AiHttp::status($url, $key, 'gpt-6-luna'));
        $this->assertTrue($call()->successful());
        $this->assertSame(3, $sent);
    }

    public function test_course_model_recheck_does_not_bypass_billing_or_auth_and_is_scoped(): void
    {
        Http::fake(['*'=>Http::sequence()->push(['error'=>['code'=>'insufficient_quota']],429)->push(['error'=>['code'=>'invalid_api_key']],401)->push(['error'=>['code'=>'model_not_found']],404)]);
        $url='https://api.openai.com/v1/responses';
        $call=fn(string $key)=>AiHttp::client()->withToken($key)->post($url,['model'=>'gpt-6-luna']);
        $this->assertSame(429,$call('synthetic-billing')->status());
        $this->assertSame(401,$call('synthetic-auth')->status());
        $this->assertSame(404,$call('synthetic-model')->status());
        $this->travel(10000)->seconds();
        $this->assertSame(429,AiHttp::forRequest(2,true,fn()=>$call('synthetic-billing'),recheckModel:true)->status());
        $this->assertSame(401,AiHttp::forRequest(2,true,fn()=>$call('synthetic-auth'),recheckModel:true)->status());
        $this->assertSame(404,$call('synthetic-model')->status());
        Http::assertSentCount(3);
    }

}
