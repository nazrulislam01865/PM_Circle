import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('shared notification badge has no legacy fixed-width dot rule', () => {
    assert.doesNotMatch(read('resources/css/pm-dashboard-shell.css'), /\.pm-dash-bell\s+span\s*\{/);
    const css = read('resources/css/pm-notifications.css');
    const badge = css.match(/\.pm-notification-bell-root \.pm-dash-bell \.pm-notification-count\s*\{([^}]+)\}/)?.[1];
    assert.ok(badge);
    for (const rule of [/width: max-content/, /min-width: var\(--pm-notification-badge-size\)/, /min-height: var\(--pm-notification-badge-size\)/, /align-items: center/, /justify-content: center/, /white-space: nowrap/, /font: var\(--bold\) var\(--pm-notification-badge-font\)\/1 var\(--font-ui\)/, /z-index: 1/]) {
        assert.match(badge, rule);
    }
    assert.doesNotMatch(badge, /(?:^|;)\s*height:/);
    const tokens = read('resources/css/pm-design-tokens.css');
    for (const name of ['size', 'font', 'padding']) assert.match(tokens, new RegExp(`--pm-notification-badge-${name}:`));
});

test('shared bell retains count visibility, 99+ cap and accessible actual count', () => {
    const bell = read('resources/js/components/notifications/NotificationBell.tsx');
    assert.match(bell, /unread > 0 && <span className="pm-notification-count">/);
    assert.match(bell, /unread > 99 \? '99\+' : unread/);
    assert.match(bell, /\$\{unread\} unread/);
    assert.match(read('resources/js/components/dashboard/DashboardHeader.tsx'), /<NotificationBell\/>/);
});
