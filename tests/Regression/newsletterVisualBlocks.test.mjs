import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankVisual, joinBody, moveVisual, readVisual, splitAt, splitBody, visualProblem, withUnits, writeVisual } from '../../resources/js/components/admin/newsletter/visualBlocks.ts';

const body = [
    '## Start\n\nFirst paragraph.\n\nSecond paragraph.',
    '> [!PICTURE] 12\n> Two planners at a dock\n> Plans meet reality',
    '| Step | Owner |\n|:---|---|\n| Plan \\| do | Lead |',
    '> [!BAR] Delays by cause\n> Weather (days) | 4\n> Supply (days) | 9.5',
    '> [!FLOW]\n> Plan\n> Build',
    '> [!STAT]\n> **42%** of teams, says the report.\n>\n> Second line.',
    '<svg viewBox="0 0 10 10">\n\n<text>A</text>\n</svg>',
    'A > quote stays text:\n\n> An ordinary quote | with a bar\n\n```\n> [!TIP]\n> not a visual\n```',
].join('\n\n');

test('a body splits into text and visuals, and joins back without changing a character', () => {
    const parts = splitBody(body);
    assert.deepEqual(parts.map((part) => part.kind), ['text', 'picture', 'table', 'bar', 'flow', 'stat', 'drawing', 'text']);
    assert.equal(joinBody(parts), body);
    assert.equal(joinBody(splitBody(body.replace(/\n/g, '\r\n'))), body);
});

test('every visual survives being opened and saved in its form', () => {
    for (const part of splitBody(body).filter((item) => item.kind !== 'text')) {
        const visual = readVisual(part);
        assert.equal(visualProblem(visual), '', part.kind);
        assert.deepEqual(readVisual({ kind: part.kind, text: writeVisual(visual) }), visual);
    }
    assert.deepEqual(readVisual(splitBody(body)[1]), { kind: 'picture', id: 12, description: 'Two planners at a dock', caption: 'Plans meet reality' });
    assert.equal(readVisual(splitBody(body)[2]).rows[1][0], 'Plan | do');
});

test('a visual moves past one paragraph at a time and the text around it stays whole', () => {
    const make = (text) => ({ kind: 'text', text });
    let parts = splitBody('One.\n\nTwo.\n\n> [!FLOW]\n> Plan\n> Build\n\nThree.');
    parts = moveVisual(parts, 1, -1, make);
    assert.equal(joinBody(parts), 'One.\n\n> [!FLOW]\n> Plan\n> Build\n\nTwo.\n\nThree.');
    assert.equal(parts.length, 3);
    parts = moveVisual(parts, 1, 1, make);
    parts = moveVisual(parts, 1, 1, make);
    assert.equal(joinBody(parts), 'One.\n\nTwo.\n\nThree.\n\n> [!FLOW]\n> Plan\n> Build');
    assert.equal(moveVisual(parts, 1, 1, make), parts);
});

test('a new visual goes after the paragraph that holds the cursor and never into a code block', () => {
    assert.deepEqual(splitAt('One.\n\nTwo.', 2), ['One.', 'Two.']);
    assert.deepEqual(splitAt('One.\n\nTwo.', 8), ['One.\n\nTwo.', '']);
    assert.deepEqual(splitAt('```\na\n\nb\n```\n\nEnd', 5), ['```\na\n\nb\n```\n\nEnd', '']);
});

test('the form explains what readers could not see', () => {
    for (const kind of ['picture', 'table', 'bar', 'pie', 'flow', 'stat', 'drawing']) assert.notEqual(visualProblem(blankVisual(kind)), '', kind);
    const pie = { kind: 'pie', title: '', rows: [['A', '60%'], ['B', '30']] };
    assert.match(visualProblem(withUnits(pie)), /add up to 90/);
    pie.rows[1][1] = '40';
    assert.equal(writeVisual(withUnits(pie)), '> [!PIE]\n> A (%) | 60\n> B (%) | 40');
    assert.match(visualProblem({ kind: 'bar', title: '', rows: [['A', '4 days'], ['B', '2']] }), /plain number/);
});
