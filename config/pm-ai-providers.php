<?php

use App\Domain\AI\Providers\AnthropicMessagesProvider;
use App\Domain\AI\Providers\GeminiTrendProvider;
use App\Domain\AI\Providers\OpenAiResponsesProvider;

$compatible = array_replace_recursive([
    'openrouter' => ['label' => 'OpenRouter', 'endpoint' => 'https://openrouter.ai/api/v1/chat/completions',
        'options' => ['provider' => ['require_parameters' => true, 'data_collection' => 'deny']],
        'profile' => ['output_format' => 'json_object', 'diagnostic_output_tokens' => 2048, 'safety_output_tokens' => 2048, 'safety_timeout_seconds' => 12]],
], json_decode((string) env('PM_AI_COMPATIBLE_PROVIDERS', '{}'), true, 512, JSON_THROW_ON_ERROR));
// Do not relax the existing privacy policy or silently accept unsupported parameters.
$compatible['openrouter']['options']['provider']['data_collection'] = 'deny';
$compatible['openrouter']['options']['provider']['require_parameters'] = true;

return [
    // Transport implementations, not model selections. Credentials remain in the encrypted registry.
    'native' => [
        'openai' => ['label' => 'OpenAI', 'class' => OpenAiResponsesProvider::class, 'slot' => 'api_key', 'capabilities' => ['Text generation','Moderation','Embeddings','Vision','Image generation'], 'model_pattern' => '/^(?:gpt-[A-Za-z0-9.-]+|o[1-9][0-9]*(?:-[A-Za-z0-9.-]+)?)$/D'],
        'gemini' => ['label' => 'Google Gemini', 'class' => GeminiTrendProvider::class, 'slot' => 'gemini_api_key', 'capabilities' => ['Text generation','Embeddings','Vision'], 'model_pattern' => '/^gemini-[A-Za-z0-9.-]+$/D'],
        'anthropic' => ['label' => 'Anthropic', 'class' => AnthropicMessagesProvider::class, 'slot' => 'anthropic_api_key', 'capabilities' => ['Text generation','Vision'], 'model_pattern' => '/^claude-[A-Za-z0-9.-]+$/D'],
    ],
    // Trusted deployment configuration only. Never accept arbitrary URLs from a browser.
    'compatible' => $compatible,
];
