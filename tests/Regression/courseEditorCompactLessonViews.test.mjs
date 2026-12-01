import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
const manager = read('resources/js/components/admin/learning/LessonContentManager.tsx');
const css = read('resources/css/pm-admin.css');
const language = read('resources/js/components/learning/courseLanguageLabel.ts');

test('lesson accordion keeps form data in the course state and mounts only expanded lesson fields', () => {
    assert.match(editor, /aria-expanded=\{expandedLesson===index\}/);
    assert.match(editor, /hidden=\{!bulkReview && expandedLesson!==index\}/);
    assert.match(editor, /\(bulkReview \|\| expandedLesson===index\) && <>/);
    assert.match(editor, /setExpandedLesson\(previous => previous === index \? target/);
    assert.match(editor, /previous > index \? previous - 1/);
    assert.match(editor, /setExpandedLesson\(value.lessons.length\)/);
    assert.match(editor, /setExpandedLesson\(Number\(match\[1\]\)\); setContentOpen\(false\)/);
    assert.match(css, /\.pm-lesson-editor-body\[hidden\], \.pm-lesson-manager-view\[hidden\] \{ display: none; \}/);
});
test('lesson views reuse one scoped manager and hide it without another request', () => {
    assert.match(editor, /aria-label="Manage lesson questions"/);
    assert.match(editor, /aria-label="Manage lesson resources"/);
    assert.match(editor, /hidden=\{!contentOpen \|\| expandedLesson!==index\}/);
    assert.match(editor, /if \(!tab\) \{ setContentOpen\(false\); return; \}/);
    assert.match(editor, /only:\['lessonContent'\]/);
    assert.match(manager, /!selectedLesson && <div className="pm-course-content-tabs"/);
});
test('attachment lists show prompts or titles first and import is collapsed initially', () => {
    assert.match(manager, /\[importOpen, setImportOpen\] = useState\(false\)/);
    assert.match(manager, /hidden=\{!importOpen\}/);
    assert.match(manager, /<h3>\{question.prompt\}<\/h3>/);
    assert.match(manager, /<FileText size=\{18\}\/>\{resource.title\}/);
    assert.match(manager, /!selectedLesson && <AdminChoice id="question-filter-section"/);
    assert.match(css, /\.pm-course-attachment-row \{ display: flex;[^}]*flex-wrap: wrap/);
});
test('sticky action bar uses existing design tokens and retains submission guard', () => {
    assert.match(css, /\.pm-course-admin-editor > \.pm-course-admin-savebar \{ position: sticky; bottom: env\(safe-area-inset-bottom, 0px\)/);
    assert.match(editor, /form="course-editor-submit"/);
    assert.match(editor, /disabled=\{busy \|\| contentLoading \|\| attachmentBusy\}/);
    assert.match(css, /var\(--pm-guide-button-height\)/);
});
test('language display is shared and existing raw language remains unchanged unless edited', () => {
    assert.match(language, /code === 'en' \? 'English' : code === 'bn' \? 'Bangla' : value/);
    assert.match(editor, /useState\(\(\) => courseLanguageLabel\(value.presentation.language \?\? ''\)\)/);
    assert.match(editor, /setLanguageText\(e.target.value\);setPresentation\('language',e.target.value\)/);
    assert.match(read('resources/js/components/learning/CourseDetail.tsx'), /courseLanguageLabel\(value \?\? ''\)/);
    assert.match(read('resources/js/components/learning/PublicCourseDetail.tsx'), /courseLanguageLabel\(course.presentation.language\)/);
});
