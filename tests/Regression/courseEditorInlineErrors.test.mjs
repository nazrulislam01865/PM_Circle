import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
const choice = read('resources/js/components/admin/AdminChoice.tsx');
const questions = read('resources/js/components/admin/learning/LessonKnowledgeChecks.tsx');
const format = read('resources/js/components/admin/learning/LessonFormatField.tsx');
test('classification errors are bound to their individual controls and no top summary is rendered', () => {
    assert.match(editor, /error=\{errors\.category\} errorKey="category"/);
    assert.match(editor, /error=\{errors\.access_tier\} errorKey="access_tier"/);
    assert.match(choice, /data-course-error=\{errorKey\}/);
    assert.match(choice, /aria-describedby=\{error \? `\$\{id\}-error`/);
    assert.doesNotMatch(editor, /course-editor-errors|Please correct these fields before saving/);
});
test('only errors not rendered inline are listed near the save actions', () => {
    assert.match(editor, /querySelectorAll<HTMLElement>\('\[data-course-error\]'\)/);
    assert.match(editor, /keys\.filter\(key => !rendered\.has\(key\)\)/);
    assert.match(editor, /unboundErrorKeys\.filter\(key => errors\[key\]\)/);
    assert.ok(editor.indexOf('data-course-error-fallback className') < editor.indexOf('className="pm-admin-panel pm-course-admin-savebar"'));
    assert.match(editor, /scrollToError\.current = true; setErrors\(next\)/);
    assert.match(editor, /target\.scrollIntoView/);
});
test('lesson fields, question controls and formatting errors are tracked by validation key', () => {
    assert.match(editor, /data-course-error=\{key\}/);
    assert.match(questions, /data-course-error=\{key\}/);
    assert.match(questions, /errorKey=\{`\$\{key\}\.correct_option`\}/);
    assert.match(format, /data-course-error=\{error \? errorKey : undefined\}/);
});
