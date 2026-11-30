import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
const css = read('resources/css/pm-admin.css');
const library = read('resources/js/pages/admin/LearningCourses.tsx');
test('bulk upload is a nested Courses item and all workflow routes expand the group', () => {
    assert.match(layout, /const isLearning = active\.startsWith\('\/admin\/learning\/courses'\) && !isCatalogSettings;/);
    assert.match(layout, /learningOpen && <div id="pm-admin-learning-submenu" className="pm-admin-submenu"[\s\S]*?<Link href="\/admin\/learning\/courses\/import"[^>]*className=\{`pm-admin-submenu-link/);
    assert.doesNotMatch(layout, /<Link href="\/admin\/learning\/courses\/import"[^>]*className=\{`pm-admin-nav-link/);
    assert.match(layout, /if \(isLearning\) setLearningOpen\(true\)/);
});
test('import workflow uses the full-width admin rail and the shared breadcrumb', () => {
    assert.doesNotMatch(css, /pm-import-(?:workflow|review-grid)[^{}]*\{[^{}]*width:min\(100%,var\(--content-width\)\)/);
    for (const page of ['LearningCourseImport','LearningCourseEditor','LearningCourseFinalize']) {
        assert.ok(read(`resources/js/pages/admin/${page}.tsx`).includes("['PMWaypoint','Administration','Courses','Bulk upload']"));
    }
});
test('course library toolbar and workflow actions use guide sizing and outline tokens', () => {
    assert.match(library, /pm-admin-editor-actions pm-course-library-actions/);
    assert.match(library, /pm-admin-button pm-admin-button-quiet" href="\/admin\/learning\/courses\/catalog-settings"/);
    assert.match(library, /pm-admin-button pm-admin-button-quiet" href="\/admin\/learning\/courses\/import"/);
    assert.match(css, /\.pm-course-library-actions,\.pm-import-preview\) \.pm-admin-button\{min-height:var\(--pm-guide-button-height\);padding:var\(--pm-guide-s2\) var\(--pm-guide-button-pad-inline\);font:var\(--pm-guide-weight-control\) var\(--pm-guide-text-control\)/);
});
