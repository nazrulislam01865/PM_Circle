<?php
function env($key, $default = null) { return $default; }
function config($key, $default = null) {
    static $definitions = null;
    $definitions ??= require dirname(__DIR__, 2).'/config/pm-ai-providers.php';
    return match ($key) {'pm-ai-providers.native'=>$definitions['native'], 'pm-ai-providers.compatible'=>[...$definitions['compatible'], 'another_provider'=>['label'=>'Another provider','endpoint'=>'https://api.example.com/v1/chat/completions']], default=>$default};
}
require dirname(__DIR__, 2).'/app/Domain/AI/Contracts/AiProvider.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Services/AiProviderRegistry.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Providers/CompatibleChatProvider.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Support/AiFailure.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Services/AiFeatureCatalog.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Services/AiWorkspaceProviders.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Services/AiRuntimeSettings.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Services/AiFeatureRouting.php';
require dirname(__DIR__, 2).'/app/Domain/AI/Providers/ProviderSafety.php';
use App\Domain\AI\Services\{AiFeatureCatalog, AiFeatureRouting, AiRuntimeSettings, AiWorkspaceProviders};
use App\Domain\AI\Providers\ProviderSafety;
use App\Domain\AI\Support\AiFailure;
$count = 0;
function verify(bool $condition): void { global $count; if (!$condition) throw new RuntimeException('Assertion failed: '.($count+1)); ++$count; }
foreach (array_keys(AiFeatureCatalog::FEATURES) as $feature) {
    foreach (AiWorkspaceProviders::supported() as $provider) {
        verify(AiFeatureRouting::supportsAdapter($feature, $provider));
        $slot = AiFeatureRouting::slot($feature, $provider);
        verify(AiRuntimeSettings::slots()[$slot]['provider'] === $provider);
        verify(in_array($slot, AiFeatureRouting::compatibleSlots($feature), true));
    }
}
verify(AiFeatureRouting::compatibleSlots('resume_extract') === ['resume_extract_api_key', 'api_key']);
verify(!AiFeatureRouting::supportsAdapter('resume_extract','gemini'));
verify(!AiFeatureRouting::supportsAdapter('resume_extract','anthropic'));
verify(!AiFeatureRouting::supportsAdapter('unknown_feature','openai'));
verify(!AiFeatureRouting::supportsAdapter('pmp_explain','unknown_adapter'));
foreach (['gpt-future'=>'openai','o9-test'=>'openai','gemini-future'=>'gemini','claude-future'=>'anthropic','other'=>null] as $model=>$adapter) verify(\App\Domain\AI\Services\AiProviderRegistry::legacyModelProvider($model)===$adapter);
$registry = \App\Domain\AI\Services\AiProviderRegistry::class;
$chat = \App\Domain\AI\Providers\CompatibleChatProvider::class;
verify($registry::isCompatibleChat('openrouter'));
verify($registry::isCompatibleChat('another_provider'));
verify($registry::slot('another_provider') === 'another_provider_api_key');
verify($registry::forHost('api.example.com') === 'another_provider');
verify($registry::validModel('openrouter','vendor/model:free'));
verify(!$registry::validModel('openrouter','invalid model'));
verify(!$registry::validModel('unknown','vendor/model'));
verify(!AiFeatureRouting::supportsAdapter('resume_extract','another_provider'));
$body = $chat::body('openrouter','vendor/model:free','System','Input',['type'=>'object'],123);
verify($body['model']==='vendor/model:free' && $body['max_tokens']===123 && $body['response_format']['type']==='json_object' && str_contains($body['messages'][0]['content'], 'required JSON schema'));
verify($body['provider']['require_parameters'] && $body['provider']['data_collection']==='deny' && !isset($body['reasoning']));
verify($chat::usage(['usage'=>['prompt_tokens'=>15,'completion_tokens'=>7,'prompt_tokens_details'=>['cached_tokens'=>3]]]) === ['input_tokens'=>15,'output_tokens'=>7,'cached_tokens'=>3]);
verify($chat::usage(['usage'=>['prompt_tokens'=>2,'completion_tokens'=>1,'prompt_tokens_details'=>['cached_tokens'=>3]]])===null);
verify($chat::usage(['usage'=>['prompt_tokens'=>2,'completion_tokens'=>1,'prompt_tokens_details'=>['cache_write_tokens'=>1]]])===null);
verify($chat::usage([])===null);
$usage = fn(array $result) => ['result'=>$result,'input_tokens'=>5,'output_tokens'=>2,'cached_tokens'=>0];
$safety = new ProviderSafety;
$calls=[];
$context=['_ai_feature_code'=>'pmp_explain','message'=>'Explain the project schedule.'];
$output=$safety->generateWithSafety($context, [], function() use (&$calls,$usage) { $calls[]='generate'; return $usage(['answer'=>'Schedule']); }, function($instructions,$input,$schema,$limit) use (&$calls,$usage) { $calls[]='screen'; verify($input['_ai_feature_code']==='pmp_explain' && $schema===ProviderSafety::SCHEMA); return $usage(['allowed'=>true]); });
verify($calls===['screen','generate','screen']);
verify($output['input_tokens']===15 && $output['output_tokens']===6);
try { $safety->generateWithSafety($context, [], fn()=>throw new RuntimeException('Unsafe generation must not run'),fn()=>$usage(['allowed'=>false])); throw new RuntimeException('Expected rejection'); } catch(AiFailure $failure) { verify($failure->safeCode==='CONTENT_REJECTED'); verify($failure->usage['input_tokens']===5); }
echo "$count provider capability, routing and shared safety assertions passed\n";
