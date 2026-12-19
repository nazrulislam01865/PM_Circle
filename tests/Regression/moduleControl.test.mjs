import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('module rules are part of the shared availability rules and win over page rules', () => {
    const service = read('app/Support/Admin/PageVisibility.php');
    assert.match(service, /\[\.\.\.ModuleControl::rules\(\), \.\.\.self::disabled\(self::load\(\)\['settings'\]\)\]/);
    // One query and one cache entry serve both settings, which keeps the homepage query budget.
    assert.match(service, /whereIn\('key', \[self::KEY, ModuleControl::KEY\]\)/);
    assert.match(read('app/Http/Controllers/Admin/ModuleControlController.php'), /PageVisibility::clearCache\(\)/);
});

test('shared AI endpoints check the module before any credits are reserved', () => {
    for (const name of ['AiRequestController', 'AiConversationController']) {
        const source = read(`app/Http/Controllers/AI/${name}.php`);
        assert.ok(source.indexOf('ModuleControl::allowsAi(') < source.indexOf('$gateway->submit('), name);
        assert.ok(source.includes('ModuleControl::allowsAi('), name);
    }
});

test('admin page uses switches for both audiences and is linked from the sidebar and quick search', () => {
    const page = read('resources/js/pages/admin/ModuleControl.tsx');
    assert.ok(page.includes('for public visitors`'));
    assert.ok(page.includes('for registered users`'));
    assert.ok(!page.includes('type="checkbox"'));
    const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
    assert.ok(layout.includes("{ title: 'Module control', href: '/admin/module-control' }"));
    assert.ok(layout.includes('applicationUrl("/admin/module-control")'));
});

test('visitors blocked from a members-only module are offered log in and registration', () => {
    const page = read('resources/js/pages/public/PageUnavailable.tsx');
    assert.match(page, /signIn && <>.*applicationUrl\('\/login'\).*applicationUrl\('\/register'\)/);
});
