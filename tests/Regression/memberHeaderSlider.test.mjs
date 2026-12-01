import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const slider = read('resources/js/components/dashboard/MemberHeaderSlider.tsx');
const header = read('resources/js/components/dashboard/MemberCompactHeader.tsx');
const css = read('resources/css/pm-member-sidebar-restore.css');
const routes = read('routes/web.php');

test('member slider uses the common header, existing identity and no added data requests', () => {
    assert.match(header, /memberShell\?\.member \?\? dashboard\.member/);
    assert.match(header, /<MemberHeaderSlider completion=\{member\.completion\}/);
    assert.match(header, /Welcome back, \$\{firstName\}/);
    assert.doesNotMatch(slider, /\bfetch\(|axios|router\.(get|reload)|setInterval/);
    assert.match(slider, /completion >= 100/);
    assert.match(slider, /Complete your profile/);
    assert.match(slider, /View profile/);
});

test('all four shortcuts use existing routes and do not bypass exam access', () => {
    const links = [...slider.matchAll(/href: '([^']+)'/g)].map(match => match[1]);
    assert.deepEqual(links, ['/learning', '/simulators', '/dashboard/daily-challenge', '/settings/profile']);
    for (const href of links.slice(0, 3)) assert.ok(routes.includes(`'${href}'`));
    assert.match(read('resources/js/components/dashboard/memberSidebarNavigation.ts'), /href: '\/settings\/profile'/);
});

test('rotation is cancellable and pauses during interaction, hidden tabs and reduced motion', () => {
    assert.match(slider, /!paused && !hovered && !focused && !hidden && !reducedMotion/);
    assert.match(slider, /window\.clearTimeout\(timer\)/);
    assert.match(slider, /removeEventListener\('visibilitychange'/);
    assert.match(slider, /removeEventListener\('change'/);
    assert.match(slider, /aria-current=\{active === index/);
    assert.match(slider, /onClick=\{\(\) => selectSlide\(index\)\}/);
    assert.match(slider, /Pause announcements/);
    assert.match(slider, /Resume announcements/);
});

test('guest and admin remain isolated, and timed exams keep the original compact header', () => {
    assert.match(read('resources/js/components/pm/SiteHeader.tsx'), /<MemberCompactHeader dashboard=\{memberShell\}[^\n]*showSlider=\{false\}/);
    assert.doesNotMatch(read('resources/js/layouts/admin/AdminLayout.tsx'), /MemberHeaderSlider|pm-member-header-with-slider/);
    assert.doesNotMatch(read('resources/js/components/home/v2/HomeHeader.tsx'), /MemberHeaderSlider/);
    assert.match(css, /\.pm-app\.pm-member-sidebar-layout \{ --header-height: calc\(var\(--pm-header-base-height\) \+ var\(--pm-member-slider-row-height\)\)/);
    assert.match(css, /var\(--pm-member-slider-max-width\)/);
});


test('only slide copy animates with a clipped viewport and inert outgoing content', () => {
    assert.match(slider, /key=\{`out-\$\{revision\}`\}/);
    assert.match(slider, /key=\{`in-\$\{revision\}`\}/);
    assert.match(slider, /aria-hidden="true" inert/);
    assert.match(slider, /onAnimationEnd=\{\(\) => setPosition\(current => current.revision === revision/);
    assert.match(slider, /previous: reducedMotion \? null : current.active/);
    assert.match(slider, /current.active === index \? current/);
    assert.match(css, /pm-member-header-slider-viewport[^}]*overflow: hidden/s);
    assert.match(css, /@keyframes pm-member-header-slide-in/);
    assert.match(css, /@keyframes pm-member-header-slide-out/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)[^}]*pm-member-header-slider-copy.is-entering \{ animation: none/s);
    assert.match(css, /@container member-header-slider/);
    assert.match(css, /var\(--pm-guide-weight-control\)/);
    assert.match(css, /var\(--pm-member-slider-motion-duration\)/);
});
