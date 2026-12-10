<?php

// Standalone domain regression. Run with PHP mbstring enabled.
require __DIR__.'/../../app/Services/Learning/QuestionAnswers.php';
require __DIR__.'/../../app/Services/Learning/CourseWorkbookMapper.php';

use App\Services\Learning\QuestionAnswers;
use App\Services\Learning\CourseWorkbookMapper;

function check(bool $ok, string $label): void
{
    if (! $ok) throw new RuntimeException($label);
    echo "PASS: {$label}\n";
}

$options = ['A'=>'First', 'B'=>'Second', 'C'=>'Third', 'D'=>'Fourth'];
$reasons = ['A'=>'Reason A', 'B'=>'', 'C'=>'Reason C', 'D'=>'Reason D'];
$single = ['options'=>$options, 'correct_option'=>'B', 'explanation'=>'Correct feedback', 'option_explanations'=>$reasons];
check(QuestionAnswers::errors($single) === [], 'single choice accepts separate reasons');
check(QuestionAnswers::prepare($single)['option_explanations'] === ['A'=>'Reason A','C'=>'Reason C','D'=>'Reason D'], 'distinct reasons preserved without filling the blank correct option');
check(isset(QuestionAnswers::errors([...$single,'option_explanations'=>['A'=>'Reason A','D'=>'Reason D']])['option_explanations.C']), 'missing wrong option reason rejected');
check(isset(QuestionAnswers::errors([...$single,'option_explanations'=>[...$reasons,'C'=>str_repeat('x',10001)]])['option_explanations.C']), 'option explanation above 10000 characters rejected');
check(QuestionAnswers::errors([...$single,'option_explanations'=>[...$reasons,'C'=>str_repeat('x',10000)]]) === [], '10000 character reason accepted');
check(QuestionAnswers::errors(['question_type'=>'multiple_choice','options'=>$options,'correct_option'=>'A,C','explanation'=>'Correct feedback','option_explanations'=>['B'=>'Reason B','D'=>'Reason D']]) === [], 'multiple choice checks every incorrect option');
check(isset(QuestionAnswers::errors(['question_type'=>'multiple_choice','options'=>$options,'correct_option'=>'A,C','option_explanations'=>['B'=>'Reason B']])['option_explanations.D']), 'multiple choice missing reason rejected');
check(QuestionAnswers::errors(['question_type'=>'true_false','correct_option'=>'A','explanation'=>'Correct feedback','option_explanations'=>['B'=>'False is wrong']]) === [], 'true false uses only A and B');
check(isset(QuestionAnswers::errors(['question_type'=>'true_false','correct_option'=>'A','option_explanations'=>[]])['option_explanations.B']), 'true false requires wrong option reason');
check(QuestionAnswers::errors(['options'=>$options,'correct_option'=>'B']) === [], 'legacy question without reasons remains valid');
check(QuestionAnswers::prepare(['question_type'=>'numeric','correct_option'=>'12','option_explanations'=>['A'=>'Old reason']])['option_explanations'] === null, 'switching to numeric clears option reasons');
check(QuestionAnswers::grade(QuestionAnswers::prepare($single),'B') === true && QuestionAnswers::grade(QuestionAnswers::prepare($single),'A') === false, 'grading unchanged');

$sheets = [];
foreach (CourseWorkbookMapper::HEADERS as $sheet=>$headers) $sheets[$sheet] = [1=>$headers];
$sheets['Courses'][1][] = 'course_summary';
$sheets['Courses'][2] = ['C1','Course title','Course description','Learners','Beginner','English','Study outcome','Short summary'];
$sheets['Modules'][2] = ['M1','C1','1','Module title','Module summary'];
$sheets['Lessons'][2] = ['L1','M1','1','Lesson title','reading','Outcome','','',''];
$sheets['Reading'][2] = ['L1','1','Reading heading','Reading body'];
$sheets['Knowledge_Check'][1] = [...$sheets['Knowledge_Check'][1], 'question_type', 'option_a_explanation','option_b_explanation','option_c_explanation','option_d_explanation'];
$sheets['Knowledge_Check'][2] = ['L1','1','Question','First','Second','Third','Fourth','B','Correct feedback','','single_choice','Reason A','','Reason C','Reason D'];
$choices = ['course_level'=>['Beginner'],'question_type'=>QuestionAnswers::TYPES,'course_question_kind'=>['question','scenario'],'course_question_difficulty'=>['Easy','Moderate','Hard']];
$mapper = new CourseWorkbookMapper;
$mapped = $mapper->map($sheets,$choices)[0];
check($mapped['presentation']['faq'] === [], 'omitted Course_FAQ generates no entries');
check($mapped['lessons'][0]['knowledge_checks'][0]['option_explanations'] === $reasons, 'bulk workbook preserves each explanation exactly');
check(QuestionAnswers::errors($mapped['lessons'][0]['knowledge_checks'][0]) === [], 'mapped question passes domain validation');
$sheets['Course_FAQ'] = [1=>CourseWorkbookMapper::OPTIONAL['Course_FAQ']];
check($mapper->map($sheets,$choices)[0]['presentation']['faq'] === [], 'header-only FAQ generates no entries');
$sheets['Course_FAQ'][2] = ['C1','1','Only my question?','Only my answer.'];
check($mapper->map($sheets,$choices)[0]['presentation']['faq'] === [['question'=>'Only my question?','answer'=>'Only my answer.']], 'only authored FAQ is imported');
$sheets['Knowledge_Check'][1] = array_slice($sheets['Knowledge_Check'][1],0,-4);
$sheets['Knowledge_Check'][2] = array_slice($sheets['Knowledge_Check'][2],0,-4);
check(!isset($mapper->map($sheets,$choices)[0]['lessons'][0]['knowledge_checks'][0]['option_explanations']), 'legacy bulk workbook remains supported without fabricated explanations');

$allReasons = [...$reasons,'B'=>'Reason B'];
$newQuestion = ['options'=>$options,'correct_option'=>'B','option_explanations'=>$allReasons];
check(QuestionAnswers::errors($newQuestion) === [], 'all option explanations need no duplicate general explanation');
check(isset(QuestionAnswers::errors([...$newQuestion,'option_explanations'=>$reasons])['option_explanations.B']), 'new format requires correct-option rationale');
check(isset(QuestionAnswers::errors([...$newQuestion,'kind'=>'question','scenario_text'=>'Actual scenario'])['kind']), 'contradictory scenario format rejected without losing authored text');
check(QuestionAnswers::prepare([...$newQuestion,'kind'=>'scenario','scenario_text'=>'Actual scenario'])['scenario_text'] === 'Actual scenario', 'scenario format preserves authored scenario');
check(QuestionAnswers::prepare([...$newQuestion,'kind'=>'question','scenario_text'=>null])['scenario_text'] === null, 'standard format stores no scenario');
check($mapped['lessons'][0]['knowledge_checks'][0]['revisit_section_order'] === null, 'new workbook omits obsolete revisit column');
