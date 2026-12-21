import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = name => readFileSync(new URL('../../resources/css/' + name, import.meta.url), 'utf8');
const brand = read('pm-frontend-brand.css');

test('the shared responsive role scale matches design spec 2.3', () => {
    const [desktop, mobile] = brand.split('@media (max-width: 47.999rem)');
    const scale = {hero:'2.875rem',h1:'2.5rem',h2:'2rem',h3:'1.5rem',h4:'1.25rem',subhead:'1.25rem',body:'1rem',reader:'1.125rem',control:'.875rem',caption:'.75rem'};
    for (const [role,value] of Object.entries(scale)) assert.ok(desktop.includes(`--pmw-type-${role}: ${value};`), role);
    for (const [role,value] of Object.entries({hero:'2rem',h1:'1.75rem',h2:'1.5rem',h3:'1.25rem',h4:'1.125rem',subhead:'1.125rem',reader:'1.0625rem'})) assert.ok(mobile.includes(`--pmw-type-${role}: ${value};`), role);
    assert.match(read('pmw.css'), /--pmw-font: 'Space Grotesk', 'Noto Sans Bengali', sans-serif/);
});

test('learning and earlier screen-specific typography consume shared roles', () => {
    for (const role of ['h1','h2','h3']) assert.ok(brand.includes(`--pmw-type-course-${role}: var(--pmw-type-${role});`));
    assert.match(read('pm-growth-prototype.css'), /font:var\(--pmw-weight-normal\) var\(--pmw-type-body\)\/1.6 var\(--pmw-font\)/);
    const old = read('pm-design-tokens.css');
    assert.match(old,/--pmw-policy-heading-size: var\(--pmw-type-h1\)/);
    assert.match(old,/--pm-resume-entry-title: var\(--pmw-type-hero\)/);
    assert.match(old,/--pmw-type-profile-name: var\(--pmw-type-h1\)/);
    assert.match(read('pm-ai-overview.css'),/font-size:var\(--pmw-type-ai-campaign\)/);
});
