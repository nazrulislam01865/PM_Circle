import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = name => readFileSync(resolve(name), 'utf8');
const root = 'resources/css/';
const central = read(root + 'pm-design-tokens.css');
const front = read(root + 'pm-frontend-brand.css');
const brand = read(root + 'pmw.css');
function sourceStyles(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const next = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return ['actions','routes','wayfinder'].includes(entry.name) ? [] : sourceStyles(next);
        return /\.(?:css|tsx|ts)$/.test(entry.name) && next !== root + 'pm-design-tokens.css' ? [read(next)] : [];
    });
}
const css = sourceStyles('resources').join('\n');

test('new prototype design values have a single central definition and real consumers', () => {
    const marker = central.indexOf('Shared prototype screen roles');
    assert.ok(marker > 0);
    const introduced = [...new Set([...central.slice(marker).matchAll(/(--[\w-]+):/g)].map(m => m[1]))];
    assert.ok(introduced.length > 15, 'below the core scale there should be the approved prototype variants');
    for (const name of introduced) {
        assert.ok(css.includes('var(' + name) || central.includes('var(' + name), 'unused central role: ' + name);
        assert.ok(!css.includes(name + ':'), 'page should consume a role, not redefine it: ' + name);
    }
});

test('Growth brand stays scoped, with one standard responsive button and body scale', () => {
    assert.match(brand, /--pmw-font: 'Space Grotesk', 'Noto Sans Bengali', sans-serif/);
    assert.match(front, /:root\[data-pm-brand="growth"\]/);
    assert.match(front, /--pmw-type-body:\s*1rem/);
    assert.match(front, /--pmw-control-height:\s*2\.75rem/);
    assert.match(front, /--pmw-radius-input:\s*\.5rem/);
    assert.match(css, /var\(--pmw-type-course-h1\)/);
    assert.match(css, /var\(--pmw-control-height\)/);
    assert.match(css, /var\(--pmw-type-control\)/);
});
