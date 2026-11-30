import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const tokens = read('resources/css/pm-design-tokens.css');
const css = read('resources/css/pm-public-layout-consistency.css');
const auth = read('resources/css/pmwaypoint.css');
const signup = read('resources/css/pm-signup.css');

test('reference rail is 90 percent with centralized minimum gutters and no desktop maximum', () => {
    assert.match(tokens, /--pm-public-reference-width: 90%;/);
    assert.match(tokens, /--pm-public-reference-rail: min\(var\(--pm-public-reference-width\), calc\(100% - 2 \* var\(--pm-guide-gutter\)\)\);/);
    assert.match(tokens, /\.pm-app\.pm-page-shell\.pm-guest-public-shell,\s*\.pm-app\.pm-auth-shell\s*\{\s*--pm-v2-container-width: var\(--pm-public-reference-rail\);/);
});
test('auth header, footer and main share the same rail including authenticated onboarding', () => {
    for (const selector of ['.pm-v2-header .pm-v2-header-inner', '.pm-member-home-header .pm-member-home-header-inner', '.pm-v2-site-footer .pm-v2-container', '.pm-auth-main']) {
        assert.ok(css.includes('.pm-app.pm-auth-shell > ' + selector), selector);
    }
    assert.match(css, /\.pm-app\.pm-auth-shell > \.pm-auth-main\s*\{\s*width: var\(--pm-v2-container-width\);\s*max-width: 100%;\s*margin-inline: auto;/);
    assert.match(css, /\.pm-app\.pm-auth-shell > \.pm-auth-header\s*\{\s*padding-inline: calc\(\(100% - var\(--pm-v2-container-width\)\) \/ 2\);/);
});
test('login and all three onboarding steps retain centered readable form cards', () => {
    assert.match(auth, /\.pm-auth-main\s*\{[^}]*width: var\(--pm-public-reference-rail\);[^}]*padding: 0;/s);
    assert.match(auth, /\.pm-auth-card\s*\{\s*width: 100%;\s*max-width: var\(--pm-auth-card-width\);\s*margin-inline: auto;/);
    for (const [selector, token] of [['.pm-signup .pm-auth-card','--pm-signup-card-width'], ['.pm-signup.signup-step-2 .pm-auth-card','--pm-signup-details-card-width'], ['.pm-signup.signup-step-3 .pm-auth-card','--pm-signup-plan-card-width']]) {
        assert.ok(signup.includes(`${selector} { max-width: var(${token}); }`));
    }
    assert.doesNotMatch(signup, /\.pm-signup[^{}]*\.pm-auth-main\s*\{[^}]*max-width/);
});
