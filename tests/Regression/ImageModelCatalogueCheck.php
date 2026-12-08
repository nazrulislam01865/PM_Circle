<?php

require __DIR__.'/../../app/Domain/AI/Services/EditorialImageConnection.php';

use App\Domain\AI\Services\EditorialImageConnection;

$checks = 0;
foreach ([true => ['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-future-test', 'chatgpt-image-latest', 'gpt-6-luna', 'gpt-5.6-luna'], false => ['gpt-5-nano', 'gemini-image-test', 'gpt-image-', 'gpt-image-2.6-flare ', 'dall-e-3']] as $expected => $models) {
    foreach ($models as $model) {
        if (EditorialImageConnection::supportsIdentifier($model) !== (bool) $expected) {
            throw new RuntimeException('Incorrect image protocol classification: '.$model);
        }
        $checks++;
    }
}
echo "$checks image protocol assertions passed.\n";

[$endpoint, $payload] = EditorialImageConnection::request('gpt-6-luna', 'test');
if ($endpoint !== '/responses' || $payload['model'] !== 'gpt-6-luna' || isset($payload['tools'][0]['model']) || $payload['tool_choice']['type'] !== 'image_generation' || isset($payload['tools'][0]['n']) || $payload['store'] !== false || $payload['max_tool_calls'] !== 1) {
    throw new RuntimeException('Incorrect Responses API image tool routing.');
}
[$endpoint, $payload] = EditorialImageConnection::request('gpt-image-2.5-flare', 'test');
if ($endpoint !== '/images/generations' || $payload['model'] !== 'gpt-image-2.5-flare' || $payload['n'] !== 1) {
    throw new RuntimeException('Existing Images API routing changed.');
}
if (EditorialImageConnection::directIdentifier('gpt-6-luna')) throw new RuntimeException('Mainline model incorrectly classified as direct image model.');
echo "3 API routing assertions passed.\n";

// Standalone check: mirror the subset of Laravel data_get used by the decoder.
if (! function_exists('data_get')) {
    function data_get($data, $path, $default = null) {
        foreach (explode('.', $path) as $key) {
            if (! is_array($data) || ! array_key_exists($key, $data)) return $default;
            $data = $data[$key];
        }
        return $data;
    }
}
$sample = ['status'=>'completed', 'output'=>[['type'=>'message'], ['type'=>'image_generation_call','status'=>'completed','result'=>base64_encode('sample-image')]], 'usage'=>['input_tokens'=>10,'output_tokens'=>5,'input_tokens_details'=>['cached_tokens'=>2]], 'tool_usage'=>['image_gen'=>['input_tokens'=>20,'output_tokens'=>100]]];
[$bytes, $input, $output, $cached, $tool] = EditorialImageConnection::result('gpt-6-luna', $sample);
if ([$bytes,$input,$output,$cached,$tool] !== ['sample-image',10,5,2,$sample['tool_usage']['image_gen']]) throw new RuntimeException('Responses image decode failed.');
$sample['output'][] = $sample['output'][1];
if (EditorialImageConnection::result('gpt-6-luna', $sample)[0] !== false) throw new RuntimeException('Multiple generated images must not be accepted.');
$direct = EditorialImageConnection::result('gpt-image-2.5-flare', ['data'=>[['b64_json'=>base64_encode('sample-image')]],'usage'=>['input_tokens'=>10,'output_tokens'=>5]]);
if ($direct !== ['sample-image',10,5,0,null]) throw new RuntimeException('Direct image decode changed.');
echo "3 response decoding assertions passed.\n";

foreach (EditorialImageConnection::SIZES as $size) {
    [$endpoint, $body] = EditorialImageConnection::request('gpt-6-luna', 'test', $size);
    if ($body['model'] !== 'gpt-6-luna' || $body['tools'][0]['size'] !== $size || isset($body['tools'][0]['model'])) throw new RuntimeException('Configured Responses image size/model not retained.');
    [$endpoint, $body] = EditorialImageConnection::request('gpt-image-2.5-flare', 'test', $size);
    if ($body['size'] !== $size || $body['model'] !== 'gpt-image-2.5-flare') throw new RuntimeException('Configured direct image size/model not retained.');
}
echo "6 aspect ratio routing assertions passed.\n";
