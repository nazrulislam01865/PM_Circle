import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memberSidebarActive } from '../../resources/js/components/dashboard/memberSidebarNavigation.ts';
import { memberBreadcrumbs } from '../../resources/js/components/dashboard/memberBreadcrumbs.ts';
import { memberRouteAllowed } from '../../resources/js/components/dashboard/memberAccess.ts';

test('the existing private Growth milestones view is directly navigable', () => {
    const url = '/dashboard?growth=milestones';
    assert.equal(memberSidebarActive(url), 'milestones');
    assert.deepEqual(memberBreadcrumbs(url).map(item => item.label), ['Home', 'My Growth', 'Milestones']);
    assert.equal(memberRouteAllowed({activity: true}, url), true);
    assert.equal(memberRouteAllowed({activity: false}, url), false);
    assert.equal(memberSidebarActive(url + '&view=community'), 'community');
});
