<?php

// Standalone test for the template contract and the reused output safety verdict.
// ASCII fixtures allow this test to run even in a minimal PHP CLI without mbstring.
if (! function_exists('mb_strlen')) { function mb_strlen(string $value): int { return strlen($value); } }
if (! function_exists('mb_strtolower')) { function mb_strtolower(string $value): string { return strtolower($value); } }
require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/DailyChallenge/Services/WorkspaceRules.php';
require __DIR__.'/../../app/Domain/DailyChallenge/Services/GenerationTemplate.php';
require __DIR__.'/../../app/Domain/AI/Providers/ProviderSafety.php';

use App\Domain\AI\Providers\ProviderSafety;
use App\Domain\AI\Support\AiFailure;
use App\Domain\DailyChallenge\Services\GenerationTemplate;

$assert = static function (bool $passed, string $label): void {
    if (! $passed) throw new RuntimeException('FAIL: '.$label);
    echo 'PASS: '.$label.PHP_EOL;
};
$template = ['tone'=>'Natural English', 'guidance'=>str_repeat('x', 6000), 'title'=>'Specific decision title',
    'situation'=>'Write 140 words', 'question'=>'Ask one choice', 'takeaway'=>'Explain learning',
    'facts'=>'Facts only', 'tag_instruction'=>'Two approved tags', 'criteria'=>'Exactly ten points', 'tags'=>'Planning, Risk'];
$brief = ['workspace_template'=>$template, 'primary_topic'=>'Procurement', 'difficulty'=>'Advanced', 'excluded_keywords'=>['Hybrid']];
$instructions = GenerationTemplate::instructions($brief);
$assert(str_contains($instructions, $template['guidance']) && str_contains($instructions, $template['question']) && str_contains($instructions, 'learner_prompt'), 'all saved instructions preserved and mapped');
$content = ['title'=>'Supplier decision','summary'=>'Compare options.','situation'=>'A supplier must deliver.', 'learner_prompt'=>'What approach would you choose?',
    'known_facts'=>['Deadline exists','Risk is known'],'topics'=>['planning','Risk'], 'difficulty'=>'Advanced','focus'=>'Procurement', 'rubric_criteria'=>[], 'template_issues'=>[]];
$good = GenerationTemplate::inspect($content, $brief);
$assert(! $good['requires_review'] && $good['content']['topics'] === ['Planning','Risk'] && ! array_key_exists('template_issues', $good['content']), 'compliant output normalized without leaking internal review fields');
$bad = GenerationTemplate::inspect(array_replace($content, ['focus'=>'Other','difficulty'=>'Beginner']), $brief);
$assert($bad['requires_review'] && $bad['content']['focus'] === 'Other' && $bad['content']['difficulty'] === 'Beginner', 'wrong topic and difficulty are held, not hidden by rewriting');
$bad = GenerationTemplate::inspect(array_replace($content, ['topics'=>['Planning','Unknown']]), $brief);
$assert($bad['requires_review'] && $bad['content']['topics'] === ['Planning'], 'unapproved tags held for review and removed');
$assert(GenerationTemplate::inspect(array_replace($content, ['situation'=>'Hybrid delivery']), $brief)['requires_review'], 'excluded keyword blocks automatic release');
$assert(GenerationTemplate::inspect(array_replace($content, ['template_issues'=>['question does not comply']]), $brief)['requires_review'], 'generator self-reported violation blocks release');
$missing = $content; unset($missing['template_issues']);
$assert(GenerationTemplate::inspect($missing, $brief)['requires_review'], 'missing self-check requires review');
try { GenerationTemplate::inspect(array_replace($content, ['topics'=>['Unknown']]), $brief); $assert(false, 'invalid tag output rejected'); }
catch (AiFailure $e) { $assert($e->safeCode === 'INVALID_AI_RESPONSE', 'invalid tag output rejected'); }
$usage = ['input_tokens'=>10,'cached_tokens'=>0,'output_tokens'=>5];
$provider = new ProviderSafety;
$calls = 0;
$result = $provider->run([], static fn () => ['result'=>$content, ...$usage], static function ($text, $stage) use (&$calls, $usage) {
    $calls++;
    return ['result'=>$stage === 'output' ? ['allowed'=>true,'template_compliant'=>false] : ['allowed'=>true], ...$usage];
}, true);
$assert($calls === 2 && $result['template_verified'] === false && $result['input_tokens'] === 30, 'independent verdict shares existing safety calls and token accounting');
try { $provider->run([], static fn () => ['result'=>$content,...$usage], static fn ($text,$stage) => ['result'=>$stage==='output'?['allowed'=>false,'template_compliant'=>true]:['allowed'=>true],...$usage], true); $assert(false,'safety cannot be overridden'); }
catch (AiFailure $e) { $assert($e->safeCode === 'CONTENT_REJECTED', 'safety cannot be overridden by compliance'); }
