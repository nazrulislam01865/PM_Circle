import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const card = read('resources/js/components/learning/BrowseCourseCard.tsx');
const browse = read('resources/js/components/learning/PublicCourseCatalog.tsx');
const css = read('resources/css/pm-learning-public.css');
const query = read('app/Domain/Learning/Queries/DemoCourseCatalog.php');

test('both access variants use the same card and actual metadata in prototype order', () => {
    for (const value of ['course.coverUrl', 'course.saved', 'course.level', 'course.category', 'course.title', 'course.summary', 'course.minutes', 'course.lessonCount', 'course.rating', 'course.reviewCount', 'course.recommendCount']) assert.ok(card.includes(value), value);
    const order = ['pm-browse-course-cover', 'pm-browse-course-tags', '<h3>', '<p>{course.summary}', 'aria-label="Study information"', 'aria-label="Course activity"', 'pm-browse-course-footer'];
    for (let i = 1; i < order.length; i++) assert.ok(card.indexOf(order[i]) > card.indexOf(order[i - 1]), order[i]);
    for (const value of ['<CourseTierBadge', 'Premium / Included', 'Premium / Locked', 'View Details', 'ArrowRight', 'No ratings yet', 'Self-paced']) assert.ok(card.includes(value), value);
    assert.match(browse, /<BrowseCourseCard key=\{course.slug\}/);
    assert.match(browse, /memberCourseAllowed\(featureAccess, course.accessTier\)/);
    assert.doesNotMatch(card, /CourseShareAction|CourseCardSocial|learnerCount/);
});

test('both Free and Premium Browse cards always use the identical details CTA', () => {
    assert.match(card, /className="pm-guide-button pm-browse-course-details">\{detailsLabel\}<ArrowRight/);
    assert.match(card, /detailsLabel = 'View Details'/);
    assert.doesNotMatch(card, /View Course Details|buttonLabel/);
    assert.doesNotMatch(browse, /<BrowseCourseCard[^>]*buttonLabel=/s);
});

test('bookmark mutations use existing protected endpoint with one in-flight visit and error handling', () => {
    assert.match(browse, /if \(!canBookmark \|\| saveLock.current\) return/);
    assert.match(browse, /demoCourseHref\(course.slug\)\}\/save/);
    assert.match(browse, /method: course.saved \? 'delete' : 'post'/);
    assert.match(browse, /only: \['courses'\]/);
    assert.match(browse, /preserveState: true/);
    for (const event of ['onError', 'onHttpException', 'onNetworkError', 'onFinish']) assert.ok(browse.includes(event), event);
    assert.match(card, /aria-pressed=\{course.saved\}/);
    assert.match(card, /role="alert"/);
    assert.match(card, /<CourseCoverImage src=\{course.coverUrl\}/);
});

test('course count is a scalar projection, not a new query or lesson payload', () => {
    assert.match(query, /when\(\$includeTopicTags, function \(Builder \$query\)/);
    assert.match(query, /json_array_length\(learning_courses.lessons\).*AS lesson_count/);
    assert.match(query, /'lessonCount' => \(int\) \$course->getAttribute\('lesson_count'\)/);
    assert.doesNotMatch(query, /addSelect\(['"]learning_courses.lessons/);
});

test('card styling is isolated and aligns study, activity and footer rows', () => {
    assert.match(browse, /className="pm-learn-v3-rows pm-browse-course-grid"/);
    assert.match(css, /\.pm-browse-course-grid \{ grid-template-columns: repeat\(4,minmax\(0,1fr\)\)/);
    assert.match(css, /\.pm-learn-v3-rows\.pm-browse-course-grid \{[^}]*grid-auto-rows: auto;/);
    assert.doesNotMatch(css, /grid-template-rows: subgrid/);
    for (const slot of ['title-lines', 'summary-lines', 'tag-rows', 'metric-rows', 'access-lines']) {
        assert.ok(css.includes(`var(--pm-browse-course-${slot})`), slot);
    }
    assert.match(css, /\.pm-browse-course-footer \{[^}]*border-top: 1px solid var\(--pm-guide-line\)/);
    assert.match(css, /\.pm-browse-course-cover \.pm-learn-v3-course-image \{ aspect-ratio: var\(--pm-browse-course-cover-ratio\)/);
    const tokens = read('resources/css/pm-design-tokens.css');
    for (const [, name] of css.matchAll(/var\((--pm-browse-course-[\w-]+)\)/g)) assert.ok(tokens.includes(`${name}:`), name);
    assert.match(read('resources/js/components/home/v2/HomeLearning.tsx'), /<BrowseCourseCard/);
    assert.match(read('resources/js/pages/learning/SavedCourses.tsx'), /<CatalogCourseTile/);
});

test('Browse cards use a compact three-line summary and single-row default metadata budget', () => {
    const tokens = read('resources/css/pm-design-tokens.css');
    assert.match(tokens, /--pm-browse-course-summary-lines: 3;/);
    assert.match(tokens, /--pm-browse-course-tag-rows: 1;/);
    assert.match(tokens, /--pm-browse-course-metric-rows: 1;/);
    assert.match(css, /\.pm-browse-course-copy p \{[^}]*-webkit-line-clamp: var\(--pm-browse-course-summary-lines\)/);
    assert.match(css, /\.pm-browse-course-tags \{[^}]*flex-wrap: nowrap;/);
});


test('Browse cover access badges use medium weight and study metrics have a modest extra gap', () => {
    assert.match(css, /\.pm-browse-course-badge \{[^}]*font-weight: var\(--medium\);/);
    assert.match(css, /\.pm-browse-course-copy \+ \.pm-browse-course-metrics \{ margin-block-start: var\(--pm-guide-s1\); \}/);
});

test('Browse card title has extra breathing room accounted for in the uniform content budget', () => {
    assert.match(css, /\.pm-browse-course-copy \{[^}]*gap: var\(--pm-guide-s2\);/);
    assert.match(css, /\.pm-browse-course-copy \{[^}]*\+ 2 \* var\(--pm-guide-s2\)/);
    assert.match(read('resources/css/pm-design-tokens.css'), /--pm-browse-course-summary-leading: var\(--pm-guide-line-body\)/);
});
