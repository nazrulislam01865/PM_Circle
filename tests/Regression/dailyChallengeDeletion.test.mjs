import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const routes = read('routes/application.php');
const registry = read('config/admin-access.php');
test('both list branches reuse the Insights action component and require Delete permission', () => {
    assert.match(page, /ReportRowAction, ReportRowActions.*ReportRowActions/);
    for (const kind of ['drafts', 'published']) {
        assert.match(page, new RegExp(`can\\('daily.delete'\\)&&<ReportRowAction icon=\\{Trash2\\} danger[^\\n]*remove\\(row.id,'${kind}'\\)`));
    }
    assert.match(page, /window.confirm\(kind==='published'/);
    assert.match(page, /perform\('delete',`\$\{base\}\/\$\{kind\}\/\$\{id\}`\)/);
});
test('deletion is routed to explicit action permissions, with retained data and active-work protection', () => {
    for (const action of ['draft', 'published']) assert.match(registry, new RegExp(`workspace.destroy-${action}' => 'daily.delete'`));
    assert.match(routes, /Route::delete\('\/daily-challenge\/workspace\/drafts\/\{draft\}'/);
    assert.match(routes, /Route::delete\('\/daily-challenge\/workspace\/published\/\{scenario\}'/);
    assert.match(controller, /whereNotIn\('ai_editorial_drafts.status', \['published', 'deleted'\]\)/);
    assert.match(controller, /\$published = DB::table\('scenarios'\)->whereNotNull\('daily_slot'\)->whereIn\('status', \['published', 'closed'\]\)/);
    const methods = controller.split('public function destroyDraft')[1].split('public function show')[0];
    assert.match(methods, /whereNotIn\('status', \['completed', 'failed', 'cancelled', 'provider_status_unknown'\]\)/);
    assert.match(methods, /daily_challenge.draft.delete/);
    assert.match(methods, /daily_challenge.publication.delete/);
    assert.doesNotMatch(methods, /->delete\(|submitEditorial|refund/);
});
