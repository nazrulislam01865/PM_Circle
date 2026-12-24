import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memberSidebarActive, memberSidebarGroups } from '../../resources/js/components/dashboard/memberSidebarNavigation.ts';
import { memberBreadcrumbs } from '../../resources/js/components/dashboard/memberBreadcrumbs.ts';

test('the owner profile and its edit workspace select My profile, including profile tabs', () => {
    for (const href of ['/members/17', '/members/17/?tab=background', '/members/17?preview=owner', '/settings/profile?tab=edit', '/settings/profile?view=owner',
        ...['overview', 'posts', 'learning', 'background'].map(tab => `/settings/profile?view=owner&profile_tab=${tab}`)]) {
        assert.equal(memberSidebarActive(href, true), 'profile', href);
        const labels = memberBreadcrumbs(href, {isOwnProfile:true}).map(item => item.label);
        assert.ok(labels.includes('My profile'), href);
        assert.equal(labels[1], 'Profile & career', href);
    }
});
test('other members, directory, and explicit guest/member previews keep directory navigation', () => {
    for (const [href, owner] of [['/members/18',false],['/members',false],['/members/17?preview=guest',true],['/members/17?preview=member',true]]) {
        assert.equal(memberSidebarActive(href, owner), 'members', href);
        assert.deepEqual(memberBreadcrumbs(href,{isOwnProfile:owner, member:{name:'QA Reviewer'}}).slice(0,3).map(item=>item.label),['Home','Community','Members'],href);
    }
});

test('My profile and Plan & usage links open their dedicated workspaces', () => {
    const links = memberSidebarGroups.flatMap(group => group.items);
    const profile = links.find(item => item.id === 'profile');
    const plan = links.find(item => item.id === 'plan');
    assert.equal(profile?.href, '/settings/profile?view=owner');
    assert.equal(plan?.href, '/membership?view=usage');
    assert.equal(memberSidebarActive(plan.href), 'plan');
});
