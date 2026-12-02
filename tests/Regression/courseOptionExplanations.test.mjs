import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('course Q&A renders only authored entries and hides absent tabs', () => {
    const detail = read('resources/js/components/learning/CourseDetail.tsx');
    assert.doesNotMatch(detail, /Is this a video course\?|Who can enroll\?|What does the study estimate mean\?/);
    assert.match(detail, /const items = course.presentation\?\.faq \?\? \[\];\s*if \(!items.length\) return null/);
    assert.match(detail, /tab.key !== 'questions' \|\| showQuestions/);
    assert.match(read('resources/js/pages/learning/CourseShow.tsx'), /showQuestions=\{!!course.presentation\?\.faq\?\.length\}/);
});
test('option explanations are not in initial learner question payloads', () => {
    const lesson = read('app/Http/Controllers/Learning/CourseLearningController.php');
    const payload = lesson.slice(lesson.indexOf('$questions = $questionRecords->map'), lesson.indexOf('$resources = LearningCourseResource'));
    assert.ok(payload.includes("'options' => $question->options"));
    assert.doesNotMatch(payload, /optionExplanations|option_explanations|correct_option|incorrect_feedback/);
    const practice = read('app/Http/Controllers/Learning/CoursePracticeController.php');
    const take = practice.slice(practice.indexOf('public function take('), practice.indexOf('public function answer('));
    assert.doesNotMatch(take, /optionExplanations|option_explanations|incorrectFeedback/);
    assert.match(practice, /'optionExplanations' => \$question\['optionExplanations'\] \?\? null/);
    assert.match(read('app/Services/Learning/LessonInteractions.php'), /'optionExplanations' => \$question->option_explanations/);
});
test('both review screens use the same authored option explanation component', () => {
    const review = read('resources/js/components/learning/OptionExplanations.tsx');
    assert.match(review, /Object.entries\(options\).filter/);
    assert.match(review, /keys.includes\(key\)\?'Correct':'Incorrect'/);
    for (const path of ['resources/js/pages/learning/CoursePracticeResult.tsx','resources/js/components/learning/LessonStudyCards.tsx','resources/js/components/admin/learning/DraftLessonPreview.tsx']) assert.match(read(path), /<OptionExplanations/);
});
