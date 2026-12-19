import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { memberSidebarGroups, memberSidebarActive } from '../../resources/js/components/dashboard/memberSidebarNavigation.ts';
import { memberBreadcrumbs } from '../../resources/js/components/dashboard/memberBreadcrumbs.ts';
import { memberRouteAllowed } from '../../resources/js/components/dashboard/memberAccess.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('Newsroom takes the Insights place in member navigation', () => {
    const items = memberSidebarGroups.flatMap(group => group.items);
    assert.deepEqual(items.filter(item => item.id === 'trends'), [{ id: 'trends', label: 'Newsroom', href: '/newsroom' }]);
    for (const path of ['/newsroom', '/newsroom/example', '/newsletter/example']) {
        assert.equal(memberSidebarActive(path), 'trends');
        assert.equal(memberRouteAllowed({ trends: false }, path), false);
    }
    assert.equal(memberBreadcrumbs('/newsroom/example', { issue: { title: 'Example story' } }).at(-1).label, 'Example story');
});

test('No live menu links to Insights', () => {
    for (const path of ['resources/js/layouts/admin/AdminLayout.tsx', 'resources/js/components/home/v2/HomeHeader.tsx', 'resources/js/components/dashboard/MemberHomeHeader.tsx',
        'resources/js/components/admin/ai/workspace-navigation.ts', 'resources/js/pages/public/Home.tsx', 'resources/js/pages/admin/Homepage.tsx', 'resources/js/data/explore-ai.json']) {
        assert.doesNotMatch(read(path), /["'`]\/(?:admin\/(?:ai\/|public-pages\/)?)?(?:insights|insight-reports|pm-trends)/, path);
    }
});
