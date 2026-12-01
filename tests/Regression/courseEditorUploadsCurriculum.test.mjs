import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
const manager = read('resources/js/components/admin/learning/LessonContentManager.tsx');
const upload = read('resources/js/components/admin/learning/CourseFileUpload.tsx');
const css = read('resources/css/pm-admin.css');
test('both lesson uploads share a controlled picker and backend-aligned limits', () => {
    assert.match(manager, /<CourseFileUpload label="Question file"[^>]*maxMb=\{5\}/);
    assert.match(manager, /pm-course-admin-wide"><CourseFileUpload[^>]*maxMb=\{10\}/);
    assert.match(upload, /onDrop=.*choose\(event.dataTransfer.files\)/);
    assert.match(upload, /files.length !== 1/);
    assert.match(upload, /next.size > maxMb \* 1024 \* 1024/);
    assert.match(upload, /accept\.split\(','\)\.includes\(extension\)/);
    assert.match(upload, /onChange\(message \? null : next\)/);
    assert.match(upload, /Remove selected file/);
    assert.match(manager, /onSuccess: \(\) => \{ setImportFile\(null\)/);
});
test('course tabs and lesson views have icons and wrap without horizontal scrolling', () => {
    assert.match(editor, /courseTabs.map\(\(\[id,label,Icon\],index\)/);
    assert.match(editor, /<Icon aria-hidden="true"\/>/);
    assert.match(editor, /<Folder aria-hidden="true"\/><span>Resources<\/span>/);
    assert.match(css, /\.pm-course-admin-editor \.pm-course-content-tabs \{ flex-wrap: wrap; overflow: visible/);
    assert.match(css, /\.pm-course-admin-editor \.pm-course-content-tabs button \{[^}]*white-space: normal/);
});
test('curriculum accordion preserves controlled course state and opens the invalid or newly added section', () => {
    assert.match(editor, /aria-expanded=\{expandedSection===index\}/);
    assert.match(editor, /hidden=\{expandedSection!==index\}/);
    assert.match(editor, /setExpandedSection\(value.outline.length\)/);
    assert.match(editor, /if \(sectionMatch\) setExpandedSection\(Number\(sectionMatch\[1\]\)\)/);
    assert.match(editor, /setSection\(index, \{ title: e.target.value \}\)/);
    assert.match(editor, /setExpandedSection\(null\)/);
});
