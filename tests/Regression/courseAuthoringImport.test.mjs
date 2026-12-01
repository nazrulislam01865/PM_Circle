import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
const request = read('app/Http/Requests/Admin/SaveLearningCourseRequest.php');
const authoring = read('app/Services/Learning/CourseAuthoring.php');
const importer = read('app/Services/Learning/CourseBulkImporter.php');
test('editor exposes workspace fields and reuses admin controls', () => {
    for (const name of ['learning_outcome', 'reading_heading', 'read_minutes', 'video_url', 'video_seconds', 'transcript', 'cue_cards', 'knowledge_checks', 'reference_links', 'takeaway', 'example', 'application']) {
        assert.ok(editor.includes(name), name);
        assert.ok(request.includes(name), name);
    }
    assert.match(editor, /<LessonKnowledgeChecks/);
    assert.match(editor, /<AdminChoice/);
    assert.match(editor, /Add cue card/);
});
test('MCQ answers are stored separately, with the stable lesson reference', () => {
    assert.match(authoring, /unset\(\$lesson\['knowledge_checks'\], \$lesson\['reference_links'\]\)/);
    assert.match(authoring, /DB::table\('learning_course_questions'\)->insert\(\$rows\)/);
    assert.match(authoring, /'lesson_uid' => \$lesson\['uid'\]/);
    assert.match(request, /SaveLearningCourseQuestionRequest::contentRules/);
    assert.match(request, /four different answer options/);
});
test('bulk import shares validation, rejects duplicates and always writes drafts atomically', () => {
    assert.match(importer, /SaveLearningCourseRequest::courseRules/);
    assert.match(importer, /SaveLearningCourseRequest::validateRelationships/);
    assert.match(importer, /\$course\['is_published'\] = false/);
    assert.match(importer, /\$this->slugs->available/);
    assert.match(read('app/Services/Learning/CourseSlugAllocator.php'), /whereIn\('slug'/);
    assert.match(importer, /DB::transaction/);
    assert.match(read('routes/web.php'), /LearningCourseImportController::class, 'store'\]\)->middleware\('throttle:5,1'\)/);
});
test('template includes an actual lesson, cue cards, optional video and four-option MCQ', () => {
    const [course] = JSON.parse(read('resources/templates/learning-courses.json'));
    const [lesson] = course.lessons;
    assert.equal(course.is_published, false);
    assert.equal(lesson.cue_cards.length, 3);
    assert.equal(lesson.video_url, null);
    assert.equal(Object.keys(lesson.knowledge_checks[0].options).join(''), 'ABCD');
    assert.ok(lesson.knowledge_checks[0].explanation);
});
