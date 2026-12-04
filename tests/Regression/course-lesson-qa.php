<?php

// Standalone mapper test; run with the project's PHP extensions and Composer dependencies.
if (is_file(__DIR__.'/../../vendor/autoload.php')) require_once __DIR__.'/../../vendor/autoload.php';
require_once __DIR__.'/../../app/Services/Learning/CourseWorkbookMapper.php';

use App\Services\Learning\CourseWorkbookMapper;
use Illuminate\Validation\ValidationException;

function checkLessonQa(bool $condition, string $message): void
{
    if (! $condition) throw new RuntimeException($message);
    echo "PASS: {$message}\n";
}

$sheets = [];
foreach (CourseWorkbookMapper::HEADERS as $sheet => $headers) $sheets[$sheet] = [1 => $headers];
$sheets['Courses'][1][] = 'course_summary';
$sheets['Courses'][2] = ['C1', 'Course', 'Full description', 'Learners', 'Beginner', 'English', 'Outcome', 'Short summary'];
$sheets['Modules'][2] = ['M1', 'C1', '1', 'Module', 'Summary'];
$sheets['Lessons'][2] = ['L1', 'M1', '1', 'Lesson', 'reading', 'Learn', '', '', ''];
$sheets['Lessons'][3] = ['L2', 'M1', '2', 'Second lesson', 'reading', 'Learn', '', '', ''];
$sheets['Reading'][2] = ['L1', '1', 'Introduction', 'Reading text'];
$sheets['Reading'][3] = ['L2', '1', 'Introduction', 'Reading text'];
$map = fn (array $input) => (new CourseWorkbookMapper)->map($input, ['course_level'=>['Beginner']])[0]['lessons'];
checkLessonQa(!isset($map($sheets)[0]['faq']), 'Legacy workbook without Lesson_QA remains valid');
$headers = ['lesson_id','item_order','question','answer'];
$sheets['Lesson_QA'] = [1 => $headers];
checkLessonQa(!isset($map($sheets)[0]['faq']), 'Empty optional Q&A sheet accepted');
$sheets['Lesson_QA'] += [2=>['L1','2','Question B','Answer B'],3=>['L2','1','Question C','Answer C'],4=>['L1','1','Question A','Answer A']];
$lessons = $map($sheets);
checkLessonQa(array_column($lessons[0]['faq'],'question') === ['Question A','Question B'], 'Q&A ordered within lesson');
checkLessonQa($lessons[1]['faq'] === [['question'=>'Question C','answer'=>'Answer C']], 'Q&A scoped to its lesson');
checkLessonQa($lessons[0]['cue_cards'] === [], 'Q&A is separate from cue cards');
$reject = function (array $rows, string $message) use ($sheets, $headers, $map): void {
    $input = $sheets;
    $input['Lesson_QA'] = [1=>$headers];
    foreach ($rows as $row) $input['Lesson_QA'][] = $row;
    try { $map($input); } catch (ValidationException $e) {
        checkLessonQa(str_contains($e->errors()['file'][0], 'Lesson_QA, row '), $message);
        return;
    }
    throw new RuntimeException('Expected validation failure: '.$message);
};
$reject([['L9','1','Question','Answer']], 'Unknown lesson rejected');
$reject([['L1','1','Question','Answer'],['L1','1','Question 2','Answer']], 'Duplicate order rejected');
$reject([['L1','2','Question','Answer']], 'Nonconsecutive order rejected');
$reject([['L1','1','','Answer']], 'Missing question rejected');
$reject([['L1','1','Question','  ']], 'Blank answer rejected');
$reject([['L1','1','Question',str_repeat('x',10001)]], 'Overlong answer rejected');
$reject(array_map(fn ($n)=>['L1',(string)$n,'Question '.$n,'Answer'],range(1,21)), 'More than 20 Q&A rejected');
