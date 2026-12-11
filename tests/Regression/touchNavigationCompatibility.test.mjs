import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listenToMediaQuery } from '../../resources/js/lib/mediaQuery.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('media query listeners support modern and older WebKit APIs with cleanup', () => {
    for (const legacy of [false, true]) {
        let active;
        let changes = 0;
        const query = legacy ? { addListener: listener => { active = listener; }, removeListener: listener => { assert.equal(listener, active); active = undefined; } } : {
            addEventListener: (name, listener) => { assert.equal(name, 'change'); active = listener; },
            removeEventListener: (name, listener) => { assert.equal(name, 'change'); assert.equal(listener, active); active = undefined; },
        };
        const cleanup = listenToMediaQuery(query, () => changes++);
        active({ matches: true });
        assert.equal(changes, 1);
        cleanup();
        assert.equal(active, undefined);
    }
    assert.doesNotThrow(() => listenToMediaQuery({}, () => {})());
});

test('touch and compact primary navigation uses real GET anchors while desktop keeps Inertia', () => {
    const hook = read('resources/js/hooks/use-primary-navigation-link.ts');
    assert.match(hook, /max-width: 1050px/);
    assert.match(hook, /pointer: coarse/);
    assert.match(hook, /useSyncExternalStore\(subscribe, snapshot, serverSnapshot\) \? 'a' as const : Link/);
    for (const path of ['home/v2/HomeHeader', 'home/v2/HomeHero', 'home/v2/HomeUi', 'dashboard/DashboardSidebar', 'dashboard/MemberHomeHeader', 'dashboard/DashboardHeader', 'dashboard/MemberHeaderSlider', 'pm/Brand', 'pm/FooterIdentity', 'dashboard/MemberBreadcrumb', 'learning/CatalogCourseTile']) {
        const source = read(`resources/js/components/${path}.tsx`);
        assert.match(source, /const Link = usePrimaryNavigationLink\(\)/);
    }
    assert.match(read('resources/js/components/dashboard/DashboardHeader.tsx'), /<InertiaLink href=\{applicationUrl\("\/logout"\)\} method="post" as="button"/);
    assert.match(read('resources/js/components/dashboard/DashboardSidebar.tsx'), /href=\{applicationUrl\(item.href\)\} onClick=\{closeOnVisit\}/);
    assert.match(read('resources/js/components/home/v2/HomeHeader.tsx'), /const closeOnVisit = Link === 'a' \? undefined : close/);
    assert.match(read('resources/js/components/dashboard/MemberHomeHeader.tsx'), /min-width: 1401px\) and \(hover: hover\) and \(pointer: fine\)/);
});

test('shared bootstrap and mobile controls use the compatible media query listener', () => {
    for (const path of ['hooks/use-appearance.tsx','hooks/use-mobile.tsx','components/home/v2/HomeHeader.tsx','components/dashboard/MemberHeaderSlider.tsx']) {
        const source = read(`resources/js/${path}`);
        assert.match(source, /listenToMediaQuery\(/);
        assert.doesNotMatch(source, /\.addEventListener\('change'/);
    }
    const responsive = read('resources/css/pm-home-v2-responsive.css');
    assert.match(responsive, /max-height: 65vh; max-height: var\(--pm-public-menu-height, 65dvh\)/);
    assert.match(responsive, /touch-action: pan-y/);
});
