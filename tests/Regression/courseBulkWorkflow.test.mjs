import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const controller = read('app/Http/Controllers/Admin/LearningCourseImportController.php');
const importer = read('app/Services/Learning/CourseBulkImporter.php');
const review = read('app/Services/Learning/CourseDraftReview.php');
const ui = read('resources/js/pages/admin/LearningCourseImport.tsx');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
const finalize = read('resources/js/pages/admin/LearningCourseFinalize.tsx');
const formatting = read('resources/js/components/learning/LessonFormattedText.tsx');
const routes = read('routes/web.php');
test('validation is separate from draft creation and source rows retain their workbook IDs', () => {
    assert.match(controller, /function validateWorkbook[\s\S]*?validateFile\(/);
    assert.match(controller, /function createDrafts[\s\S]*?createDrafts\(\$validated\)/);
    assert.match(importer, /\$sourceIds\[\$lesson\['uid'\]\]/);
    assert.match(importer, /\$course\['is_published'\] = false/);
    assert.match(controller, /Cache::forget\(\$key\)/);
});
test('review is session-owned, locked and revision checked before publication', () => {
    assert.match(controller, /\.owner'\) === \$request->user\(\)->id/);
    assert.match(controller, /lockForUpdate/);
    assert.match(controller, /hash_equals/);
    assert.match(controller, /\$review->verify\(\$locked, \$payload\)/);
    assert.match(controller, /\$locked->update\(\['is_published' => true\]\)/);
    assert.match(routes, /middleware\('throttle:10,1'\)->block\(60, 10\)->name\('learning-courses.import.finalize.publish'\)/);
});
test('review updates existing question rows, archives removed draft attachments and guards learner history', () => {
    assert.match(review, /learning_demo_course_enrollments/);
    assert.match(review, /learning_course_lesson_progress/);
    assert.match(review, /\$row->isDirty\(\)/);
    assert.match(review, /whereIn\('id', \$removeQuestions\)->update\(\['is_published' => false\]\)/);
    assert.doesNotMatch(review, /->delete\(/);
});
test('all four workflow steps use real backend endpoints and the existing editor', () => {
    assert.match(ui, /\/validate/);assert.match(ui, /\/drafts/);
    assert.match(editor, /\['Lesson details', 'Reading', 'Key takeaways', 'Cue cards', 'Glossary', 'Q&A', 'Knowledge check', 'Practice scenario', 'References', 'Resources'\]/);
    assert.match(editor, /is_published:false/);
    assert.match(editor, /Continue to final review/);
    assert.match(finalize, /Finalize & publish/);
    assert.match(finalize, /\/finalize/);
});
test('formatting renders safe React text without raw HTML and does not change reading-body offsets', () => {
    assert.doesNotMatch(formatting, /dangerouslySetInnerHTML|innerHTML/);
    assert.match(formatting, /<strong/);
    assert.match(formatting, /<em/);
    assert.match(formatting, /<ol/);
    assert.match(read('resources/js/components/learning/LessonReading.tsx'), /Array\.from\(lesson\.body\)/);
});
