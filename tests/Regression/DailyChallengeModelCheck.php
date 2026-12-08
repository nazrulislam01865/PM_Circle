<?php

// Standalone compatibility policy check (no framework installation required).
require __DIR__.'/../../app/Domain/AI/Services/AiFeatureRouting.php';
use App\Domain\AI\Services\AiFeatureRouting;

$valid = ['gpt-5-nano', 'gpt-5-mini', 'gpt-5', 'gpt-5.2', 'gpt-5.4-mini', 'gpt-4.1-mini', 'gpt-4o', 'gpt-5-nano-2025-08-07', 'gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-terra', 'gpt-5.6-luna'];
$invalid = ['gpt-image-1', 'gpt-4o-audio-preview', 'gpt-4o-realtime-preview', 'gpt-5-pro', 'gpt-5-codex', 'omni-moderation-latest', 'gemini-2.5-flash', 'claude-sonnet-4', 'gpt-5-mini-invalid', 'gpt-5-nano ', 'your_model', 'gpt-6-unknown', 'gpt-6-luna-audio', 'gpt-6-luna-realtime'];
foreach ([[$valid, true], [$invalid, false]] as [$models, $expected]) {
    foreach ($models as $model) {
        if (AiFeatureRouting::dailyModelIdentifier($model) !== $expected) {
            fwrite(STDERR, "Unexpected eligibility: $model\n");
            exit(1);
        }
        echo "PASS: $model\n";
    }
}
