<?php

function env($key, $default = null) {
    if ($key !== 'PM_AI_COMPATIBLE_PROVIDERS') return $default;
    return json_encode([
        'openrouter' => ['options' => ['provider' => ['data_collection' => 'allow', 'require_parameters' => false]], 'models' => ['vendor/strict-model' => ['output_format' => 'json_schema', 'reasoning' => ['effort' => 'low']]]],
        'future_api' => ['label' => 'Future API', 'endpoint' => 'https://api.example.com/v1/chat/completions', 'profile' => ['output_format' => 'json_object', 'token_parameter' => 'max_completion_tokens', 'diagnostic_output_tokens' => 1024, 'safety_output_tokens' => 1536], 'models' => ['vendor/strict-model' => ['output_format' => 'json_schema', 'reasoning' => ['enabled' => false], 'safety_output_tokens' => 768]]],
        'invalid_profile' => ['label' => 'Invalid settings', 'endpoint' => 'https://invalid.example.com/v1/chat/completions', 'profile' => ['safety_output_tokens' => 9000]],
    ], JSON_THROW_ON_ERROR);
}
function config($key, $default = null) {
    static $settings;
    $settings ??= require dirname(__DIR__, 2).'/config/pm-ai-providers.php';
    return match ($key) {'pm-ai-providers.native' => $settings['native'], 'pm-ai-providers.compatible' => $settings['compatible'], default => $default};
}
require dirname(__DIR__, 2).'/app/Domain/AI/Contracts/AiProvider.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Services/AiProviderRegistry.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Providers/CompatibleChatProvider.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Support/AiFailure.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Support/ProviderHttpFailure.php';
use App\Domain\AI\Providers\CompatibleChatProvider as Chat;
use App\Domain\AI\Services\AiProviderRegistry as Registry;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\ProviderHttpFailure as Failure;
$count = 0;
function check(bool $condition): void { global $count; if (!$condition) throw new RuntimeException('Check failed: '.($count+1)); $count++; }
function expectFailure(callable $fn, string $code, ?array $usage = null): void {
    try { $fn(); throw new RuntimeException('Expected '.$code); }
    catch (AiFailure $failure) { check($failure->safeCode === $code); check($failure->usage === $usage); check(!$failure->retrySafe); }
}
$schema = ['type' => 'object', 'properties' => ['ok' => ['type' => 'boolean'], 'message' => ['type' => 'string']], 'required' => ['ok', 'message'], 'additionalProperties' => false];
$p = Registry::chatProfile('openrouter', 'openrouter/free');
check($p['output_format'] === 'json_object' && $p['reasoning'] === null && $p['diagnostic_output_tokens'] === 2048 && $p['safety_output_tokens'] === 2048);
$b = Chat::body('openrouter', 'openrouter/free', 'Return JSON', 'Synthetic test', $schema, 2048);
check($b['response_format'] === ['type'=>'json_object']);
check($b['provider']['require_parameters'] && $b['provider']['data_collection'] === 'deny');
check($b['max_tokens'] === 2048 && !isset($b['reasoning'], $b['max_completion_tokens']));
check(str_contains($b['messages'][0]['content'], json_encode($schema, JSON_THROW_ON_ERROR)));
check($b['messages'][1]['content'] === 'Synthetic test' && $b['stream'] === false);
$b = Chat::body('openrouter', 'vendor/strict-model', 'System', 'Input', $schema, 500);
check($b['response_format']['json_schema']['strict'] && $b['response_format']['json_schema']['schema'] === $schema);
check($b['reasoning'] === ['effort'=>'low'] && $b['messages'][0]['content'] === 'System');
$b = Chat::body('future_api', 'vendor/strict-model', 'System', 'Input', $schema, 768);
check($b['max_completion_tokens'] === 768 && !isset($b['max_tokens'], $b['provider']));
check($b['reasoning'] === ['enabled'=>false] && $b['response_format']['type'] === 'json_schema');
check(Registry::chatProfile('future_api', 'vendor/strict-model')['safety_output_tokens'] === 768);
check(Registry::chatProfile('future_api', 'vendor/other')['safety_output_tokens'] === 1536);
check(Registry::chatProfile('future_api', 'vendor/other')['diagnostic_output_tokens'] === 1024);
check(Registry::chatFingerprint('openrouter','openrouter/free') !== Registry::chatFingerprint('openrouter','vendor/strict-model'));
check(Registry::chatFingerprint('openai','gpt-test') === null);
expectFailure(fn() => Registry::chatProfile('invalid_profile', 'vendor/model'), 'MODEL_CAPABILITY_INVALID');
// Reproduce the user's successful and truncated responses using synthetic data. Reasoning is already part of completion_tokens.
$usage = ['input_tokens'=>23, 'output_tokens'=>200, 'cached_tokens'=>0];
$payload = ['choices'=>[['finish_reason'=>'stop','message'=>['content'=>'{"ok":true,"message":"OK"}']]], 'usage'=>['prompt_tokens'=>23,'completion_tokens'=>200,'total_tokens'=>223,'completion_tokens_details'=>['reasoning_tokens'=>180]]];
check(Chat::decodeResult($payload, $schema) === [...$usage, 'result'=>['ok'=>true,'message'=>'OK']]);
$truncated = $payload; $truncated['choices'][0]['finish_reason']='length'; $truncated['choices'][0]['message']['content']=null;
expectFailure(fn() => Chat::decodeResult($truncated, $schema), 'OUTPUT_TRUNCATED', $usage);
expectFailure(fn() => Chat::decodeResult($truncated, $schema, true), 'MODERATION_OUTPUT_TRUNCATED', $usage);
foreach ([null, '```json {"ok":true,"message":"OK"} ```', '{"ok":true}', '{"ok":"true","message":"OK"}', '{"ok":true,"message":"OK","extra":1}', '[{"ok":true,"message":"OK"}]'] as $invalid) {
    $bad = $payload; $bad['choices'][0]['message']['content']=$invalid;
    expectFailure(fn() => Chat::decodeResult($bad, $schema), 'INVALID_AI_RESPONSE', $usage);
}
$bad = $payload; $bad['choices'][0]['message']['content']='{"allowed":"yes"}';
$safetySchema = ['type'=>'object','properties'=>['allowed'=>['type'=>'boolean']],'required'=>['allowed'],'additionalProperties'=>false];
expectFailure(fn() => Chat::decodeResult($bad, $safetySchema, true), 'MODERATION_INVALID_RESPONSE', $usage);
$bad['choices'][0]['message']['content']='{"allowed":false}';
check(Chat::decodeResult($bad, $safetySchema, true)['result'] === ['allowed'=>false]);
$bad = $payload; $bad['choices'][0]['finish_reason']='content_filter';
expectFailure(fn() => Chat::decodeResult($bad, $schema), 'CONTENT_REJECTED', $usage);
$bad = $payload; unset($bad['usage']);
expectFailure(fn() => Chat::decodeResult($bad, $schema), 'PROVIDER_STATUS_UNKNOWN');
$nested = ['type'=>'object','properties'=>['items'=>['type'=>'array','items'=>['type'=>'integer','enum'=>[1,2]]],'next'=>['type'=>['string','null']]],'required'=>['items','next'],'additionalProperties'=>false];
check(Chat::matchesSchema(json_decode('{"items":[1,2],"next":null}'), $nested));
check(!Chat::matchesSchema(json_decode('{"items":[3],"next":null}'), $nested));
check(!Chat::matchesSchema(json_decode('{"items":{},"next":null}'), $nested));
check(!Chat::matchesSchema(json_decode('{"items":["1"],"next":null}'), $nested));
check(!Chat::matchesSchema(json_decode('{"items":[1],"next":false}'), $nested));
foreach (['Filter by Parameters'=>'PROVIDER_PARAMETERS_UNAVAILABLE','Filter by Data Policy'=>'PROVIDER_PRIVACY_UNAVAILABLE'] as $step=>$code) {
    check(Failure::code(404, Failure::errorCode(['error'=>['code'=>404,'metadata'=>['failed_routing_step'=>$step]]])) === $code);
    check(!Failure::allowsFallback(new AiFailure($code, 503, retrySafe:true)));
    check(!Failure::canDefer(new AiFailure($code, 503, retrySafe:true)));
}
check(Failure::code(404, 'model_not_found') === 'PROVIDER_MODEL_NOT_FOUND');
check(Failure::code(404, null) === 'PROVIDER_RESOURCE_NOT_FOUND');
echo "$count compatible capability and response validation assertions passed\n";
