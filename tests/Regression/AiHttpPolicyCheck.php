<?php
require dirname(__DIR__, 2).'/app/Domain/AI/Support/AiHttp.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Support/ProviderHttpFailure.php';
require dirname(__DIR__, 2).'/app/Domain/Careers/Services/CareerTrendGeneration.php';
use App\Domain\AI\Support\AiHttp;
use App\Domain\AI\Support\ProviderHttpFailure;
use App\Domain\Careers\Services\CareerTrendGeneration;
$now = 1796980000;
$checks = [
    AiHttp::retrySeconds('120', $now) === 120,
    AiHttp::retrySeconds(gmdate('D, d M Y H:i:s', $now + 90).' GMT', $now) === 90,
    AiHttp::retrySeconds('', $now) === 60,
    AiHttp::retrySeconds('', $now, true) === 300,
    AiHttp::retrySeconds('1', $now, true) === 300,
    AiHttp::retrySeconds('0', $now) === 1,
    ProviderHttpFailure::code(429, 'insufficient_quota') === 'PROVIDER_QUOTA_EXHAUSTED',
    ProviderHttpFailure::code(429, 'credit_balance_exhausted') === 'PROVIDER_QUOTA_EXHAUSTED',
    ProviderHttpFailure::code(429, 'organization_spend_limit_exceeded') === 'PROVIDER_QUOTA_EXHAUSTED',
    ProviderHttpFailure::code(429, 'project_spend_limit_exceeded') === 'PROVIDER_QUOTA_EXHAUSTED',
    ProviderHttpFailure::code(429, 'api_key_spend_limit_exceeded') === 'PROVIDER_QUOTA_EXHAUSTED',
    ProviderHttpFailure::code(429, 'organization_usage_limit_exceeded') === 'PROVIDER_QUOTA_EXHAUSTED',
    ProviderHttpFailure::errorCode(['error' => ['code' => 'unknown', 'type' => 'insufficient_quota']]) === 'insufficient_quota',
    ProviderHttpFailure::errorCode(['error' => ['code' => 'project_spend_limit_exceeded', 'type' => 'insufficient_quota']]) === 'project_spend_limit_exceeded',
    ProviderHttpFailure::diagnosticCode(429, 'rate_limit_exceeded', 'capacity') === 'LOCAL_AI_CAPACITY_BUSY',
    ProviderHttpFailure::diagnosticCode(429, 'rate_limit_exceeded', 'admission_store') === 'LOCAL_AI_ADMISSION_UNAVAILABLE',
    ProviderHttpFailure::diagnosticCode(429, 'rate_limit_exceeded', 'cooldown') === 'PROVIDER_COOLDOWN_ACTIVE',
    ProviderHttpFailure::diagnosticCode(429, 'rate_limit_exceeded') === 'PROVIDER_RATE_LIMITED',
    ProviderHttpFailure::diagnosticCode(429, 'project_spend_limit_exceeded', 'cooldown') === 'PROVIDER_QUOTA_EXHAUSTED',
    ProviderHttpFailure::diagnosticCode(403, 'missing_scope', 'cooldown') === 'PROVIDER_PERMISSION_DENIED',
    ProviderHttpFailure::code(429, 'slow_down') === 'PROVIDER_RATE_LIMITED',
    ProviderHttpFailure::code(429, 'rate_limit_exceeded') === 'PROVIDER_RATE_LIMITED',
    ProviderHttpFailure::code(403, 'missing_scope') === 'PROVIDER_PERMISSION_DENIED',
    ProviderHttpFailure::code(401) === 'PROVIDER_AUTH_FAILED',
    !CareerTrendGeneration::canCorrect(['research_retry'=>true,'research_attempts'=>3],1,'PROVIDER_RATE_LIMITED'),
    !CareerTrendGeneration::canCorrect(['research_retry'=>true,'research_attempts'=>3],1,'PROVIDER_QUOTA_EXHAUSTED'),
    CareerTrendGeneration::canCorrect(['research_retry'=>true,'research_attempts'=>3],1,'TREND_QUALITY_BELOW_MINIMUM'),
];
foreach ($checks as $i => $check) if (!$check) throw new RuntimeException('Failed check '.($i+1));
echo count($checks)." AI policy checks passed\n";
