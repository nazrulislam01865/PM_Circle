import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const hero = read('resources/js/components/learning/CourseDetail.tsx');
const css = read('resources/css/pm-learning-course-detail.css');

test('plain topic label immediately precedes clickable text links', () => {
    assert.match(hero, /className="pm-course-detail-topic-row"><span>Topics<\/span><ul className="pm-course-detail-tags"/);
    assert.match(hero, /<Link href=\{courseTopicHref\(catalogRoot, topic\)\}>\{topic\}<\/Link>/);
});
test('label and tags share a baseline with a shrinkable, wrapping tag list', () => {
    assert.match(css, /\.pm-course-detail-topic-row \{[^}]*display: flex; align-items: baseline;/);
    assert.match(css, /\.pm-course-detail-topic-row > span \{[^}]*flex: none; white-space: nowrap;/);
    assert.match(css, /\.pm-course-detail-tags \{[^}]*flex: 1 1 0; flex-wrap: wrap;[^}]*min-width: 0;/);
    assert.match(css, /\.pm-course-detail-tags a \{[^}]*overflow-wrap: anywhere;/);
});

test('topic links use plain text and the label uses regular weight', () => {
    assert.match(css, /\.pm-course-detail-topic-row > span \{[^}]*font-weight: var\(--regular\)/);
    assert.match(css, /\.pm-course-detail-tags a \{[^}]*padding: 0; border: 0; background: transparent;/);
    assert.match(css, /\.pm-course-detail-tags a:hover \{[^}]*text-decoration: underline/);
});
