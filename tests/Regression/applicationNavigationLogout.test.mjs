import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { memberBreadcrumbs } from '../../resources/js/components/dashboard/memberBreadcrumbs.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('logout and interview breadcrumbs resolve in both launch modes using the runtime prefix', async () => {
    try {
        for (const prefix of ['', '/home']) {
            globalThis.document = { querySelector: selector => {
                assert.equal(selector, 'meta[name="pm-application-prefix"]');
                return { content: prefix };
            } };
            // A fresh module models loading a page in each deployment mode.
            const { applicationUrl, canonicalPath } = await import(`../../resources/js/lib/application-url.ts?mode=${prefix || 'normal'}`);
            for (const href of ['/logout', '/home/logout']) assert.equal(applicationUrl(href), `${prefix}/logout`);
            assert.deepEqual(applicationUrl({ url: '/home/logout', method: 'post' }), { url: `${prefix}/logout`, method: 'post' });
            assert.equal(applicationUrl('/admin/logout'), `${prefix}/pmwayadmin/logout`);
            const trail = memberBreadcrumbs(canonicalPath(`${prefix}/interview-preparation/results/42`));
            assert.deepEqual(trail.filter(item => item.href).map(item => applicationUrl(item.href)), [
                `${prefix}/dashboard`, `${prefix}/settings/profile`, `${prefix}/interview-preparation`, `${prefix}/interview-preparation/results`,
            ]);
            assert.equal(trail.at(-1).href, undefined);
        }
    } finally {
        delete globalThis.document;
    }
});

test('member, admin and email verification logout controls use prefix-aware POST buttons', () => {
    // Member sign-out now lives in the avatar's "Your account" dialog.
    const header = read('resources/js/components/dashboard/MemberAccountDialog.tsx');
    assert.match(read('resources/js/components/dashboard/DashboardHeader.tsx'), /<MemberAccountDialog /);
    assert.match(header, /<InertiaLink href=\{applicationUrl\(['"]\/logout['"]\)\} method="post" as="button"/);
    assert.match(header, /router\.flushAll\(\)/);
    assert.doesNotMatch(header, /href="\/logout"/);
    const menu = read('resources/js/components/user-menu-content.tsx');
    assert.match(menu, /href=\{applicationUrl\(logout\(\)\)\}\s+as="button"/);
    const verify = read('resources/js/pages/auth/verify-email.tsx');
    assert.match(verify, /href=\{logout\(\)\}\s+as="button"/);
    assert.match(read('resources/js/components/text-link.tsx'), /href=\{applicationUrl\(href\)\}/);
    const admin = read('resources/js/layouts/admin/AdminLayout.tsx');
    assert.equal((admin.match(/href=\{applicationUrl\("\/admin\/logout"\)\} method="post" as="button"/g) ?? []).length, 2);
    const routes = read('resources/js/routes/index.ts');
    assert.match(routes, /export const logout = .*RouteDefinition<'post'>/);
});
