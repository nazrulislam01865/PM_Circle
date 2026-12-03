<?php

// Standalone mapper test; run with the project's PHP extensions and Composer dependencies.
if (is_file(__DIR__.'/../../vendor/autoload.php')) require_once __DIR__.'/../../vendor/autoload.php';
require_once __DIR__.'/../../app/Services/Learning/CourseWorkbookMapper.php';

use App\Services\Learning\CourseWorkbookMapper;
use Illuminate\Validation\ValidationException;

function checkGlossary(bool $condition, string $message): void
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
checkGlossary(!isset($map($sheets)[0]['glossary']), 'Legacy workbook without Glossary remains valid');
$headers = ['lesson_id','term_order','term','meaning'];
$sheets['Glossary'] = [1 => $headers];
checkGlossary(!isset($map($sheets)[0]['glossary']), 'Empty optional Glossary sheet accepted');
$sheets['Glossary'] += [2=>['L1','2','Sprint','A fixed period.'],3=>['L2','1','Framework','A shared structure.'],4=>['L1','1','Complex work','Work where answers become clearer through experience.']];
$lessons = $map($sheets);
checkGlossary(array_column($lessons[0]['glossary'],'term') === ['Complex work','Sprint'], 'Glossary rows are ordered within their lesson');
checkGlossary($lessons[1]['glossary'] === [['term'=>'Framework','meaning'=>'A shared structure.']], 'Glossary belongs only to the specified lesson');
checkGlossary($lessons[0]['glossary'][1]['meaning'] === 'A fixed period.', 'Meaning preserved');
$reject = function (array $rows, string $message) use ($sheets, $headers, $map): void {
    $input = $sheets;
    $input['Glossary'] = [1=>$headers];
    foreach ($rows as $row) $input['Glossary'][] = $row;
    try { $map($input); } catch (ValidationException $e) {
        checkGlossary(str_contains($e->errors()['file'][0], 'Glossary, row '), $message);
        return;
    }
    throw new RuntimeException('Expected validation failure: '.$message);
};
$reject([['L9','1','Term','Meaning']], 'Unknown lesson rejected');
$reject([['L1','1','Term','Meaning'],['L1','1','Term 2','Meaning']], 'Duplicate order rejected');
$reject([['L1','2','Term','Meaning']], 'Nonconsecutive order rejected');
$reject([['L1','1','','Meaning']], 'Missing term rejected');
$reject([['L1','1','Term','  ']], 'Blank meaning rejected');
$reject([['L1','1',str_repeat('x',201),'Meaning']], 'Overlong term rejected');
$reject([['L1','1','Term',str_repeat('x',10001)]], 'Overlong meaning rejected');
$reject(array_map(fn ($n)=>['L1',(string)$n,'Term '.$n,'Meaning'],range(1,61)), 'More than 60 terms rejected');
