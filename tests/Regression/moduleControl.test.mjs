import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('Free-release ceilings precede module controls, which precede individual page rules', () => {
    const service = read('app/Support/Admin/PageVisibility.php');
    const active = service.slice(service.indexOf('private static function active('), service.indexOf('public static function available('));
    assert.ok(active.includes('FreeRelease::visibilityRules($plan)'), 'Free-launch ceiling is present');
    assert.ok(active.includes('ModuleControl::rules()'), 'admin module policy is retained');
    assert.ok(active.includes("self::disabled(self::load()['settings'])"), 'admin page policy is retained');
    // The public-profile share check resolves the recipient's module audience
    // separately, but the returned rule array must retain precedence.
    assert.match(active, /\$modules = \$publicVisitor \? ModuleControl::disabled\(ModuleControl::settings\(\), ModuleControl::PUBLIC\) : ModuleControl::rules\(\)/);
    const orderedRules = active.slice(active.indexOf('return ['));
    assert.ok(orderedRules.indexOf('FreeRelease::visibilityRules($plan)') < orderedRules.indexOf('...$modules'), 'release ceiling first');
    assert.ok(orderedRules.indexOf('...$modules') < orderedRules.indexOf('self::disabled('), 'module policy before per-page policy');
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
