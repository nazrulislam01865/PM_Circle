import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const simulator = read('resources/js/components/exam/SimulatorCatalog.tsx');
const simCss = read('resources/css/pm-simulator-catalog.css');
const catalog = read('resources/js/components/learning/PublicCourseCatalog.tsx');
const courseCss = read('resources/css/pm-learning-public.css');

test('simulator filters share PMDropdown and allow each all-option to reset its filter', () => {
    assert.match(simulator, /import \{ PMDropdown \} from '@\/components\/pm\/PMDropdown'/);
    assert.doesNotMatch(simulator, /<select\b/);
    for (const field of ['area', 'availability', 'access']) {
        assert.match(simulator, new RegExp(`value=\\{filters\\.${field} \\|\\| 'all'\\} required`));
        assert.ok(simulator.includes(`${field}: value === 'all' ? '' : value`));
    }
    assert.match(simulator, /Object\.values\(filters\)\.some\(Boolean\)/);
    assert.match(simulator, /setFilters\(emptyFilters\)/);
    assert.match(simCss, /\.pm-sim-filter-field \{ display: grid; min-width: 0/);
});

test('removed simulator count, prototype disclaimer and invented ratings have no visible remnants', () => {
    assert.doesNotMatch(simulator + simCss, /pm-sim-count-row|pm-sim-sample-note|Access labels, ratings and learner counts|pm-sim-rating/);
    assert.doesNotMatch(simulator, /ratings: 126|ratings: 64|learners: '1,240'|learners: '680'/);
    assert.match(simCss, /\.pm-sim-filters \{[^}]*margin-bottom: var\(--pm-guide-s4\)/);
});

test('public and member Browse use a shared eight-course page and four desktop columns', () => {
    assert.match(read('resources/js/pages/learning/Catalog.tsx'), /isMember=\{props.isMember\}/);
    assert.match(catalog, /const BROWSE_PAGE_SIZE = 8;/);
    assert.match(catalog, /const pageSize = BROWSE_PAGE_SIZE;/);
    assert.doesNotMatch(catalog, /MEMBER_PAGE_SIZE|PUBLIC_PAGE_SIZE/);
    assert.match(catalog, /Math\.ceil\(filtered\.length \/ pageSize\)/);
    assert.match(catalog, /filtered\.slice\(\(currentPage - 1\) \* pageSize, currentPage \* pageSize\)/);
    assert.match(catalog, /isMember \? '' : ' pm-learn-v3-results--public'/);
    assert.match(courseCss, /\.pm-browse-course-grid \{ grid-template-columns: repeat\(4,minmax\(0,1fr\)\)/);
    assert.doesNotMatch(courseCss, /\.pm-learn-v3-results--public \.pm-learn-v3-rows \{ grid-template-columns/);
    assert.match(courseCss, /@container learning-catalog \(max-width: 43\.75rem\) \{\s*\.pm-learn-v3-rows, \.pm-learn-v3-sidebar, \.pm-learn-v3-rows\.pm-browse-course-grid \{ grid-template-columns: repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(courseCss, /@container learning-catalog \(max-width: 28rem\) \{\s*\.pm-learn-v3-rows, \.pm-learn-v3-sidebar, \.pm-learn-v3-rows\.pm-browse-course-grid \{ grid-template-columns: minmax\(0,1fr\)/);
    assert.match(courseCss, /\.pm-learn-v3-rows \{ display: grid; grid-template-columns: repeat\(4,minmax\(0,1fr\)\)/);
});
