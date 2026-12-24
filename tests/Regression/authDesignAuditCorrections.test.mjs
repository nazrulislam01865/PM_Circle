import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = name => read(`resources/js/pages/auth/${name}.tsx`);
const component = name => read(`resources/js/components/${name}.tsx`);
const css = name => read(`resources/css/${name}.css`);

test('remember me uses the theme-aware semantic muted colour', () => {
    assert.match(page('login'), /text-sm text-muted-foreground[^>]*>.*Remember me/);
    assert.doesNotMatch(page('login'), /text-slate-600/);
    assert.match(css('app'), /--color-muted-foreground: var\(--muted-foreground\)/);
    assert.match(css('pm-design-tokens'), /--muted-foreground: var\(--muted\)/);
});

test('email verification success uses the central green token', () => {
    const source = page('verify-email');
    assert.match(source, /status === 'verification-link-sent'[\s\S]*?text-\[color:var\(--green\)\]/);
    assert.doesNotMatch(source, /text-green-600/);
    assert.match(css('pm-design-tokens'), /--green: var\(--pm-guide-green\)/);
    assert.match(source, /<Form \{\.\.\.applicationUrl\(send\.form\(\)\)\}/);
});

test('password confirmation, passkey confirmation, and both MFA modes reuse default semantic validation', () => {
    const shared = component('input-error');
    assert.match(shared, /className=\{cn\('pm-validation-error', className\)\}/);
    assert.doesNotMatch(shared, /text-red-|semantic\s*=/);
    assert.match(shared, /return message \?/);
    assert.match(shared, /\) : null;/);
    assert.match(css('pmwaypoint'), /\.pm-validation-error\s*\{\s*color: var\(--red\); font: var\(--regular\) var\(--text-ui\)\/var\(--line-body\) var\(--font-ui\)/);
    assert.match(css('pm-design-tokens'), /--red: var\(--pm-guide-error\)/);
    assert.match(css('app'), /@import '\.\/pmwaypoint\.css'/);
    assert.match(page('confirm-password'), /<InputError message=\{errors\.password\}/);
    assert.match(component('passkey-verify'), /<InputError message=\{error\}/);
    assert.match(page('two-factor-challenge'), /<InputError\s+message=\{errors\.recovery_code\}/);
    assert.match(page('two-factor-challenge'), /<InputError message=\{errors\.code\}/);
});

test('legacy registration remains inactive and inherits shared validation with Google option on canonical entry', () => {
    const provider = read('app/Providers/FortifyServiceProvider.php');
    assert.match(provider, /Fortify::registerView\(fn \([^)]*\) => Inertia::render\('auth\/RegisterStep1'/);
    assert.doesNotMatch(provider, /Inertia::render\('auth\/register'/);
    assert.equal((page('register').match(/<InputError\b/g) || []).length, 4);
});

test('admin login reuses the member auth card, form fields and controls', () => {
    const source = page('admin-login');
    const member = page('login');
    for (const className of ['pm-auth-card', 'pm-auth-intro', 'pm-password-wrap', 'pm-auth-submit', 'pm-auth-note', 'pm-auth-footnote']) {
        assert.ok(source.includes(className), `Missing shared ${className}`);
        // Member authentication now uses the shared onboarding controls; admin stays unchanged.
    }
    assert.match(member, /<AuthIntro/);
    assert.match(member, /<SignupPassword/);
    assert.match(member, /<SignupButton type="submit"/);
    assert.match(source, /pm-auth-shell/);
    assert.match(source, /className="pm-auth-main"/);
    assert.equal((source.match(/<FormField\b/g) || []).length, 2);
    assert.match(source, /<ActionButton type="submit"/);
    assert.match(source, /form\.post\(applicationUrl\('\/admin\/login'\)/);
    assert.match(source, /aria-describedby=\{form\.errors\.password/);
    assert.doesNotMatch(css('pm-admin'), /\.pm-admin-login-card\b/);
});
