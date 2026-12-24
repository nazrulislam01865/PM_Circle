import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = f => readFileSync(new URL('../../'+f,import.meta.url),'utf8');
const styles = name => read('resources/css/'+name+'.css');
const palette = ['like','love','care','haha','wow','sad','angry'];

test('selected reaction trigger uses its glyph and label color, never a filled post action', () => {
    const shared = styles('pm-engagement');
    for (const type of palette) {
        assert.ok(shared.includes('.pm-home-reaction-main.is-'+type+' { --reaction-selected-ink: var(--reaction-'+type+');'));
    }
    assert.match(shared, /\.pm-home-reaction-root > \.pm-home-action\.pm-home-reaction-main\[aria-pressed="true"\]\s*\{\s*color: var\(--reaction-selected-ink, var\(--blue\)\)/);
    assert.match(shared, /\.pm-home-reaction-main:is\(:hover,:active,:focus-visible,\[aria-pressed="true"\]\)\s*\{\s*background: transparent/);
    assert.match(shared, /\.pm-home-action\[aria-pressed=true\]:not\(\.pm-home-reaction-main\)\s*\{\s*color: var\(--pmw-primary\);\s*background: transparent/);
    assert.doesNotMatch(shared, /\.pm-home-action\[aria-pressed=true\]\s*\{/);
});

test('contextual hover rules preserve reaction ink and a flat action surface', () => {
    for (const name of ['pm-unified-engagement','pm-unified-post-card']) {
        const rules = [...styles(name).matchAll(/([^{}]*\.pm-home-action(?::(?:hover|focus-visible)|:is\(:hover,:focus-visible\))[^{}]*\{)([^{}]*?)\}/g)];
        assert.ok(rules.length >= 2);
        for (const [,selector,declarations] of rules) {
            assert.match(declarations,/background: transparent/,selector);
            assert.match(declarations,/color: var\(--reaction-selected-ink, var\(--(?:blue|pm-guide-blue)\)\)/,selector);
        }
    }
    assert.match(styles('pm-engagement'), /\.pm-home-reaction-main:focus-visible,[\s\S]*?\.pm-home-reaction-choice:focus-visible\s*\{\s*outline: 2px solid var\(--focus\)/);
});

test('reaction count badges and picker choices retain their independent tints', () => {
    const shared=styles('pm-engagement');
    const summary=styles('pm-post-reactions');
    for(const type of palette.filter(t => t!=='like')){
        assert.match(shared,new RegExp('\\.pm-home-reaction-choice\\.is-'+type+'[^{}]*\\{[^{}]*background: var\\(--pm-home-reaction-bg-'+type+'\\)'));
        assert.match(summary,new RegExp('\\.pm-post-reaction-icon\\.is-'+type+'[^{}]*\\{[^{}]*background: var\\(--pm-home-reaction-bg-'+type+'\\)'));
    }
    assert.match(summary,/\.pm-post-reaction-icon\s*\{[\s\S]*?border-radius: var\(--radius-pill\)/);
    assert.match(summary,/\.pm-post-reaction-summary:hover\s*\{\s*background: transparent/);
    assert.match(shared,/\[data-open="true"\]\) \.pm-home-reaction-options\s*\{[^{}]*visibility: visible/);
});
