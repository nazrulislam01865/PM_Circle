import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = file => readFileSync(new URL('../../'+file, import.meta.url),'utf8');

test('signup gender keeps shared field appearance with the Growth generic button reset',()=>{
    const css=read('resources/css/pm-signup.css');
    const rule=css.match(/\.growth-ui \.growth-auth-card\.pm-signup #signup-gender\.pm-dropdown-trigger \{([^}]+)\}/)?.[1];
    assert.ok(rule);
    for(const property of ['height: var(--field-height)', 'border: 1px solid var(--control-border)', 'background: var(--surface)', 'padding: var(--space-2) var(--space-3)', 'var(--pm-guide-text-control)'])assert.ok(rule.includes(property),property);
    assert.match(css,/#signup-gender\.pm-dropdown-trigger\[aria-invalid="true"\] \{ border-color: var\(--danger\); \}/);
    assert.match(css,/#signup-gender\.pm-dropdown-trigger:focus-visible/);
    const page=read('resources/js/pages/auth/RegisterStep2.tsx');
    assert.match(page,/<PMDropdown id="signup-gender" required/);
    assert.match(page,/\['Male','Female'\]/);
});
