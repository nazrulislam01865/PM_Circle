import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const component = name => read(`resources/js/components/learning/${name}.tsx`);

test('reset action uses authenticated lesson scope and deletes only saved checks', () => {
    const request = read('app/Http/Requests/Learning/LessonInteractionRequest.php');
    const service = read('app/Services/Learning/LessonInteractions.php');
    const controller = read('app/Http/Controllers/Learning/CourseLearningController.php');
    assert.match(request, /Rule::in\(\['reset-checks'/);
    assert.match(service, /case 'reset-checks':\s*DB::table\('learning_lesson_checks'\)->where\(\$identity\)->delete\(\);\s*return/);
    assert.match(service, /return \['user_id' => \$user->id, 'course_id' => \$course->id, 'lesson_key' => \$lesson\['key'\]\]/);
    assert.match(controller, /public function interact[\s\S]*?\$this->authorizedLesson\([\s\S]*?\$interactions->act\(\$request->user\(\)/);
});

test('reset is right aligned and resets all local answer state only after a successful request', () => {
    const cards = component('LessonStudyCards');
    const page = read('resources/js/pages/learning/Lesson.tsx');
    assert.match(cards, /className="pm-lesson-between"><h2 id="lesson-check">Knowledge check<\/h2>/);
    assert.match(cards, /disabled=\{busy!==null\|\|!hasAnswers\}/);
    assert.match(cards, /if\(await reset\(\)\)setIndex\(0\)/);
    assert.match(page, /reset=\{\(\)=>perform<\{message:string\}>\('reset-checks',\{\},\(\)=>\{setChoices\(\{\}\);setFeedback\(\{\}\);\}\)\}/);
    assert.match(page, /inlineError\('check','reset-checks','complete'\)/);
    assert.match(cards, /disabled=\{!allChecked\|\|busy!==null\}/);
});

test('course covers retain the container with no request for a missing image', () => {
    assert.match(component('CourseCoverImage'), /if \(!src\) return null/);
    assert.match(component('CourseCoverImage'), /event.currentTarget.hidden=true/);
    assert.match(component('CourseDetail'), /<figure className="pm-course-detail-cover">\s*<CourseCoverImage src=\{course.coverUrl\}/);
    for (const name of ['PublicCourseCatalog', 'CourseWorkspace']) {
        const source = component(name);
        assert.match(source, /className="pm-learn-v3-course-image"[^>]*>\s*<CourseCoverImage src=\{course.coverUrl\}/);
        assert.doesNotMatch(source, /course.coverUrl && <Link/);
    }
    assert.match(component('CourseCard'), /course.saveType !== 'course' && !course.coverUrl/);
    assert.match(component('CourseCard'), /<CourseCoverImage src=\{course.coverUrl\}/);
    assert.doesNotMatch(read('resources/css/pm-learning-course-detail.css'), /is-without-cover|:has\(\.pm-course-detail-cover\[hidden\]\)/);
    assert.match(read('resources/css/pm-learning-public.css'), /\.pm-course-cover-image\[hidden\] \{ display: none !important; \}/);
});
