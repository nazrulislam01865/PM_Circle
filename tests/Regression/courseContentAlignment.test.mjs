import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('practice settings are in the course editor and imports retain their shared action row', () => {
    const page = read('resources/js/components/admin/learning/LessonContentManager.tsx');
    const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
    const imports = page.match(/<form className="pm-course-content-import"[\s\S]*?<\/form>/)?.[0];
    assert.ok(imports, 'import form must exist');
    assert.match(imports, /pm-course-content-actions/);
    assert.match(imports, /publishAll/);
    assert.match(imports, /importFile/);
    assert.match(editor, /showCourseSection\('course-practice-settings'\)/);
    assert.match(editor, /value\.practice_question_count/);
    assert.match(editor, /value\.practice_duration_minutes/);
    assert.doesNotMatch(page, /savePractice/);
});

test('course layout uses token-based grid, consistent labels, and responsive action alignment', () => {
    const css = read('resources/css/pm-admin.css');
    assert.match(css, /\.pm-course-content-settings,\.pm-course-content-import\{display:grid;gap:var\(--s4\)\}/);
    assert.match(css, /\.pm-course-content-settings-fields\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(css, /\.pm-course-content-actions\{display:flex;align-items:center;justify-content:space-between/);
    assert.match(css, /\.pm-course-content-stack \.pm-admin-field>span:first-child\{font:var\(--semibold\)/);
    assert.match(css, /\.pm-course-content-filters\{display:grid;grid-template-columns:minmax\(0,2fr\)/);
    assert.match(css, /@media\(max-width:42rem\)\{\.pm-course-content-settings-fields/);
    assert.doesNotMatch(css, /\.pm-course-content-settings\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\) minmax\(12rem,1fr\) auto/);
    assert.doesNotMatch(css, /\.pm-course-content-import\{display:flex/);
});
