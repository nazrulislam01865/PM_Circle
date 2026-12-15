<?php

require __DIR__.'/../../app/Domain/DailyChallenge/Services/GenerationTemplate.php';

use App\Domain\DailyChallenge\Services\GenerationTemplate;

$assert = static function (bool $passed, string $label): void {
    if (! $passed) throw new RuntimeException('FAIL: '.$label);
    echo 'PASS: '.$label.PHP_EOL;
};
$template = ['tone'=>'Natural English', 'guidance'=>'Fictional workplace', 'title'=>'Specific decision title',
    'situation'=>'Write 140 words', 'question'=>'Ask one choice', 'takeaway'=>'Explain learning',
    'facts'=>'Facts only', 'tag_instruction'=>'Two approved tags', 'criteria'=>'Exactly ten points', 'tags'=>'Planning, Risk'];
// Match the exact complete admission snapshot at publication, including fixed rubrics.
$rules = array_replace($template, ['fixed_rubric'=>[], 'cover_enabled'=>true]);
$pinned = GenerationTemplate::snapshot($rules);
$assert(array_key_exists('fixed_rubric', $pinned) && $pinned['fixed_rubric'] === [], 'empty fixed rubric is included in the snapshot');
$assert(GenerationTemplate::matchesSnapshot($pinned, $rules), 'unchanged template passes publication comparison');
$assert(GenerationTemplate::matchesSnapshot(array_reverse($pinned, true), $rules), 'legacy snapshot key ordering does not block publication');
$assert(GenerationTemplate::matchesSnapshot($pinned, array_replace($rules, ['cover_enabled'=>false])), 'non-template settings do not change the template snapshot');
$fixedRules = array_replace($rules, ['fixed_rubric'=>[['key'=>'analysis','description'=>'Analyze','max_points'=>5],['key'=>'decision','description'=>'Decide','max_points'=>5]]]);
$fixedPinned = GenerationTemplate::snapshot($fixedRules);
$assert(GenerationTemplate::matchesSnapshot($fixedPinned, $fixedRules), 'unchanged fixed rubric passes publication comparison');
$assert(! GenerationTemplate::matchesSnapshot($pinned, $fixedRules), 'adding a fixed rubric requires review');
$changedRubric = $fixedRules; $changedRubric['fixed_rubric'][0]['description'] = 'Changed assessment instruction';
$assert(! GenerationTemplate::matchesSnapshot($fixedPinned, $changedRubric), 'changed fixed rubric requires review');
$assert(! GenerationTemplate::matchesSnapshot($pinned, array_replace($rules, ['question'=>'Changed question'])), 'changed editorial instruction requires review');
$incomplete = $pinned; unset($incomplete['fixed_rubric']);
$assert(! GenerationTemplate::matchesSnapshot($incomplete, $rules) && ! GenerationTemplate::matchesSnapshot([], $rules) && ! GenerationTemplate::matchesSnapshot('invalid', $rules), 'incomplete and unreadable snapshots remain blocked');
