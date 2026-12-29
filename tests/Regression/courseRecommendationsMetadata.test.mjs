import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/LearningCourseEditor.tsx');
const detail = read('resources/js/components/learning/CourseDetail.tsx');
const page = read('resources/js/pages/learning/CourseShow.tsx');
const controller = read('app/Http/Controllers/Learning/DemoCourseController.php');
const request = read('app/Http/Requests/Admin/SaveLearningCourseRequest.php');
const mapper = read('app/Services/Learning/CourseWorkbookMapper.php');
test('course metadata is independently editable and rendered without empty sections', () => {
    for (const [field, label] of [['audience','Who it’s for'], ['language','Course language'], ['course_note','Course note']]) {
        assert.ok(editor.includes(`${label} (optional)`));
        assert.ok(editor.includes(`setPresentation('${field}'`));
        assert.ok(editor.includes(`fieldError('presentation.${field}')`));
        assert.ok(request.includes(`'presentation.${field}' => ['nullable', 'string', 'max:`));
        assert.ok(detail.includes(`['${label}', course.presentation?.${field}]`));
        assert.ok(mapper.includes(`'${field}'=>`));
    }
    // References are listed with the course resources.
    assert.ok(editor.includes('Reference (optional)') && request.includes("'presentation.source_attribution' => ['nullable', 'string', 'max:"));
    assert.match(detail, /<h3>Sources<\/h3><LinkedReferences text=\{sources\}/);
    assert.match(detail, /filter\(\(\[, value\]\) => value\?\.trim\(\)\)/);
    assert.match(request, /'summary' => \['required', 'string', 'max:5000'\]/);
});
test('recommendation state and count are fetched from the existing detail query', () => {
    const query = read('app/Domain/Learning/Queries/DemoCourseCatalog.php');
    assert.match(query, /withCount\('recommendations'\)/);
    assert.match(query, /withExists\(\['recommendations as viewer_recommended'/);
    assert.match(controller, /'recommendCount' => \(int\) \$courseModel->recommendations_count/);
    assert.match(controller, /'recommended' => \(bool\) \$courseModel->viewer_recommended/);
    assert.match(detail, /<ThumbsUp[^>]+fill=\{recommended \? 'currentColor' : 'none'\}/);
    assert.match(detail, /aria-pressed=\{recommended\}/);
    assert.match(detail, /<strong>\{recommendCount\}<\/strong>/);
    assert.match(page, /router.put\(`\$\{demoCourseHref\(course.slug\)\}\/recommendation`, \{ recommended: !recommended \}/);
    assert.match(page, /onFinish: \(\) => \{ actionLock.current = false; setRecommending\(false\); \}/);
});
test('recommendation writes require member middleware and unique member-course identity', () => {
    const routes = read('routes/web.php');
    assert.match(routes, /Route::middleware\(\['auth', 'pm.member', 'verified', 'pm.onboarded'\]\)->group\(function \(\) \{[\s\S]*?Route::put\('\/learning\/courses\/\{course\}\/recommendation'/);
    assert.match(controller, /\$request->validate\(\['recommended' => \['required', 'boolean'\]\]\)/);
    assert.match(controller, /\$catalog->publishedId\(\$course\)/);
    assert.match(controller, /\$identity = \['course_id' => \$courseId, 'user_id' => \$request->user\(\)->id\]/);
    assert.match(controller, /insertOrIgnore\(\[\.\.\.\$identity/);
    assert.match(controller, /where\(\$identity\)->delete\(\)/);
    assert.match(read('database/migrations/2026_11_30_000103_create_learning_course_recommendations.php'), /primary\(\['course_id', 'user_id'\]/);
});
