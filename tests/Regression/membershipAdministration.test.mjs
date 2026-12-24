import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewTerm } from '../../resources/js/components/admin/membership/presentation.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('term preview preserves month end and extends from the active expiry', () => {
    const now = new Date('2026-01-31T10:00:00Z');
    assert.deepEqual(previewTerm('restart',1,null,null,now), {start:'2026-01-31T10:00:00.000Z',end:'2026-02-28T10:00:00.000Z'});
    assert.equal(previewTerm('extend',1,'2026-01-01 10:00:00+00','2026-02-28 10:00:00+00',now).end,'2026-03-28T10:00:00.000Z');
    assert.equal(previewTerm('revoke',1,null,null,now),null);
});
test('all option criteria carry stable unique identifiers and publication is append-only', () => {
    const definitions = JSON.parse(read('config/module-access.json'));
    assert.equal(definitions.length,42);
    for (const feature of definitions.filter(f=>f.kind==='options')) {
        assert.equal(feature.option_ids.length,feature.options.length);
        assert.equal(new Set(feature.option_ids).size,feature.options.length);
        assert.ok(feature.option_ids.every(id=>typeof id==='string' && id.length>0));
    }
    const controller = read('app/Http/Controllers/Admin/ModuleAccessController.php');
    assert.match(controller,/if \(\$data\['action'\] === 'publish'\) \{[\s\S]*?ModuleAccessHistory::record/);
    assert.match(controller,/hash_equals\(AiAllowancePolicy::revision/);
    assert.match(read('app/Domain/Billing/Queries/ModuleAccessHistory.php'),/->insert\(/);
});
test('new admin read paths use bounded queries and separate permissions', () => {
    const controller = read('app/Http/Controllers/Admin/MembershipAdministrationController.php');
    assert.match(controller,/billing_payments\.view/);
    assert.match(controller,/membership_settings\.manage/);
    assert.match(controller,/cursorPaginate\(25/);
    assert.match(controller,/->select\(\['orders\.id as id'[\s\S]*?->orderByDesc\('orders\.id'\)->cursorPaginate\(25\)/);
    assert.doesNotMatch(controller,/checkout_url_encrypted|gateway_session_id/);
    assert.match(controller,/verified_at IS NOT NULL AND reversed_at IS NULL/);
    assert.match(read('app/Domain/Billing/Queries/MembershipDirectory.php'),/ROW_NUMBER\(\) OVER \(PARTITION BY subscriptions.user_id/);
    assert.match(read('app/Domain/Billing/Queries/MembershipDirectory.php'),/groupBy\('effective_plan', 'effective_source'\)/);
});
test('history is opt-in, owner scoped, and purchased balances share the existing aggregate', () => {
    const usage = read('app/Domain/Billing/Queries/MemberPlanUsage.php');
    for (const table of ['membership_events','payment_orders']) assert.ok(usage.includes(`Inertia::optional(fn () => DB::table('${table}')->where('user_id', $user->id)->orderByDesc('id')->limit(20)`));
    const wallet = read('app/Domain/AI/Services/AiCreditService.php');
    assert.match(wallet,/if \(\$includeSources\) \{\s*\$query->selectRaw/);
    assert.match(wallet,/AS purchased_remaining/);
    assert.match(read('resources/js/pages/billing/PlanUsage.tsx'),/only:\['history','orders'\]/);
});
