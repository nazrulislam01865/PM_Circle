import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const routes = read('routes/web.php');
const css = read('resources/css/pm-daily-challenge-admin.css');
test('Daily Challenge uses the original shared admin shell and only two submenu items', () => {
    assert.match(page, /<AdminLayout title=\{title\}.*selectedDailySection=\{section\}/);
    assert.doesNotMatch(page, /pm-dc-(?:workspace|sidebar|topbar|account)|<footer|<aside|<header/);
    assert.match(layout, /aria-expanded=\{dailyOpen\}/);
    assert.match(layout, /\[\['challenges', 'Challenges'\], \['setup', 'Setup'\]\]/);
    assert.match(layout, /isDaily && selectedDailySection === key/);
    assert.doesNotMatch(css, /\.pm-dc-(?:workspace|sidebar|topbar)/);
});
test('removed screens do not run old analytics or moderation queries and the old destructive endpoint is removed', () => {
    assert.match(controller, /in_array\(\$section, \['analytics', 'moderation'\], true\)/);
    assert.match(controller, /abort_unless\(in_array\(\$section, \['challenges', 'setup'\], true\)/);
    assert.doesNotMatch(controller, /scenario_responses|function removeResponse/);
    assert.doesNotMatch(routes, /\$workspaceDaily, 'removeResponse'/);
    assert.doesNotMatch(page, /section==='analytics'|section==='moderation'/);
});
test('history has independently paginated generation, publication and audit records', () => {
    for (const name of ['runs_page', 'publications_page', 'audit_page']) {
        assert.match(controller, new RegExp(`simplePaginate\\(10, \\[.*\\], '${name}'\\)->withQueryString\\(\\)`));
    }
    for (const name of ['runs', 'publications', 'audit']) assert.match(page, new RegExp(`<Pager page=\\{${name}\\} name=`));
});
test('forms use stacked labels and multiline template fields; header actions stay grouped', () => {
    assert.match(css, /\.pm-dc-heading-actions \{[^}]*justify-content:flex-end[^}]*gap:var\(--s2\)/);
    assert.doesNotMatch(css, /pm-dc-heading-actions[^\n]*last-child|align-self:stretch/);
    assert.match(css, /\.pm-dc-main \.pm-career-settings-panel \.pm-admin-field[^\n]*grid-template-columns:minmax\(0,1fr\)/);
    assert.match(page, /pm-dc-template-grid.*area rows=\{3\}/);
    assert.match(page, /total!==100/);
    assert.match(css, /@container \(max-width: 32rem\)/);
});
