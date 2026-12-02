<?php

// Standalone regression check: run with php tests/Regression/course-workbook-descriptions.php.
require __DIR__.'/../../app/Services/Learning/CourseWorkbookMapper.php';

use App\Services\Learning\CourseWorkbookMapper;

function mappedDescription(string $description, ?string $overview, array $metadata = []): array
{
    $sheets = [];
    foreach (CourseWorkbookMapper::HEADERS as $sheet => $headers) {
        $sheets[$sheet] = [1 => $headers];
    }
    $sheets['Courses'][2] = ['C1', 'Sample course', $description, 'Professionals', 'Beginner', 'English', 'Learn the basics'];
    if ($overview !== null) {
        $sheets['Courses'][1][] = 'overview';
        $sheets['Courses'][2][] = $overview;
    }
    foreach ($metadata as $key => $value) {
        $sheets['Courses'][1][] = $key;
        $sheets['Courses'][2][] = $value;
    }
    $sheets['Modules'][2] = ['M1', 'C1', '1', 'Basics', 'Introduction'];
    $sheets['Lessons'][1] = ['lesson_id','module_id','lesson_order','lesson_title','lesson_type','reading_minutes','learning_outcomes','video_url','video_seconds','transcript'];
    $sheets['Lessons'][2] = ['L1', 'M1', '1', 'First lesson', 'reading', '5', 'Understand the basics', '', '', ''];
    $sheets['Reading'][2] = ['L1', '1', 'Introduction', 'Read the lesson.'];
    return (new CourseWorkbookMapper)->map($sheets, ['course_level' => ['Beginner']])[0];
}

function check(bool $condition, string $message): void
{
    if (! $condition) {
        throw new RuntimeException($message);
    }
    echo "PASS: {$message}\n";
}

$full = str_repeat('Learn through realistic project scenarios. ', 12)."\n\nOriginal attribution and full course details.";
$explicit = mappedDescription('A concise summary.', $full);
check($explicit['summary'] === 'A concise summary.', 'Explicit summary is unchanged');
check($explicit['overview'] === $full, 'Explicit overview and paragraphs are unchanged');
foreach ([null, ''] as $empty) {
    $legacy = mappedDescription($full, $empty);
    check($legacy['overview'] === $full, 'Legacy description is preserved in full');
    check(preg_match('/\A.{1,300}\z/us', $legacy['summary']) === 1 && str_ends_with($legacy['summary'], '…'), 'Legacy summary is limited to 300 characters');
}
$short = mappedDescription('Learn the basics.', null);
check($short['summary'] === 'Learn the basics.' && $short['overview'] === 'Learn the basics.', 'Short legacy descriptions remain intact');
$unicode = mappedDescription(str_repeat('প্রকল্প ব্যবস্থাপনা ', 30), null);
check(preg_match('/\A.{1,300}\z/us', $unicode['summary']) === 1, 'Unicode summary is valid and bounded');

$metadata = mappedDescription('Short summary', 'Full description', ['source_attribution' => 'Source credit and license', 'course_note' => 'Independent course']);
check($metadata['overview'] === 'Full description', 'About this course remains separate');
check($metadata['presentation']['audience'] === 'Professionals' && $metadata['presentation']['language'] === 'English', 'Audience and language map independently');
check($metadata['presentation']['source_attribution'] === 'Source credit and license', 'Course reference maps independently');
check($metadata['presentation']['course_note'] === 'Independent course', 'Course note maps independently');
check($short['presentation']['course_note'] === '', 'Legacy workbooks without course note remain valid');

check($short['presentation']['source_course_id'] === 'C1', 'Course source ID survives mapping');
check($short['outline'][0]['module_id'] === 'M1', 'Module source ID survives mapping');
check($short['lessons'][0]['lesson_id'] === 'L1' && $short['lessons'][0]['module_id'] === 'M1', 'Lesson source ID and parent survive mapping');
check($short['lessons'][0]['lesson_type'] === 'reading', 'Explicit lesson type survives mapping');

$new = mappedDescription(str_repeat('D', 10000), null, ['course_summary' => str_repeat('S', 5000)]);
check(strlen($new['summary']) === 5000 && strlen($new['overview']) === 10000, 'New workbook preserves independent summary and description at requested lengths');
