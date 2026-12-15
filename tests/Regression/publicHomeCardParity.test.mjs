import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const home = read('resources/js/components/home/v2/HomeLearning.tsx');
const css = read('resources/css/pm-home-v2-layout.css');
const responsive = read('resources/css/pm-home-v2-responsive.css');

test('public home shows four simulator and four catalog cards per wide desktop row', () => {
    assert.match(css, /\.pm-v2-exam-track \{ grid-auto-columns: calc\(\(100% - 3 \* var\(--pm-v2-gap\)\) \/ 4\)/);
    assert.match(css, /\.pm-v2-course-section \.pm-v2-course-track \{ grid-auto-columns: calc\(\(100% - 3 \* var\(--pm-guide-card-gap\)\) \/ 4\)/);
    assert.match(responsive, /\.pm-home-v2 \.pm-v2-course-track \{ grid-auto-columns: calc\(\(100% - 2 \* var\(--pm-guide-card-gap\)\) \/ 3\)/);
    assert.match(responsive, /\.pm-v2-exam-track, \.pm-home-v2 \.pm-v2-course-track \{ grid-auto-columns: 100%/);
});
test('homepage and Browse reuse the approved course card without changing carousel layout', () => {
    assert.match(home, /import \{ BrowseCourseCard \} from '@\/components\/learning\/BrowseCourseCard'/);
    assert.match(home, /className="pm-guide-public-shell">\s*<div className="pm-v2-card-track pm-v2-course-track pm-learn-v3"/);
    assert.match(home, /<BrowseCourseCard[^>]*course=\{course\}[^>]*demoCourseHref\(course.slug\)[^>]*detailsLabel=\{buttonLabel/s);
    assert.doesNotMatch(home, /CatalogCourseTile|pm-v2-course-card|formatCourseTime/);
    assert.match(read('resources/js/components/learning/PublicCourseCatalog.tsx'), /<BrowseCourseCard key=\{course.slug\}/);
    assert.match(home, /isDemo && courses.length === 0/);
    assert.match(home, /bookmark=\{!course.slug \|\| auth\?\.user\?\.is_admin \? null/);
});
test('homepage uses actual published course metrics and shared catalog action label', () => {
    const controller = read('app/Http/Controllers/PublicSite/HomeController.php');
    const query = read('app/Domain/Learning/Queries/DemoCourseCatalog.php');
    assert.match(controller, /app\(DemoCourseCatalog::class\)->all\(null, \$courseLimit\)/);
    assert.match(controller, /app\(CatalogSettings::class\)->get\(\)\['detail_button'\]/);
    assert.match(controller, /'lesson-count-v1'/);
    assert.match(query, /'lessonCount' => \(int\) \$course->getAttribute\('lesson_count'\)/);
    assert.match(query, /'learnerCount' => \(int\) \$course->getAttribute\('learner_count'\)/);
    assert.match(query, /withAvg\('reviews as public_rating'/);
    assert.match(read('resources/js/pages/admin/Homepage.tsx'), /selected==='courses' && key==='card_button'/);
});
test('community heading is before composer and card navigation uses actual widths and gaps', () => {
    const community = read('resources/js/components/home/v2/HomeCommunity.tsx');
    assert.ok(community.indexOf('className="pm-v2-subsection-line"') < community.indexOf('<GuestDiscussionComposer'));
    assert.equal((community.match(/pm-v2-subsection-line/g) ?? []).length, 1);
    const ui = read('resources/js/components/home/v2/HomeUi.tsx');
    assert.match(ui, /node.firstElementChild/);
    assert.match(ui, /getComputedStyle\(node\).columnGap/);
    assert.match(ui, /card.getBoundingClientRect\(\).width \+ gap/);
});

test('course navigation reflects real overflow and never wraps at either end', () => {
    assert.match(home, /node\.scrollWidth - node\.clientWidth - node\.scrollLeft > 2/);
    assert.match(home, /node\.scrollLeft > 2/);
    assert.match(home, /node\.scrollLeft = 0/);
    assert.match(home, /new ResizeObserver\(updateEdges\)/);
    assert.match(home, /addEventListener\('scroll', updateEdges/);
    assert.match(home, /scrollEdges\.previous \|\| scrollEdges\.next/);
    assert.match(home, /previousDisabled=\{!scrollEdges\.previous\} nextDisabled=\{!scrollEdges\.next\}/);
    assert.match(home, /moveCard\(scroller, -1, false\).*moveCard\(scroller, 1, false\)/);
    const ui = read('resources/js/components/home/v2/HomeUi.tsx');
    assert.match(ui, /disabled=\{previousDisabled\}/);
    assert.match(ui, /disabled=\{nextDisabled\}/);
    assert.match(ui, /wrap && direction > 0/);
    assert.match(ui, /wrap && direction < 0/);
});
