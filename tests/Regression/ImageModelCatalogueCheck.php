<?php

require __DIR__.'/../../app/Domain/AI/Services/EditorialImageConnection.php';

use App\Domain\AI\Services\EditorialImageConnection;

$checks = 0;
foreach ([true => ['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-future-test', 'chatgpt-image-latest'], false => ['gpt-5-nano', 'gemini-image-test', 'gpt-image-', 'gpt-image-2.6-flare ', 'dall-e-3']] as $expected => $models) {
    foreach ($models as $model) {
        if (EditorialImageConnection::supportsIdentifier($model) !== (bool) $expected) {
            throw new RuntimeException('Incorrect image protocol classification: '.$model);
        }
        $checks++;
    }
}
echo "$checks image protocol assertions passed.\n";
