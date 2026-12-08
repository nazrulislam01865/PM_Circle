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
catch (AiFailure $e) { $assert($e->safeCode === 'INVALID_TAGS', 'invalid tag output rejected'); }
$usage = ['input_tokens'=>10,'cached_tokens'=>0,'output_tokens'=>5];
$provider = new ProviderSafety;
$calls = 0;
$result = $provider->run([], static fn () => ['result'=>$content, ...$usage], static function ($text, $stage) use (&$calls, $usage) {
    $calls++;
    return ['result'=>$stage === 'output' ? ['allowed'=>true,'template_compliant'=>false,'template_issues'=>['INVALID_DECISION_QUESTION']] : ['allowed'=>true], ...$usage];
}, true);
$assert($calls === 2 && $result['template_verified'] === false && $result['input_tokens'] === 30, 'independent verdict shares existing safety calls and token accounting');
try { $provider->run([], static fn () => ['result'=>$content,...$usage], static fn ($text,$stage) => ['result'=>$stage==='output'?['allowed'=>false,'template_compliant'=>true,'template_issues'=>[]]:['allowed'=>true],...$usage], true); $assert(false,'safety cannot be overridden'); }
catch (AiFailure $e) { $assert($e->safeCode === 'CONTENT_REJECTED', 'safety cannot be overridden by compliance'); }

require __DIR__.'/../../app/Domain/DailyChallenge/Services/CorrectiveGeneration.php';
require __DIR__.'/../../app/Domain/AI/Services/AiFeatureCatalog.php';
$corrective = \App\Domain\DailyChallenge\Services\CorrectiveGeneration::class;
$assert($corrective::limit(['corrective_retry_limit'=>5]) === 3 && $corrective::limit(['corrective_retry_limit'=>0]) === 1, 'corrective retry ceiling and disabled mode');
$assert($corrective::canCorrect(new AiFailure('INVALID_TAGS')) && ! $corrective::canCorrect(new AiFailure('PROVIDER_STATUS_UNKNOWN')) && ! $corrective::canCorrect(new AiFailure('CONTENT_REJECTED')) && ! $corrective::canCorrect(new AiFailure('INVALID_AI_RESPONSE', details:['stage'=>'output'])), 'only known recoverable generation failures qualify');
$assert(str_contains($corrective::instructions(['INVALID_TAGS','INVALID_ASSESSMENT_CRITERIA','untrusted text']), 'totaling exactly 10') && ! str_contains($corrective::instructions(['untrusted text']), 'untrusted text'), 'corrective instructions use allowlisted diagnostics only');
$assert($result['template_issues'] === ['INVALID_DECISION_QUESTION'], 'independent reviewer identifies field-specific mismatch');
$assert($bad['issues'] === ['INVALID_TAGS'], 'tag mismatch exposes specific diagnostic');
$catalog = new \App\Domain\AI\Services\AiFeatureCatalog;
$valid = array_replace($content, ['rubric_criteria'=>[['key'=>'risk','description'=>'Assess risk','max_points'=>5],['key'=>'action','description'=>'Choose action','max_points'=>5]]]);
$assert($catalog->validate('scenario_generate',$valid,null,3) === $valid, 'valid structured output unchanged');
foreach (['rubric_criteria'=>'INVALID_ASSESSMENT_CRITERIA','topics'=>'INVALID_TAGS','learner_prompt'=>'INVALID_DECISION_QUESTION'] as $field=>$code) {
    $invalid = $valid; unset($invalid[$field]);
    try { $catalog->validate('scenario_generate',$invalid,null,3); $assert(false,'missing '.$field); }
    catch (AiFailure $e) { $assert($e->safeCode === $code, 'missing '.$field.' diagnostic'); }
}
$invalid = $valid; $invalid['rubric_criteria'][0]['max_points'] = 3;
try { $catalog->validate('scenario_generate',$invalid,null,3); $assert(false,'rubric total'); }
catch (AiFailure $e) { $assert($e->safeCode === 'INVALID_ASSESSMENT_CRITERIA','rubric total diagnostic'); }
