import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
const controller = read('app/Http/Controllers/Admin/LearningCourseController.php');
const adminCss = read('resources/css/pm-admin.css');
const detailCss = read('resources/css/pm-learning-course-detail.css');

test('successful save preserves the editor, scroll and canonical course data', () => {
    const save = editor.slice(editor.indexOf('const save = (event:'), editor.indexOf('const optionalClassification'));
    assert.match(save, /preserveState: true,\s*preserveScroll: true/);
    assert.match(save, /onSuccess: page =>/);
    assert.match(save, /courseInput\(persisted, dropdowns\)/);
    assert.match(save, /setValue\(next\)/);
    assert.match(save, /setCover\(null\)/);
    assert.match(save, /setExpandedLesson\(expandedLesson === null/);
    assert.doesNotMatch(save, /setReviewTab\('Lesson details'\)|setCourseTab\('course-info'\)/);
    assert.match(editor, /className="pm-admin-panel pm-course-admin-savebar"><span role="status"/);
});
test('create and update retain only an allowlisted course/lesson destination', () => {
    assert.match(controller, /editorDestination\(\$request, \$course, 'course-lessons', \$course->lessons/);
    assert.match(controller, /editorDestination\(\$request, \$course, 'course-info', \$savedLessons\)/);
    assert.match(controller, /in_array\(\$tab, \['questions', 'resources', 'references'\], true\)/);
    assert.match(controller, /collect\(\$lessons\)->contains\('uid', \$lesson\)/);
    assert.match(editor, /destination.set\('lesson_position', String\(expandedLesson\)\)/);
    assert.match(controller, /isset\(\$lessons\[\(int\) \$position\]\['uid'\]\)/);
});
test('editor labels and controls use shared typography and narrow-container layout', () => {
    assert.match(adminCss, /label\.pm-admin-field>span:first-child,\s*\.pm-course-admin-editor \.pm-admin-choice-field>label\{font:var\(--semibold\) var\(--text-ui\)\/var\(--line-ui\)/);
    assert.match(adminCss, /@container course-admin-editor \(max-width:38rem\)\{\.pm-course-admin-fields\{grid-template-columns:minmax\(0,1fr\)\}\}/);
});
test('topic tags wrap and preserve clickable and keyboard accessible links', () => {
    assert.match(detailCss, /\.pm-course-detail-tags \{[^}]*flex-wrap: wrap/);
    assert.match(detailCss, /\.pm-course-detail-tags a \{[^}]*max-width: 100%[^}]*overflow-wrap: anywhere/);
    assert.doesNotMatch(detailCss, /\.pm-course-detail-tags li \+ li::before/);
    assert.match(detailCss, /\.pm-course-detail-tags a:focus-visible/);
    assert.match(read('resources/js/components/learning/CourseDetail.tsx'), /<Link href=\{applicationUrl\(courseTopicHref\(catalogRoot, topic\)\)\}>\{topic\}<\/Link>/);
});
