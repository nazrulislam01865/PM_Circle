<?php

require __DIR__.'/../../app/Services/Learning/QuestionAnswers.php';
require __DIR__.'/../../app/Support/Admin/QuestionTypeMasterData.php';

use App\Services\Learning\QuestionAnswers;
require __DIR__.'/../../app/Support/Admin/PmpQuestionTypes.php';

use App\Support\Admin\QuestionTypeMasterData;
use App\Support\Admin\PmpQuestionTypes;

$rows = array_map(fn ($code) => ['value' => $code, 'label' => 'Custom '.$code], array_reverse(QuestionAnswers::TYPES));
$rows[] = ['value' => 'unsupported', 'label' => 'Unsupported'];
$pmp = PmpQuestionTypes::editorOptions(QuestionTypeMasterData::filter($rows, 'pmp'));
$checks = [
    'course retains all supported rows and configured order' => QuestionTypeMasterData::filter($rows, 'course') === array_slice($rows, 0, 6),
    'PMP displays all catalog rows in configured order' => QuestionTypeMasterData::filter($rows, 'pmp') === array_slice($rows, 0, 6),
    'PMP retains the administrator label' => $pmp[5]['label'] === 'Custom single_choice',
    'PMP options have distinct stable values' => count(array_unique(array_column($pmp, 'value'))) === 6,
    'PMP exposes non-single types but only single can save' => array_column(array_filter($pmp, fn ($row) => $row['can_save']), 'value') === ['Single Select'],
    'Retired single type is available only for existing questions' => PmpQuestionTypes::editorOptions([], 'Single Select')[0]['can_save'] && PmpQuestionTypes::editorOptions([]) === [],
    'unknown module fails closed' => QuestionTypeMasterData::filter($rows, 'unknown') === [],
    'empty master catalog produces no choices' => QuestionTypeMasterData::filter([], 'course') === [],
];
foreach ($checks as $label => $passed) {
    if (! $passed) throw new RuntimeException($label);
    echo "PASS: {$label}\n";
}
