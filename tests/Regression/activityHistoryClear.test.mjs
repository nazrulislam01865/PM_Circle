import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const dialog = read('resources/js/components/activity/ClearHistoryDialog.tsx');
const page = read('resources/js/pages/account/ActivityLog.tsx');
const controller = read('app/Http/Controllers/Account/ActivityLogController.php');
const audit = read('app/Domain/Activity/Services/ActivityAudit.php');
const feed = read('app/Domain/Activity/Queries/MemberActivityFeed.php');
const routes = read('routes/web.php');

test('confirmation uses shared dialog, exact case, blocked paste and disabled pending state', () => {
    assert.match(dialog, /import .*DialogContent.*from '@\/components\/ui\/dialog'/);
    assert.match(dialog, /confirmation === 'CLEAR' && !busy/);
    assert.match(dialog, /disabled=\{busy \|\| confirmation !== 'CLEAR'\}/);
    assert.match(dialog, /onPaste=\{event => event.preventDefault\(\)\}/);
    assert.match(dialog, /onDrop=\{event => event.preventDefault\(\)\}/);
    assert.doesNotMatch(page, /window.confirm/);
});

test('server validates confirmation and derives the member from authentication', () => {
    assert.match(controller, /'confirmation' => \['required', 'string', Rule::in\(\['CLEAR'\]\)\]/);
    assert.match(controller, /\$memberId = \(int\) \$request->user\(\)->id/);
    assert.match(controller, /'request_id' => \['required', 'uuid'\]/);
    assert.match(read('bootstrap/app.php'), /trimStrings\(except: \[fn .*activity-log\/history/);
});

test('clear atomically preserves source records and deduplicates a request', () => {
    const clear = audit.slice(audit.indexOf('public function clear'), audit.indexOf('public function deleteContent'));
    assert.match(clear, /DB::transaction/);
    assert.match(clear, /lockForUpdate/);
    assert.match(clear, /where\('request_id', \$requestId\)->exists\(\)/);
    assert.match(clear, /member_activity_visibility.*upsert/);
    assert.match(clear, /activity_audit_events.*insert/);
    assert.doesNotMatch(clear, /->delete\(|->truncate\(/);
    assert.match(clear, /boundaryIds/);
});

test('member visibility excludes older entries without affecting administrator projection', () => {
    assert.match(feed, /\$visibility = \$audit \? null :/);
    assert.match(feed, /orWhereNotIn\('id', \$ids\)/);
    assert.match(feed, /selectRaw\('MAX\(id\)'\)/);
    assert.match(feed, /when\(! \$audit, fn \(\$q\) => \$q->whereNull\('posts.deleted_at'\)\)/);
    assert.match(read('app/Http/Controllers/Admin/ActivityAuditController.php'), /audit: true/);
    assert.match(routes, /Route::middleware\(\['auth', 'pm.admin', 'verified'\]\)->prefix\('admin'\)/);
    assert.match(routes, /Route::get\('\/audit-log',/);
    assert.doesNotMatch(routes, /Route::(?:delete|post|put|patch)\('\/audit-log/);
});

test('clear updates the Inertia history and all community deletion entry points audit the actor', () => {
    assert.match(page, /router.replace\(\{ url: '\/activity-log', props:/);
    assert.match(page, /response.status === 429/);
    for (const file of ['Community/PostManagementController.php', 'Community/PostInteractionController.php', 'Admin/PostModerationController.php']) {
        assert.match(read(`app/Http/Controllers/${file}`), /ActivityAudit::class\)->deleteContent\(.*\$request->user\(\)->id/);
    }
});
