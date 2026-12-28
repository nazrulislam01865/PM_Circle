import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { figureAt, figureTemplates } from '../../resources/js/components/learning/richFigures.ts';
import { editorMediaUrl, figureRanges, inlinePieces, linkFromClasses, plainFormattedText, readingFormattingRanges } from '../../resources/js/components/learning/readingFormattingRanges.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('tables, charts, processes and statistics are recognised, malformed ones stay text', () => {
    assert.deepEqual(figureAt(['| A | B |', '| --- | --- |', '| 1 |', 'x'], 0), { kind: 'table', head: ['A', 'B'], rows: [['1', '']], length: 3 });
    assert.equal(figureAt(['| A | B |', '| 1 | 2 |'], 0), null);
    assert.deepEqual(figureAt(['[chart] T | a: 10 h | b: ২০ h'], 0).bars.map(bar => bar.share), [50, 100]);
    assert.equal(figureAt(['[chart] T | a: many | b: 2'], 0), null);
    assert.equal(figureAt(['[flow] T | one | two'], 0).steps.length, 2);
    assert.equal(figureAt(['\\[flow] T | one | two'], 0), null);
    for (const item of figureTemplates) assert.equal(figureAt(item.source.split('\n'), 0)?.length, item.source.split('\n').length);
});

test('figure ranges keep the canonical offsets for highlights and notes', () => {
    const body = '😀 Intro\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\nAfter **bold**';
    const chars = Array.from(body), [range] = figureRanges(body);
    assert.equal(chars.slice(range.start, range.end).join(''), '| A | B |\n| --- | --- |\n| 1 | 2 |\n\n');
    const bold = readingFormattingRanges(body).find(item => item.className === 'pm-reading-bold');
    assert.equal(chars.slice(bold.start, bold.end).join(''), 'bold');
    assert.equal(plainFormattedText('[picture] idea\nText'), 'Text');
});

test('only full web addresses become links', () => {
    const linked = inlinePieces('See [link=https://example.org/a?b=1]the guide[/link].').find(piece => piece.text === 'the guide');
    assert.equal(linkFromClasses(linked.classes), 'https://example.org/a?b=1');
    assert.equal(inlinePieces('[link=javascript:alert(1)]x[/link]').some(piece => linkFromClasses(piece.classes)), false);
    assert.match('/admin/learning/ai-courses/4/media/' + 'a'.repeat(40) + '.webp', editorMediaUrl);
    assert.match(read('resources/js/components/learning/LessonFormattedText.tsx'), /rel="noopener noreferrer nofollow"/);
});

test('icons inside a plan badge cannot be restyled by the card around it', () => {
    assert.match(read('resources/css/pm-plan-badge.css'), /\.pm-plan-badge\.pm-plan-badge\.pm-plan-badge > svg \{[^}]*width: 1em;[^}]*padding: 0;[^}]*background: none/);
});
