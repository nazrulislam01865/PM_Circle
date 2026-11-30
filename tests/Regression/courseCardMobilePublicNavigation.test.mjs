import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const header = read('resources/js/components/home/v2/HomeHeader.tsx');
const css = read('resources/css/pm-learning-public.css');
const mobile = read('resources/css/pm-home-v2-responsive.css');

test('shared catalog card limits descriptions to four lines without changing source text or details', () => {
    assert.match(css, /\.pm-learn-v3-catalog-card \.pm-learn-v3-course-body > p \{[^}]*-webkit-line-clamp: 4;[^}]*overflow: hidden;/s);
    assert.match(read('resources/js/components/learning/PublicCourseCatalog.tsx'), /<p>\{course\.summary\}<\/p>/);
    assert.match(read('resources/js/components/home/v2/HomeLearning.tsx'), /<CatalogCourseTile/);
    assert.match(read('resources/js/pages/learning/SavedCourses.tsx'), /<CatalogCourseTile/);
    assert.match(read('resources/js/components/learning/CourseDetail.tsx'), /\{course\.overview \|\| course\.summary\}/);
});
test('mobile public navigation has a single disclosure state and clears it on route changes', () => {
    assert.match(header, /useState<string \| null>\(null\)/);
    assert.match(header, /setOpenGroup\(current => open \? group : current === group \? null : current\)/);
    assert.match(header, /useEffect\(\(\) => \{ close\(\); \}, \[page\.url, brandOnly, close\]\)/);
    assert.match(header, /aria-expanded=\{menuOpen\} aria-controls=\{navId\}/);
    assert.match(header, /document\.addEventListener\('pointerdown', outside\)/);
    assert.match(header, /document\.removeEventListener\('pointerdown', outside\)/);
});
test('mobile menu fits the current viewport and remains scrollable with touch', () => {
    assert.match(header, /viewportBottom - bottom/);
    assert.match(header, /visualViewport/);
    assert.match(mobile, /max-height: var\(--pm-public-menu-height, 65dvh\);[^}]*overflow-y: auto;[^}]*overscroll-behavior-y: contain;/);
    assert.match(mobile, /\.pm-v2-header-nav \.pm-v2-nav-trigger \{ width: 100%; justify-content: space-between; \}/);
});
