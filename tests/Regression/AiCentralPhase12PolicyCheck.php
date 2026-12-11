<?php

use App\Domain\AI\Services\AiExecutionRetry;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use App\Domain\AI\Support\ProviderHttpFailure;

foreach (['Support/AiFailure', 'Support/AiHttp', 'Support/ProviderHttpFailure', 'Services/AiExecutionRetry'] as $file) {
    require dirname(__DIR__, 2).'/app/Domain/AI/'.$file.'.php';
}
$now = 1796980000;
$checks = [
    'long provider delay is not shortened' => AiHttp::retrySeconds('900000', $now) === 900000,
    'absolute retry date retained' => AiHttp::retrySeconds(gmdate('D, d M Y H:i:s', $now + 86400).' GMT', $now) === 86400,
    'first retry delay' => AiExecutionRetry::delay(1, 0, 7) === 37,
    'second retry delay' => AiExecutionRetry::delay(2, 0, 10) === 70,
    'provider delay wins' => AiExecutionRetry::delay(2, 7200, 10) === 7200,
    'quota structured type' => ProviderHttpFailure::code(429, ProviderHttpFailure::errorCode(['error' => ['type' => 'insufficient_quota']])) === 'PROVIDER_QUOTA_EXHAUSTED',
    'Gemini structured permission' => ProviderHttpFailure::code(403, ProviderHttpFailure::errorCode(['error' => ['details' => [['reason' => 'API_KEY_SERVICE_BLOCKED']]]])) === 'PROVIDER_PERMISSION_DENIED',
    'Anthropic authentication' => ProviderHttpFailure::code(400, 'authentication_error') === 'PROVIDER_AUTH_FAILED',
    'rate rejection may defer' => ProviderHttpFailure::canDefer(new AiFailure('PROVIDER_RATE_LIMITED', 503, true)),
    'known paid safety stage not replayed' => ! ProviderHttpFailure::canDefer(new AiFailure('PROVIDER_RATE_LIMITED', 503, true, ['input_tokens' => 12])),
    'unknown outcome not replayed' => ! ProviderHttpFailure::canDefer(new AiFailure('PROVIDER_STATUS_UNKNOWN', 503)),
    'quota not replayed' => ! ProviderHttpFailure::canDefer(new AiFailure('PROVIDER_QUOTA_EXHAUSTED', 503, true)),
    'quota cannot rotate keys' => ! ProviderHttpFailure::allowsFallback(new AiFailure('PROVIDER_QUOTA_EXHAUSTED', 503, true)),
    'rate limit cannot rotate keys' => ! ProviderHttpFailure::allowsFallback(new AiFailure('PROVIDER_RATE_LIMITED', 503, true)),
    'explicit permission fallback eligible' => ProviderHttpFailure::allowsFallback(new AiFailure('PROVIDER_PERMISSION_DENIED', 503, true)),
    'unknown cannot fallback' => ! ProviderHttpFailure::allowsFallback(new AiFailure('PROVIDER_STATUS_UNKNOWN', 503)),
    'invalid request cannot fallback' => ! ProviderHttpFailure::allowsFallback(new AiFailure('PROVIDER_INVALID_REQUEST', 503, true)),
];
foreach ($checks as $name => $passed) {
    if (! $passed) throw new RuntimeException('FAIL: '.$name);
    echo 'PASS: '.$name.PHP_EOL;
}
echo count($checks).' checks passed'.PHP_EOL;
