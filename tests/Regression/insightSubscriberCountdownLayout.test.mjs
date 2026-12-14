import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('subscriber toolbar aligns existing search and clear controls without challenge action-column styles', () => {
    const page = read('resources/js/pages/admin/InsightSubscribers.tsx');
    const css = read('resources/css/pm-career-trend-settings.css');
    assert.doesNotMatch(page, /pm-dc-list-actions|pm-dc-table-panel/);
    assert.match(page, /role="search" className="pm-insight-subscriber-search"/);
    assert.match(css, /\.pm-insight-subscriber-search \{[^}]*align-items:flex-end/);
    assert.match(css, /\.pm-insight-subscriber-search input\[type=search\],\.pm-insight-subscriber-actions \.pm-admin-button \{[^}]*height:var\(--control-height\)/);
    assert.match(page, /router\.get\(applicationUrl\(root\), \{ search: value \}/);
    assert.match(page, /href=\{applicationUrl\(root\)\}>Clear/);
    assert.match(page, /subscribers\.total/);
    assert.match(page, /subscriber\.email_verified_at/);
    assert.match(page, /<LinkedPagination links=\{subscribers\.links\}/);
});

test('publication date and countdown inherit one centralized font and numeric setting', () => {
    const css = read('resources/css/pm-daily-challenge.css');
    assert.match(css, /\.pm-scenario-publication-meta \{[^}]*font: var\(--regular\) var\(--text-sm\)\/var\(--line-sm\) var\(--font-ui\); font-variant-numeric: tabular-nums/);
    assert.match(css, /\.pm-scenario-publication-meta :is\(\.pm-scenario-publication-date, \.pm-scenario-countdown, time\) \{ font: inherit; font-variant-numeric: inherit; \}/);
    assert.match(css, /\.pm-scenario-countdown \{[^}]*background: var\(--pm-guide-amber-bg\)/);
    assert.doesNotMatch(css, /\.pm-scenario-countdown \{[^}]*font-variant-numeric/);
});
