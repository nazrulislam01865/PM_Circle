<?php

// Standalone check of the actual selection policy (no database, secrets or API calls).
function env(string $key, mixed $default = null): mixed { return $default; }
function config(string $key, mixed $default = null): mixed {
    static $settings;
    $settings ??= ['pm-ai-providers' => require __DIR__.'/../../config/pm-ai-providers.php'];
    $value = $settings;
    foreach (explode('.', $key) as $part) {
        if (! is_array($value) || ! array_key_exists($part, $value)) return $default;
        $value = $value[$part];
    }
    return $value;
}
foreach (['AiFeatureCatalog', 'AiProviderRegistry', 'AiWorkspaceProviders', 'AiRuntimeSettings', 'AiFeatureRouting', 'EditorialImageConnection', 'AiWorkspaceCredentials'] as $class) require __DIR__.'/../../app/Domain/AI/Services/'.$class.'.php';

use App\Domain\AI\Services\AiWorkspaceCredentials;

$base = ['enabled' => true, 'provider_adapter' => 'openai', 'provider_status' => 'Active', 'provider' => 'openai', 'slot' => 'api_key', 'legacy_image_only' => false];
$count = 0;
$check = function (string $feature, array $override, ?string $expected) use ($base, &$count): void {
    $actual = AiWorkspaceCredentials::selectionIssue(array_replace($base, $override), $feature);
    if ($actual !== $expected) throw new RuntimeException($feature.': expected '.var_export($expected,true).', got '.var_export($actual,true));
    $count++;
};
foreach (['lesson_ai_assistant', 'course_starting_point', 'resume_analyze', 'resume_rewrite', 'interview_answer_review'] as $feature) {
    foreach ([null, 'OPERATION_VERIFIED', 'PROVIDER_MODEL_NOT_FOUND', 'PROVIDER_RATE_LIMITED', 'PROVIDER_AUTH_FAILED', 'RUNTIME_RECOVERED'] as $health) $check($feature, ['health_code' => $health], null);
    $check($feature, ['enabled' => false], 'Credential disabled');
    $check($feature, ['provider_adapter' => null], 'Provider profile missing');
    $check($feature, ['provider_status' => 'Standby'], 'Provider profile not active');
    $check($feature, ['provider_adapter' => 'gemini'], 'Provider and routing pool mismatch');
    $check($feature, ['legacy_image_only' => true], 'Image-only credential');
    $check($feature, ['slot' => 'editorial_image_api_key'], 'Image-only credential');
    $check($feature, ['slot' => 'resume_extract_api_key'], 'Private resume extraction only');
    $check($feature, ['slot' => 'daily_challenge_api_key'], 'Different routing pool');
}
$check('resume_extract', ['slot' => 'resume_extract_api_key', 'health_code' => 'PROVIDER_MODEL_NOT_FOUND'], null);
$check('resume_extract', [], 'Different routing pool');
echo "Passed {$count} credential selection checks.\n";
