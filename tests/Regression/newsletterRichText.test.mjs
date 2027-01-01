import assert from 'node:assert/strict';
import test from 'node:test';
import { editorMarkdown, markdownHtml } from '../../resources/js/components/admin/newsletter/markdownText.ts';
import { tidyFormattedText } from '../../resources/js/components/learning/tidyFormattedText.ts';

const text = (value) => ({ nodeType: 3, nodeName: '#text', textContent: value, childNodes: [] });
const el = (nodeName, ...childNodes) => ({ nodeType: 1, nodeName, textContent: '', childNodes, getAttribute: () => 'https://example.com/a' });

test('article Markdown is shown formatted and escaped', () => {
    assert.equal(markdownHtml('## Plan\n\n**Do** [this](https://example.com) <now>\n\n- one\n- two'),
        '<h2>Plan</h2><p><strong>Do</strong> <a href="https://example.com">this</a> &lt;now&gt;</p><ul><li>one</li><li>two</li></ul>');
});

test('editor content is saved as Markdown', () => {
    const root = el('DIV', el('H2', text('Plan')), el('P', el('B', text('Do ')), text('2 * 3 '), el('A', text('this'))), el('OL', el('LI', text('one')), el('LI', text('two'))), el('P', text('1. not a list')));
    assert.equal(editorMarkdown(root), '## Plan\n\n**Do** 2 \\* 3 [this](https://example.com/a)\n\n1. one\n2. two\n\n1\\. not a list');
});

test('course text with no formatting is stored as typed', () => {
    assert.equal(tidyFormattedText('Cost \\* time \\[estimate]'), 'Cost * time [estimate]');
    assert.equal(tidyFormattedText('[b]Keep[/b] \\*\\*as typed\\*\\*'), '[b]Keep[/b] \\*\\*as typed\\*\\*');
});

test('a formatted line keeps plain symbols unescaped', () => {
    assert.equal(tidyFormattedText('[b]Team[/b] \\* new'), '[b]Team[/b] * new');
});
