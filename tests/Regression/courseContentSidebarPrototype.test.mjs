import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const lesson = read('resources/js/pages/learning/Lesson.tsx');
const css = read('resources/css/pm-course-workspace.css');
const rule = selector => css.split(`${selector} {`)[1]?.split('}')[0] ?? '';

test('outline lesson states use the actual progress and active position', () => {
    assert.match(lesson, /item\.completed \? ' is-completed'/);
    assert.match(lesson, /current \? ' is-active'/);
    assert.match(lesson, /item\.completed && <Check/);
    assert.match(lesson, /item\.completed \? 'Completed'/);
    assert.match(lesson, /<CourseProgress \{\.\.\.status\}/);
    assert.match(lesson, /<LessonCourseOutline lessons=\{status.lessons\}/);
    assert.match(read('resources/js/components/learning/LessonCourseOutline.tsx'), /module.lessons.map/);
    assert.match(lesson, /aria-current=\{current \? 'step'/);
    assert.match(rule('.pm-course-lesson-item.is-completed'), /background: var\(--pm-guide-green-bg\); color: var\(--pm-guide-green\)/);
    assert.match(rule('.pm-course-lesson-item.is-active'), /background: var\(--pm-action-blue\)/);
    assert.match(rule('.pm-course-lesson-item.is-completed.is-active'), /border-color: var\(--pm-guide-blue\)/);
});

test('lesson shortcuts now live above reading, with conditional Q&A retained', () => {
    assert.match(lesson, /\['lesson-reading','Read'\]/);
    assert.match(lesson, /\['lesson-check','Knowledge check'\]/);
    assert.match(lesson, /!!lesson\.faq\?\.length/);
    assert.match(lesson, /<LessonReading/);
    assert.match(lesson, /<KnowledgeCheck/);
});

test('panel spacing and lesson geometry use central tokens without changing responsive flow', () => {
    assert.match(rule('.pm-course-lesson-sidebar'), /padding: var\(--pm-guide-card-padding\)/);
    assert.match(rule('.pm-course-lesson-sidebar .pm-course-workspace-progress'), /margin: 0/);
    assert.match(rule('.pm-course-lesson-item'), /border-radius: var\(--radius-control\)/);
    assert.match(css, /@container course-workspace \(max-width: 52rem\).*\.pm-course-lesson-sidebar \{ grid-row: 1;/);
    const locked = lesson.slice(lesson.indexOf('function LockedLesson'));
    assert.match(locked, /<CourseContentLessonLink/);
    assert.doesNotMatch(locked, /pm-course-lesson-topics|<CourseProgress/);
});
