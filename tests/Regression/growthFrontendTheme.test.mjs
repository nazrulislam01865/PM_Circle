import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';

const sheet = readFileSync(new URL('../../resources/css/pm-frontend-brand.css', import.meta.url), 'utf8');
const ast = postcss.parse(sheet);
const brand = readFileSync(new URL('../../resources/css/pmw.css', import.meta.url), 'utf8');
test('the complete theme is scoped to permitted frontend pages; admin and its login retain the original tokens', () => {
    ast.walkRules(rule => {
        for (const selector of rule.selectors) assert.match(selector.trim(), /^(?::root(?:\.dark)?|html)\[data-pm-brand="growth"\]/);
    });
    const app = readFileSync(new URL('../../resources/css/app.css', import.meta.url), 'utf8');
    assert.ok(app.includes("@import './pm-frontend-brand.css'"));
    const shell = readFileSync(new URL('../../resources/views/app.blade.php', import.meta.url), 'utf8');
    assert.match(shell, /!str_starts_with\(\$component, 'admin\/'\)/);
    assert.match(shell, /\$component !== 'auth\/admin-login'/);
    assert.match(shell, /!\\App\\Support\\ApplicationPath::matches\(request\(\), 'admin', 'admin\/\*'\)/);
    assert.match(shell, /@if\(\$frontendBrand\) data-pm-brand="growth" @endif/);
    const appJs = readFileSync(new URL('../../resources/js/app.tsx', import.meta.url), 'utf8');
    assert.match(appJs, /router\.on\('navigate'/);
    assert.match(appJs, /delete document\.documentElement\.dataset\.pmBrand/);
    assert.match(brand, /--pmw-font:\s*'Space Grotesk',\s*'Noto Sans Bengali',\s*sans-serif/);
});
test('desktop and small-screen text roles match the signed-off scale; dimensions are tokens', () => {
    const pairs = {}; ast.walkRules(rule => {
        if (rule.selector !== ':root[data-pm-brand="growth"]' ) return;
        const table = pairs[rule.parent.type === 'root' ? 'desktop' : rule.parent.params] ??= {};
        rule.walkDecls(d => table[d.prop] = d.value);
    });
    const desktop = pairs.desktop, mobile = { ...desktop, ...pairs['(max-width: 47.999rem)'] };
    const roles = ['hero','h1','h2','h3','h4','subhead','body','reader','control','caption'];
    const pixels = set => roles.map(r => parseFloat(set['--pmw-type-' + r]) * 16);
    assert.deepEqual(pixels(desktop), [46,40,32,24,20,20,16,18,14,12]);
    assert.deepEqual(pixels(mobile), [32,28,24,20,18,18,16,17,14,12]);
    assert.equal(desktop['--pmw-control-height'],'2.75rem');
    assert.equal(desktop['--pmw-radius-button'],'.5rem');
});

test('very narrow auth navigation keeps its text actions visible with compact horizontal padding', () => {
    const phone = ast.nodes.find(node => node.type === 'atrule' && node.params === '(max-width: 22.5rem)');
    assert.ok(phone, 'the auth-header exception belongs to a narrow breakpoint, not all caps');
    const compactButton = phone.nodes.find(node => node.selector?.endsWith('.nav .growth-auth-actions .btn'));
    assert.ok(compactButton);
    assert.deepEqual(compactButton.nodes.map(({ prop, value }) => [prop, value]), [['padding-inline', 'var(--pmw-space-2)']]);
    const compactLogo = phone.nodes.find(node => node.selector?.endsWith(':has(.growth-auth-actions) .logo'));
    assert.ok(compactLogo, 'the wordmark limit must not affect public or member navigation');
    phone.walkDecls(decl => assert.notEqual(decl.value, 'none'));
});

test('production auth uses the same responsive hero and enabled action colors as the public theme', () => {
    const hero = ast.nodes.find(node => node.selector?.endsWith('.growth-auth-intro h1'));
    assert.ok(hero?.nodes.some(({ prop, value }) => prop === 'font-size' && value === 'var(--pmw-type-hero)'));
    const action = ast.nodes.find(node => node.selector?.endsWith(':is(.signup-button--primary, .pm-password-reset-submit):not(:disabled)'));
    assert.ok(action?.nodes.some(({ prop, value }) => prop === 'background-color' && value === 'var(--pmw-primary)'));
});
