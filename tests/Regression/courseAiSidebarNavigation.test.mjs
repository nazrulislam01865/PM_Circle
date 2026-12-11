import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
const page = read('resources/js/pages/admin/CourseAssistantSettings.tsx');
const menu = read('resources/js/components/admin/ai/workspace-navigation.ts');
const route = '/admin/ai/course-assistant-settings';

test('course AI settings opens the existing endpoint in the Courses submenu and closes the mobile drawer', () => {
    const submenu = layout.slice(layout.indexOf('{learningOpen && <div'), layout.indexOf('<Link href={applicationUrl("/admin/exam-simulator/pmp/questions")}'));
    assert.match(submenu, /<span>Course library<\/span>[\s\S]*<span>Bulk upload<\/span>[\s\S]*<span>AI settings<\/span>/);
    assert.match(submenu, /href=\{applicationUrl\("\/admin\/ai\/course-assistant-settings"\)\} aria-current=\{isCourseAi \? 'page' : undefined\}[^\n]*isCourseAi \? 'is-active'[^\n]*onClick=\{\(\) => setMobileOpen\(false\)\}/);
    assert.match(layout, /useState\(\(\) => isLearning \|\| adminSidebarState.groups.learning\)/);
    assert.match(layout, /if \(isLearning\) setLearningOpen\(true\)/);
});

test('only the matching Courses item is selected, including nested import and course edit routes', () => {
    const flags = ['isCourseAi', 'isCatalogSettings', 'isBulkUpload', 'isCourseLibrary', 'isLearning'];
    const declarations = flags.map(flag => {
        const line = layout.match(new RegExp(`^    const ${flag} = .+;$`, 'm'));
        assert.ok(line, flag);
        return line[0];
    }).join('\n');
    for (const [active, expected] of [
        [route, [true, false, false, true]],
        ['/admin/learning/courses', [false, false, true, true]],
        ['/admin/learning/courses/7/edit', [false, false, true, true]],
        ['/admin/learning/courses/import', [false, true, false, true]],
        ['/admin/learning/courses/import/7/review', [false, true, false, true]],
        ['/admin/learning/courses/catalog-settings', [false, false, false, false]],
        ['/admin/ai/workspace/assistants', [false, false, false, false]],
    ]) {
        const actual = runInNewContext(`${declarations}\n[isCourseAi, isBulkUpload, isCourseLibrary, isLearning]`, { active });
        assert.deepEqual(Array.from(actual), expected, active);
    }
    assert.match(layout, /aiManagementGroupFor\(isTrend \|\| isCourseAi \? '' : active,/);
    assert.match(layout, /aria-current=\{isCourseLibrary \? 'page' : undefined\}/);
});

test('the central AI feature hub still links to the same page and configuration endpoints', () => {
    assert.ok(menu.includes(`href: '${route}'`));
    assert.match(layout, /\.\.\.aiSettingsLinks/);
    assert.ok(page.includes(`const path = '${route}'`));
    assert.match(page, /active=\{path\} breadcrumb=\{\['PMwaypoint', 'Administration', 'Courses', 'AI settings'\]\}/);
    assert.match(page, /form\.put\(applicationUrl\(path\)/);
    assert.match(page, /feature="lesson_ai_assistant" connection=\{connection\}/);
    assert.match(page, /usage-management\?feature=lesson_ai_assistant#feature-limits/);
    const routes = read('routes/application.php');
    assert.match(routes, /Route::get\('\/course-assistant-settings', \[\$featureSettings, 'courseAssistant'\]\)/);
    assert.match(routes, /Route::put\('\/course-assistant-settings', \[\$featureSettings, 'updateCourseAssistant'\]\)/);
});
