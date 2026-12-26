import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const ai = name => read(`app/Domain/AI/Services/${name}.php`);

test('membership resolves one indexed candidate query with paid precedence and one instant', () => {
    const code = read('app/Domain/Billing/Queries/CurrentMemberPlan.php');
    const resolver = code.slice(code.indexOf('private function resolve'), code.indexOf('public function dashboardCode'));
    assert.match(resolver,/activePaidTerms\(\$now, true\)->where\('subscriptions.user_id'/);
    assert.match(resolver,/activeComplimentaryGrants\(\$now, true\)->where\('user_id'/);
    assert.match(resolver,/0 AS priority/);
    assert.match(resolver,/orderByRaw\('CASE WHEN starts_at <= \? THEN 0 ELSE 1 END', \[\$now\]\)/);
    assert.match(resolver,/orderBy\('priority'\)->orderByDesc\('ends_at'\)->orderByDesc\('id'\)/);
    assert.match(resolver,/1 AS priority/);
    assert.match(resolver,/->unionAll\(\$complimentary\)/);
    assert.match(resolver,/useWritePdo\(\)->fromSub\(\$candidates/);
    assert.equal((resolver.match(/->first\(/g) || []).length, 1);
    assert.match(code,/DB::transactionLevel\(\) > 0/);
});
test('existing wallet and cycle mutations reuse the held lock without bypassing validation', () => {
    const code = ai('AiCreditService');
    const wallet = code.slice(code.indexOf('public function wallet'), code.indexOf('public function grant'));
    const cycle = code.slice(code.indexOf('public function ensureCycle'), code.indexOf('public function balance'));
    assert.ok(wallet.indexOf('lockForUpdate()->first()') < wallet.indexOf('insertOrIgnore'));
    assert.equal((cycle.match(/\$this->wallet\(\$userId\)/g) || []).length, 1);
    assert.match(cycle,/validateGrant\(\$grantRef, \$target - \$issued\)/);
    assert.match(cycle,/grantLocked\(\$userId/);
    assert.match(code,/private function grantLocked/);
});
test('sensitive AI paths recheck live account and entitlement before new reservations', () => {
    for (const name of ['AiGateway','AiDirectUsage','AiExecutionService']) {
        assert.match(ai(name),/->status !== 'active'/);
        assert.match(ai(name),/->hasVerifiedEmail\(\)/);
        assert.match(ai(name),/ModuleAccess::class\)->forget\(\)/);
        assert.match(ai(name),/AiAllowancePolicy::allowsComplimentary/);
    }
    assert.match(ai('AiMemberAllowance'),/fresh\(\$locked\)\['code'\] !== 'free'/);
    assert.match(ai('AiComplimentaryGrantService'),/whereNotExists\(CurrentMemberPlan::activePaidTerms\(\$now\)/);
});
test('commercial gateway bindings are untouched and no persistent entitlement cache is added', () => {
    const provider = read('app/Providers/AppServiceProvider.php');
    assert.equal((provider.match(/UnconfiguredGateway::class/g) || []).length, 3);
    assert.doesNotMatch(read('app/Domain/Billing/Queries/CurrentMemberPlan.php'),/Cache::|Redis::/);
});
