import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('translation admin controls use the delegated workspace permission enforced by routes', () => {
    const page = read('resources/js/pages/admin/TranslationSettings.tsx');
    assert.match(page, /can\('ai_workspace\.manage'\)\s*\?\s*<WorkspaceConnectionPicker/);
    assert.doesNotMatch(page, /can\('ai\.manage_features'\)/);
    assert.equal((page.match(/can\('ai_workspace\.manage'\)/g) ?? []).length, 2);
    const access = read('resources/js/lib/admin-access.ts');
    assert.match(access, /adminAccess\.permissions\.includes\(permission\)/);
    const routes = read('config/admin-access.php');
    assert.match(routes, /'admin\.ai\.translation\.test'\s*=>\s*'ai_workspace\.manage'/);
    assert.match(routes, /'admin\.ai\.translation\.activate'\s*=>\s*'ai_workspace\.manage'/);
    assert.match(routes, /'admin\.ai\.workspace\.features\.save'\s*=>\s*'ai_workspace\.manage'/);
});
