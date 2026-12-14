import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const hero = read('resources/js/components/learning/CourseDetail.tsx');
const css = read('resources/css/pm-learning-course-detail.css');

test('topic tags appear directly after course metadata without a visible label', () => {
    assert.match(hero, /className="pm-course-detail-facts">[\s\S]*?<\/p>\s*\{topics.length > 0 && <ul className="pm-course-detail-tags" aria-label="Course topics">/);
    assert.doesNotMatch(hero, /pm-course-detail-topic-row|<span>Topics?<\/span>/);
    assert.match(hero, /<Link href=\{applicationUrl\(courseTopicHref\(catalogRoot, topic\)\)\}>\{topic\}<\/Link>/);
});
test('tag rows wrap from the same left edge without label space', () => {
    assert.match(css, /\.pm-course-detail-tags \{[^}]*display: flex; flex-wrap: wrap; justify-content: flex-start;[^}]*margin: 0; padding: 0; min-width: 0; max-width: 100%;/);
    assert.doesNotMatch(css, /pm-course-detail-topic-row/);
    assert.match(css, /\.pm-course-detail-tags a \{[^}]*overflow-wrap: anywhere;/);
});
test('topic links use centralized pill styling and retain interactive states', () => {
    assert.match(css, /\.pm-course-detail-tags a \{[^}]*padding: var\(--s1\) var\(--s2\); border-radius: var\(--radius-pill\); background: var\(--pm-guide-pale\);/);
    assert.match(css, /\.pm-course-detail-tags a:hover \{[^}]*text-decoration: underline/);
    assert.match(css, /\.pm-course-detail-tags a:focus-visible/);
});


test('course metadata uses the reference icons and actual course values', () => {
    for (const [icon, value] of [['Clock3', 'duration(course)'], ['ChartNoAxesColumnIncreasing', 'course.level'], ['BookOpen', 'notesLabel(course)']]) {
        assert.ok(hero.includes(`<span className="pm-course-detail-fact"><${icon} aria-hidden="true" /><span>{${value}}</span></span>`));
    }
    assert.match(css, /\.pm-course-detail-facts \{[^}]*display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start;/);
    assert.match(css, /\.pm-course-detail-fact > svg \{[^}]*width: 1em; height: 1em; flex: none;/);
});
