import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('course catalog omits its extra tools menu without retiring the guided or tabbed destinations', () => {
    const catalog = read('resources/js/components/learning/PrototypeCourseCatalog.tsx');
    assert.doesNotMatch(catalog, /co-extras|More learning tools|tools_(?:guided|paths|practice|exams)/);
    assert.match(catalog, /type="search"/);
    assert.match(catalog, /<CourseTile /);
    const entry = read('resources/js/pages/learning/Catalog.tsx');
    for (const tab of ['paths', 'practice', 'exams']) assert.ok(entry.includes(`tab === '${tab}'`));
    assert.ok(entry.includes("get('view') !== 'guided'"));
});

test('both member account menus use the shared red outlined action without changing the logout POST', () => {
    for (const path of ['resources/js/components/dashboard/MemberAccountDialog.tsx', 'resources/js/layouts/pm/GrowthLayout.tsx']) {
        const source = read(path);
        const action = source.match(/<(?:InertiaLink|Link)\b[^<]*?>Sign out<\/(?:InertiaLink|Link)>/s)?.[0];
        assert.ok(action, path);
        assert.match(action, /applicationUrl\('\/logout'\)/);
        assert.match(action, /as="button"/);
        assert.match(action, /method="post"/);
        assert.match(action, /className="pm-member-account-signout"/);
    }
    const css = read('resources/css/pm-member-top-header.css');
    assert.match(css, /\.pm-member-account-signout\s*\{[^}]*border:\s*1px solid currentColor;[^}]*color:\s*var\(--pm-guide-error\)/s);
    assert.match(css, /\.pm-member-account-signout:focus-visible\s*\{[^}]*outline:\s*2px solid/s);
});
