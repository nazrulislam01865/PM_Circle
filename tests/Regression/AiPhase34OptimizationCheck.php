<?php

require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/AI/Services/AiFeatureCatalog.php';
require __DIR__.'/../../app/Domain/AI/Providers/ProviderSafety.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendArticleTemplate.php';

use App\Domain\AI\Providers\ProviderSafety;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Support\AiFailure;

// Standalone ASCII fixtures only. The application requires native mbstring.
if (! function_exists('mb_strlen')) { function mb_strlen($value) { return strlen($value); } }
$checks = 0;
function check(bool $ok, string $label): void {
    global $checks;
    if (! $ok) throw new RuntimeException($label);
    ++$checks;
    echo "PASS: $label\n";
}
function metered(array $result): array {
    return ['result' => $result, 'input_tokens' => 100, 'cached_tokens' => 10, 'output_tokens' => 20];
}
function runPipeline(string $feature, int $version, array $result, array &$calls, bool $allowOutput = true, array $context = []): array {
    $catalog = new AiFeatureCatalog;
    return (new ProviderSafety)->run(['_ai_feature_code' => $feature, ...$context],
        function () use ($result, &$calls) { $calls[] = 'generate'; return metered($result); },
        function ($text, $stage) use (&$calls, $allowOutput) { $calls[] = $stage; return metered(['allowed' => $stage === 'input' || $allowOutput]); },
        schema: $catalog->schema($feature, $version));
}
$valid = ['score' => 75, 'strengths' => ['Clear experience'], 'improvements' => ['Add outcomes'], 'role_alignment' => 'Relevant', 'disclaimer' => 'Educational feedback'];
$calls = [];
$result = runPipeline('resume_analyze', 1, $valid, $calls);
check($calls === ['input', 'generate', 'output'], 'Valid private resume review still independently screened');
check($result['input_tokens'] === 300 && $result['output_tokens'] === 60, 'All valid stages metered');
$calls = [];
try {
    runPipeline('resume_analyze', 1, ['strengths' => []], $calls);
    throw new RuntimeException('Expected invalid result');
} catch (AiFailure $e) {
    check($e->safeCode === 'INVALID_AI_RESPONSE', 'Malformed resume rejected');
    check($calls === ['input', 'generate'], 'No wasted output screening call');
    check($e->usage['input_tokens'] === 200 && $e->usage['output_tokens'] === 40 && ! $e->retrySafe, 'Paid attempts retained and no unsafe replay');
}
$calls = [];
try {
    runPipeline('resume_analyze', 1, [...$valid, 'score' => 101], $calls);
    throw new RuntimeException('Expected invalid score');
} catch (AiFailure $e) {
    check($e->safeCode === 'INVALID_AI_RESPONSE', 'Résumé scores above 100 are rejected');
}
$calls = [];
try {
    runPipeline('resume_analyze', 1, $valid, $calls, false);
    throw new RuntimeException('Expected output denial');
} catch (AiFailure $e) {
    check($e->safeCode === 'CONTENT_REJECTED' && $e->details['stage'] === 'output', 'Valid schema never bypasses independent safety');
    check($calls === ['input', 'generate', 'output'], 'Output safety still executes');
}
$calls = [];
try {
    runPipeline('trend_draft', 4, ['status' => 'ready', 'reason' => null, 'article' => null], $calls, context: ['context' => ['report_settings' => [], 'verified_sources' => []]]);
    throw new RuntimeException('Expected invalid article');
} catch (AiFailure $e) {
    check($e->safeCode === 'TREND_TEMPLATE_MISMATCH', 'Trend deterministic template rejection');
    check($calls === ['input', 'generate'], 'Malformed article never reaches output screening');
    check($e->usage['input_tokens'] === 200, 'Rejected generation remains metered');
}
$calls = [];
try {
    runPipeline('scenario_generate', 3, ['title' => 'Incomplete'], $calls);
    throw new RuntimeException('Expected invalid challenge');
} catch (AiFailure $e) {
    check($calls === ['input', 'generate'], 'Malformed challenge never reaches output screening');
    check($e->usage['input_tokens'] === 200, 'Challenge generation remains metered');
}
$calls = [];
try {
    runPipeline(AiFeatureCatalog::LESSON_ASSISTANT, 2, ['answer' => 'Missing references'], $calls);
    throw new RuntimeException('Expected invalid lesson');
} catch (AiFailure $e) {
    check($e->safeCode === 'INVALID_AI_RESPONSE', 'Malformed lesson fails existing contract');
    check($calls === ['input', 'generate'], 'Malformed lesson avoids output screening');
}
echo "$checks phase 3/4 assertions passed\n";
