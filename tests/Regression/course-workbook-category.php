<?php

// Standalone regression for course category isolation; no database is needed.
require_once __DIR__.'/../../app/Services/Learning/CourseWorkbookMapper.php';

use App\Services\Learning\CourseWorkbookMapper;

$sheets = [];
foreach (CourseWorkbookMapper::HEADERS as $sheet => $headers) {
    $sheets[$sheet] = [1 => $headers];
}
$sheets['Courses'][1][] = 'category';
$sheets['Courses'][2] = ['C1', 'Course', 'Description', 'Learners', 'Beginner', 'English', 'Outcome', 'Agile & Scrum'];
$sheets['Modules'][2] = ['M1', 'C1', '1', 'Module', 'Summary'];
$sheets['Lessons'][2] = ['L1', 'M1', '1', 'Lesson', 'reading', 'Learn', '', '', ''];
$sheets['Reading'][2] = ['L1', '1', 'Introduction', 'Reading text'];
$sheets['Takeaways'][2] = ['L1', '1', 'definition', 'Legacy definition'];
$choices = ['course_level' => ['Beginner'], 'course_category' => ['Agile & Scrum', 'Project Management'],
    'course_takeaway_type' => ['idea', 'definition', 'example', 'practical_implication']];
$mapper = new CourseWorkbookMapper;
$check = static function (bool $ok, string $label): void {
    if (! $ok) throw new RuntimeException($label);
    echo "PASS: {$label}\n";
};
$mapped = $mapper->map($sheets, $choices)[0];
$check($mapped['category'] === 'Agile & Scrum' && $mapped['lessons'][0]['takeaway'] === 'Legacy definition', 'Legacy takeaway does not overwrite course category');
$blank = $sheets;
$blank['Courses'][2][7] = '';
$check($mapper->map($blank, $choices, ['category' => 'Project Management'])[0]['category'] === 'Project Management', 'Import default category is retained');
$check($mapper->map($blank, $choices)[0]['category'] === null, 'Unassigned draft category remains null');

if (! function_exists('mb_strlen')) {
    echo "SKIP: extended takeaway rows require PHP mbstring\n";
    exit(0);
}
$sheets['Takeaways'] = [1 => ['lesson_id', 'takeaway_order', 'category', 'topic_text', 'what_to_remember'],
    2 => ['L1', '1', 'example', 'Topic', 'Remember']];
$sheets['Lessons'][1][] = 'when_to_apply';
$sheets['Lessons'][2][] = 'During planning';
$mapped = $mapper->map($sheets, $choices)[0];
$check($mapped['category'] === 'Agile & Scrum', 'Extended takeaway and legacy when-to-apply do not overwrite course category');
$check(array_column($mapped['lessons'][0]['takeaway_rows'], 'type') === ['example', 'idea'], 'Extended takeaway types remain independent');
