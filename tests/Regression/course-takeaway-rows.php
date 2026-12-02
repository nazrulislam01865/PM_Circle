<?php

// Standalone mapper regression; requires mbstring and Composer for validation exceptions.
if (is_file(__DIR__.'/../../vendor/autoload.php')) require_once __DIR__.'/../../vendor/autoload.php';
require_once __DIR__.'/../../app/Services/Learning/CourseWorkbookMapper.php';

use App\Services\Learning\CourseWorkbookMapper;

function check(bool $condition, string $message): void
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
$sheets['Reading'][2] = ['L1', '1', 'Introduction', 'Reading text'];
$map = fn (array $input) => (new CourseWorkbookMapper)->map($input, ['course_level'=>['Beginner'], 'course_takeaway_type'=>['idea','definition','example','practical_implication','custom_type']])[0];
$sheets['Takeaways'][2] = ['L1', '1', 'definition', 'Legacy definition'];
$legacy = $map($sheets);
check($legacy['lessons'][0]['takeaway'] === 'Legacy definition', 'Legacy workbook keeps existing definition');
check(! isset($legacy['lessons'][0]['takeaway_rows']), 'Legacy workbook remains compatible');
$sheets['Takeaways'] = [1 => ['lesson_id','takeaway_order','category','topic_text','what_to_remember'], 2 => ['L1','2','idea','Idea two','Remember two'], 3 => ['L1','1','idea','Idea one','Remember one'], 4 => ['L1','3','definition','','Definition'], 5 => ['L1','4','example','Example','Remember example'], 6 => ['L1','5','practical_implication','Apply this','Practical advice']];
$lesson = $map($sheets)['lessons'][0];
check(count($lesson['takeaway_rows']) === 5, 'Multiple rows and repeated categories accepted');
check($lesson['takeaway_rows'][0] === ['type'=>'idea','topic'=>'Idea one','remember'=>'Remember one'], 'Both text fields map independently in authored order');
check($lesson['takeaway_rows'][1]['topic'] === 'Idea two', 'Repeated category is not overwritten');
check($lesson['takeaway_rows'][2]['topic'] === '', 'Optional topic may be blank');
check($lesson['takeaway_rows'][4]['type'] === 'practical_implication', 'Practical implementation category preserved');
$sheets['Takeaways'][2][3] = str_repeat('x', 10000);
$sheets['Takeaways'][2][4] = str_repeat('y', 10000);
$lesson = $map($sheets)['lessons'][0];
check(strlen($lesson['takeaway_rows'][1]['topic']) === 10000 && strlen($lesson['takeaway_rows'][1]['remember']) === 10000, 'Both columns accept 10000 characters');
foreach ([[3, str_repeat('x', 10001)], [4, str_repeat('x', 10001)], [4, ''], [2, 'unknown']] as [$column, $invalid]) {
    $bad = $sheets;
    $bad['Takeaways'][2][$column] = $invalid;
    try { $map($bad); throw new RuntimeException('Invalid takeaway accepted'); }
    catch (\Illuminate\Validation\ValidationException) { echo "PASS: invalid takeaway column {$column} rejected\n"; }
}
$sheets['Takeaways'] = [1=>$sheets['Takeaways'][1]];
check($map($sheets)['lessons'][0]['takeaway_rows'] === [], 'Empty sheet stays empty with no generated content');

$sheets['Takeaways'][2] = ['L1','1','custom_type','Custom topic','Custom memory'];
check($map($sheets)['lessons'][0]['takeaway_rows'][0]['type'] === 'custom_type', 'Custom active master data category accepted');
$sheets['Takeaways'][2][2] = 'when_to_apply';
try { $map($sheets); throw new RuntimeException('Unconfigured category accepted'); }
catch (\Illuminate\Validation\ValidationException) { echo "PASS: unconfigured when_to_apply rejected\n"; }
