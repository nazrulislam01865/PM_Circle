<?php

function env($key, $default = null) { return $default; }
function config($key, $default = null) {
    static $definitions = null;
    $definitions ??= require __DIR__.'/../../config/pm-ai-providers.php';
    return match ($key) {'pm-ai-providers.native'=>$definitions['native'], 'pm-ai-providers.compatible'=>$definitions['compatible'], default=>$default};
}
require __DIR__.'/../../app/Domain/AI/Services/AiProviderRegistry.php';
require __DIR__.'/../../app/Domain/AI/Support/AiProviderCallMetrics.php';

use App\Domain\AI\Support\AiProviderCallMetrics;

$cases = [
    ['openai', ['usage' => ['input_tokens' => 100, 'output_tokens' => 20, 'input_tokens_details' => ['cached_tokens' => 10]]], [100, 20, 10]],
    ['openai', ['usage' => ['input_tokens' => 0, 'output_tokens' => 0]], [0, 0, null]],
    ['openai', [], [null, null, null]],
    ['openai', ['usage' => ['input_tokens' => -1, 'output_tokens' => '20']], [null, null, null]],
    ['openai', ['usage' => ['input_tokens' => 2, 'output_tokens' => 3, 'input_tokens_details' => ['cached_tokens' => 4]]], [2, 3, null]],
    ['gemini', ['usageMetadata' => ['promptTokenCount' => 100, 'candidatesTokenCount' => 20, 'thoughtsTokenCount' => 5, 'cachedContentTokenCount' => 10]], [100, 25, 10]],
    ['gemini', [], [null, null, null]],
    ['anthropic', ['usage' => ['input_tokens' => 50, 'output_tokens' => 20, 'cache_read_input_tokens' => 40, 'cache_creation_input_tokens' => 10]], [100, 20, 40]],
    ['anthropic', [], [null, null, null]],
    ['openrouter', ['usage' => ['prompt_tokens' => 20, 'completion_tokens' => 5, 'prompt_tokens_details' => ['cached_tokens' => 2]]], [20, 5, 2]],
];
foreach ($cases as $i => [$provider, $payload, $expected]) {
    if (array_values(AiProviderCallMetrics::usage($provider, $payload)) !== $expected) {
        throw new RuntimeException('Usage case '.($i + 1).' failed');
    }
}
echo count($cases)." provider usage metadata assertions passed.\n";
