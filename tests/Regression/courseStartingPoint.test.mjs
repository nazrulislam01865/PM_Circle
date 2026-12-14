import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { catalogTopicOptions, matchesCourseGoal, matchesCourseWeeklyHours, LEARNING_GOAL_OPTIONS, WEEKLY_HOUR_OPTIONS } from '../../resources/js/components/learning/courseCatalogSearch.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const ui = read('resources/js/components/learning/StartingPoint.tsx');
const catalog = read('resources/js/components/learning/PublicCourseCatalog.tsx');
const backend = read('app/Domain/AI/Services/CourseStartingPoint.php');
const execution = read('app/Domain/AI/Services/AiExecutionService.php');
const styles = read('resources/css/pm-learning-public.css');
const migration = read('database/migrations/2026_12_03_000101_register_course_starting_point.php');

test('dialog retains all five original fields and shared responsive controls', () => {
    assert.deepEqual([...ui.matchAll(/<AdminChoice[^>]+label="([^"]+)"/g)].map(m => m[1]), ['Career level', 'Topic', 'Learning goal', 'Study time per week', 'Access']);
    assert.match(ui, /<DialogContent[^>]*showCloseButton=\{false\}/);
    assert.match(ui, /<DialogFooter className="pm-starting-point-actions">[\s\S]*?Close<\/button>[\s\S]*?Apply filters/);
    assert.match(ui, /<form id=\{formId\}[^>]*onSubmit=\{submit\}/);
    assert.match(ui, /<button type="submit" form=\{formId\}/);
    assert.match(styles, /width: min\(29rem, calc\(100% - 2 \* var\(--s3\)\)\)/);
    assert.match(styles, /max-height: calc\(100dvh - 2 \* var\(--s3\)\)/);
    assert.match(styles, /\.pm-starting-point-body \{[^}]*min-height: 0;[^}]*overflow-y: auto/);
    assert.match(styles, /\.pm-starting-point-actions\[data-slot="dialog-footer"\] \{[^}]*flex: none;[^}]*justify-content: flex-end/);
});

test('dynamic topic choices include new empty categories, deduplicate values and preserve published historical categories', () => {
    const master = [{ value: 'scrum', label: 'Agile & Scrum' }, { value: 'new', label: 'New category' }];
    assert.deepEqual(catalogTopicOptions(master, ['scrum', 'Old category', 'All topics', '']), [
        { value: 'All topics', label: 'All topics' }, ...master, { value: 'Old category', label: 'Old category' },
    ]);
    assert.deepEqual(catalogTopicOptions([], []), [{ value: 'All topics', label: 'All topics' }]);
    const source = read('app/Support/Admin/CourseMasterData.php');
    assert.match(source, /function categoryOptions\(\): array[\s\S]*?where\('category', 'course_category'\)[\s\S]*?where\('is_active', true\)/);
    assert.match(read('app/Http/Controllers/Learning/LearningController.php'), /'courseCategories' => fn \(\) => \$legacyTab \? \[\] : CourseMasterData::categoryOptions\(\)/);
    assert.match(catalog, /catalogTopicOptions\(courseCategories, topicLabels\)/);
    assert.match(ui, /label="Topic"[^>]*options=\{topicOptions\}/);
    assert.match(catalog, /id="pm-learn-topic"[^>]*options=\{topicOptions\}/);
});

test('apply updates existing catalog state and first page; closing discards changes', () => {
    assert.match(ui, /if \(next\) setPreferences\(filters\)/);
    assert.match(ui, /function submit[\s\S]*?event.preventDefault\(\);\s*onApply\(preferences\);\s*setOpen\(false\)/);
    assert.match(catalog, /const applyStartingPoint = [\s\S]*?setLevel\(filters.level\); setTopic\(filters.topic\); setAccess\(filters.access\); setGoal\(filters.goal\); setWeeklyHours\(filters.weeklyHours\); setPage\(1\)/);
    assert.match(catalog, /<StartingPoint[^>]*onApply=\{applyStartingPoint\}/);
    assert.match(catalog, /courses.filter\(course => matchesCourseSearch\(course, search\)[\s\S]*?matchesTopic\(course, topic\)/);
    assert.match(catalog, /course.accessTier !== 'free'/);
    assert.match(catalog, /shown.length \?[\s\S]*?pm-learn-v3-empty[\s\S]*?settings.empty_title[\s\S]*?Clear filters/);
});

test('dialog has no network, AI, receipt, credits, loading, error or member gate', () => {
    assert.doesNotMatch(ui, /fetch\(|router\.|\/ai\/|requestKey|receipt|credits|useEffect|setTimeout|isMember|Get AI recommendation|role="alert"/);
    assert.doesNotMatch(styles, /pm-starting-point-(?:result|status|error)/);
    assert.match(read('resources/js/pages/admin/LearningCatalogSettings.tsx'), /filters the published course catalog/);
    assert.match(read('app/Services/Learning/CatalogSettings.php'), /Find courses that match your learning goals, available study time and access preferences/);
});

test('all four original goals match only declared course information', () => {
    const course = { title: 'Planning', summary: '', category: 'Project Management', level: 'Intermediate', topicTags: [], objectives: [] };
    assert.deepEqual(LEARNING_GOAL_OPTIONS.map(option => option.label), ['Any learning goal', 'Understand the fundamentals', 'Improve practical project skills', 'Prepare for an exam or certification', 'Advance my career']);
    assert.equal(matchesCourseGoal(course, 'all'), true);
    for (const goal of ['fundamentals', 'practical', 'exam', 'career', 'unknown']) assert.equal(matchesCourseGoal(course, goal), false, goal);
    assert.equal(matchesCourseGoal({ ...course, level: 'Beginner' }, 'fundamentals'), true);
    assert.equal(matchesCourseGoal({ ...course, title: 'Planning Foundations' }, 'fundamentals'), true);
    assert.equal(matchesCourseGoal({ ...course, objectives: ['Apply scheduling methods'] }, 'practical'), true);
    assert.equal(matchesCourseGoal({ ...course, topicTags: ['PMP Exam Preparation'] }, 'exam'), true);
    assert.equal(matchesCourseGoal({ ...course, summary: 'Develop leadership skills' }, 'career'), true);
    assert.equal(matchesCourseGoal({ ...course, objectives: undefined }, 'career'), false);
});

test('weekly study budget uses configured course minutes and inclusive boundaries', () => {
    assert.deepEqual(WEEKLY_HOUR_OPTIONS.map(option => option.value), ['all', '1', '2', '3', '5', '10']);
    for (const minutes of [1, 60, 180]) assert.equal(matchesCourseWeeklyHours({ minutes }, '3'), true);
    for (const minutes of [181, 0, -1, NaN, Infinity]) assert.equal(matchesCourseWeeklyHours({ minutes }, '3'), false);
    assert.equal(matchesCourseWeeklyHours({ minutes: 600 }, '10'), true);
    assert.equal(matchesCourseWeeklyHours({ minutes: 601 }, '10'), false);
    assert.equal(matchesCourseWeeklyHours({ minutes: 9999 }, 'all'), true);
    assert.equal(matchesCourseWeeklyHours({ minutes: 10 }, '4'), false);
});

test('both restored criteria participate in the existing catalog state, clear and memoized filter', () => {
    assert.match(catalog, /matchesCourseGoal\(course, goal\) && matchesCourseWeeklyHours\(course, weeklyHours\)/);
    assert.match(catalog, /setGoal\('all'\); setWeeklyHours\('all'\)/);
    assert.match(catalog, /\[courses, search, topic, level, access, goal, weeklyHours, sort, interest\]/);
    assert.match(catalog, /filters=\{\{ level, topic, goal, weeklyHours, access \}\}/);
    assert.match(catalog, /Number\(goal !== 'all'\) \+ Number\(weeklyHours !== 'all'\)/);
    assert.match(catalog, /pm-learn-v3-active-preferences/);
    assert.match(read('app/Domain/Learning/Queries/DemoCourseCatalog.php'), /addSelect\('learning_courses.presentation', 'learning_courses.objectives'\)/);
});

// Legacy gateway remains compatible with existing receipts and integrations.
test('catalog selections are server filtered and only public metadata is loaded', () => {
    assert.match(backend, /LearningCourse::query\(\)->where\('is_published', true\)/);
    assert.match(backend, /where\('level', \$preferences\['level'\]\)/);
    assert.match(backend, /where\('category', \$preferences\['topic'\]\)/);
    assert.match(backend, /whereIn\('access_tier', \['paid', 'pro'\]\)/);
    assert.match(backend, /get\(\['slug', 'title', 'summary', 'category', 'level', 'minutes', 'access_tier'\]\)/);
    assert.match(backend, /NO_MATCHING_COURSES/);
    assert.match(backend, /NARROW_COURSE_SELECTION/);
    assert.doesNotMatch(backend, /->lessons|->objectives|->resources/);
});
test('new operation is structured, non-chat, and uses shared membership credits', () => {
    const source = `require 'app/Domain/AI/Services/AiFeatureCatalog.php'; $c = new App\\Domain\\AI\\Services\\AiFeatureCatalog; echo json_encode([$c->schema('course_starting_point'), $c->isChat('course_starting_point'), $c::usesSharedCredits('course_starting_point')]);`;
    const [schema, chat, wallet] = JSON.parse(execFileSync('php', ['-r', source], { encoding: 'utf8' }));
    assert.deepEqual(schema.required, ['recommendations']);
    assert.deepEqual(schema.properties.recommendations.items.required, ['slug', 'reason']);
    assert.equal(schema.properties.recommendations.items.additionalProperties, false);
    assert.equal(chat, false); assert.equal(wallet, true);
    assert.match(migration, /'model' => 'gpt-5-nano'/);
    assert.match(migration, /'credit_tariff' => 1/);
});
test('invalid IDs are rejected by the actual PHP result validator', () => {
    const source = `require 'app/Domain/AI/Services/AiFeatureCatalog.php'; require 'app/Domain/AI/Support/AiFailure.php'; require 'app/Domain/AI/Services/CourseStartingPoint.php'; try { App\\Domain\\AI\\Services\\CourseStartingPoint::validateRecommendations(['recommendations'=>[['slug'=>'invented','reason'=>'Reason']]], [['slug'=>'real']]); echo 'unexpected'; } catch (App\\Domain\\AI\\Support\\AiFailure $e) { echo $e->safeCode; }`;
    assert.equal(execFileSync('php', ['-r', source], { encoding: 'utf8' }), 'INVALID_AI_RESPONSE');
    assert.match(execution, /CourseStartingPoint::validateRecommendations\(\$validated, \$context\['context'\]\['courses'\]\)/);
    assert.match(execution, /COURSE_CATALOG_CHANGED/);
});
