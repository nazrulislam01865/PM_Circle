import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');

test('course summary and about the course are independently editable in the shared editor', () => {
    assert.match(editor, /<span>Course summary<\/span>\s*<textarea[^>]*value=\{value\.summary\}.*update\('summary'/);
    assert.match(editor, /<LessonFormatField label="About this course" value=\{value\.overview\}.*update\('overview'/);
    assert.match(editor, /fieldError\('summary'\)/);
    assert.match(editor, /error=\{errors\.overview\} errorKey="overview"/);
    assert.doesNotMatch(editor, /Short about the course/);
});
test('catalog uses only summary and the details section preserves full overview paragraphs', () => {
    assert.match(read('resources/js/components/learning/CatalogCourseTile.tsx'), /<p>\{course\.summary\}<\/p>/);
    assert.match(read('resources/js/components/learning/CourseDetail.tsx'), /className="pm-course-detail-full-description"><LessonFormattedText text=\{withoutOwnHeading\(course\.overview \|\| course\.summary\)\}/);
    assert.match(read('resources/css/pm-learning-course-detail.css'), /\.pm-course-detail-full-description \{ white-space: pre-wrap; overflow-wrap: anywhere; \}/);
    assert.match(read('resources/css/pm-learning-public.css'), /-webkit-line-clamp: 4/);
});
