import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/components/admin/learning/LessonContentManager.tsx');
const draft = read('resources/js/components/admin/learning/LessonKnowledgeChecks.tsx');
const answers = read('resources/js/components/admin/learning/QuestionAnswerFields.tsx');
const option = read('resources/js/components/admin/learning/QuestionOptionCard.tsx');
const lesson = read('resources/js/pages/learning/Lesson.tsx');
test('choice rationale appears once per option and the correct answer is selected beside it', () => {
    assert.match(answers, /<QuestionOptionCard/);
    assert.match(option, /pm-question-option-card/);
    assert.match(option, /type=\{multiple \? 'checkbox' : 'radio'\}/);
    assert.match(answers, /multiple=\{type==='multiple_choice'\}/);
    assert.match(option, /Why this answer is correct/);
    assert.match(option, /Why this answer is incorrect/);
    assert.match(editor, /!isChoiceQuestion\(questionInput.question_type\)&&<RichField label="Correct answer explanation"/);
    assert.match(draft, /!isChoiceQuestion\(question.question_type\)&&<label[^>]*><span>Correct answer explanation|Correct answer explanation/);
});
test('format-specific fields are conditional, and obsolete revisit UI is absent', () => {
    assert.match(editor, /questionInput.kind==='scenario'&&<>/);
    assert.match(draft, /question.kind === 'scenario' && <>/);
    assert.doesNotMatch(editor, /label="Revisit reading section/);
    assert.doesNotMatch(draft, /label="Revisit reading section/);
    assert.doesNotMatch(read('resources/js/components/learning/LessonStudyCards.tsx'), /Revisit this section/);
});
test('resources and references remain separate visible lesson tabs, including empty resources', () => {
    assert.match(lesson, /\{id:'references',label:'References'/);
    assert.match(lesson, /\{id:'resources',label:'Resources'/);
    assert.doesNotMatch(lesson, /resources.length\?\[\{id:'resources'/);
    assert.match(lesson, /No resources have been published for this lesson yet/);
    const controller = read('app/Http/Controllers/Learning/CourseLearningController.php');
    assert.match(controller, /\$row\['kind'\] !== 'reference'/);
    assert.match(controller, /\$row\['kind'\] === 'reference'/);
});
test('course-wide notes are fetched on demand through the existing enrollment and member guard', () => {
    assert.match(lesson, /perform<\{lessons:CourseNoteGroup\[\]\}>\('all-notes'/);
    const service = read('app/Services/Learning/LessonInteractions.php');
    const notes = service.slice(service.indexOf('public function courseNotes('), service.indexOf('private function visible('));
    assert.match(notes, /'user_id' => \$user->id, 'course_id' => \$course->id/);
    assert.match(notes, /learning_course_lesson_progress/);
    assert.match(notes, /learning_lesson_annotations/);
    assert.match(notes, /Previous lesson version/);
    assert.match(service, /case 'all-notes': return \['lessons' => \$this->courseNotes\(\$user, \$course\)\]/);
    assert.match(read('app/Http/Controllers/Learning/CourseLearningController.php'), /\$this->authorizedLesson\(\$request, \$course, \$lesson, \$plans, \$access, \$progress\)/);
});
