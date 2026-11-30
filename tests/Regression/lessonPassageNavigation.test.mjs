import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const reading = read('resources/js/components/learning/LessonReading.tsx');
const page = read('resources/js/pages/learning/Lesson.tsx');
const css = read('resources/css/pm-course-workspace.css');

test('passage navigation targets the real marked text, not a zero-size anchor', () => {
    assert.match(reading, /<mark key=\{part.start\} data-reading-note-ids=\{part.marks.map\(a=>a.id\).join\(' '\)\}/);
    assert.match(page, /#lesson-reading mark\[data-reading-note-ids~="\$\{item.id\}"\]/);
    assert.match(page, /target.focus\(\{preventScroll:true\}\)/);
    assert.match(page, /target.scrollIntoView\(\{block:'start',inline:'nearest',behavior:'auto'\}\)/);
    assert.doesNotMatch(reading, /id=\{`reading-note-\$\{a.id\}`\}/);
});
test('all overlapping segments are emphasized for the selected annotation only', () => {
    assert.match(reading, /part.marks.some\(a=>a.id===activeAnnotationId\)\?'is-passage-target'/);
    assert.match(page, /setActiveAnnotationId\(item.id\)/);
    assert.match(css, /mark.is-passage-target \{[^}]*var\(--pm-guide-amber-bg\)/s);
});
test('passage scroll offset accounts for the header and offer bar, with missing source feedback', () => {
    assert.match(css, /scroll-margin-block-start: calc\(var\(--header-height\) \+ var\(--pm-member-offer-top, 0px\) \+ var\(--s8\)\)/);
    assert.match(page, /if\(!target\)\{setActiveAnnotationId\(null\);setErrorAction\('note-source'\);setError\('This passage is no longer available/);
});
