import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('paid operations do not expose or submit optional caps', () => {
    const ui = read('resources/js/components/admin/ai/AiFeatureLimitEditor.tsx');
    assert.match(ui, /row\.code === 'resume_extract' \? <label/);
    assert.match(ui, /!row\.shared_credit_wallet \|\| row\.code === 'resume_extract'\) && <label[^>]*><span>Additional daily provider budget/);
    assert.match(ui, /if \(\(!row\.shared_credit_wallet \|\| row\.code === 'resume_extract'\) && fields\.daily_usd/);
    assert.match(ui, /if \(row\.code === 'resume_extract' && fields\.request_daily_limit/);
    const admin = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
    assert.match(admin, /'request_daily_limit' => \$fixed \|\| \$shared \? \['prohibited'\]/);
    assert.match(admin, /'daily_usd' => \$shared \? \['prohibited'\]/);
});

test('legacy paid caps cannot block wallet admission and global budget accounting stays intact', () => {
    const gateway = read('app/Domain/AI/Services/AiGateway.php');
    // Explicit period limits apply under the member lock, after the rechecked entitlement and
    // duplicate receipt, before the legacy fallback or request / credit reservation.
    const periodAdmission = gateway.indexOf('$explicitPeriod = AiMemberPeriodLimits::admit(');
    assert.ok(periodAdmission > gateway.indexOf('if ($duplicate) {'));
    assert.ok(periodAdmission > gateway.indexOf('$current = $this->plans->fresh($user)'));
    assert.ok(periodAdmission < gateway.indexOf("$requestId = DB::table('ai_requests')->insertGetId("));
    assert.ok(periodAdmission < gateway.indexOf('$this->budget->reserve('));
    assert.match(gateway, /if \(! \$explicitPeriod && \(\$featureCode === 'daily_challenge_review' \|\| \(! AiFeatureCatalog::usesSharedCredits\(\$featureCode\) && \$feature->daily_limit !== null\)\)\)/);
    const periods = read('app/Domain/AI/Services/AiMemberPeriodLimits.php');
    // The old Free-only plan scope is extended; a paid/custom member must never
    // inherit Free's ceiling. Personal rules still replace the matching plan scope.
    assert.match(periods, /return \$plan === 'free' \? 'free' : 'plan:'\.\$plan;/);
    assert.match(periods, /whereIn\('audience', \[\$audience, self::planAudience\(\$plan\)\]\)/);
    assert.match(periods, /firstWhere\('audience', \$audience\) \?\? \$rules->first\(\)/);
    const budget = read('app/Domain/AI/Services/AiBudgetService.php');
    assert.match(budget, /\$featureLimit = AiFeatureCatalog::usesSharedCredits\(\$feature\) \? null :/);
    assert.match(budget, /\['global-month', \$month, \$runtime->monthlyBudget\(\)\]/);
    assert.match(budget, /\['global', \$day, \$runtime->budget\('global_daily_budget_usd'\)\]/);
    assert.match(budget, /\['editorial', \$day, \$runtime->budget\('editorial_budget_usd'\)\]/);
    assert.match(budget, /public function reserveCredential/);
});

test('data migration clears only old cap settings and never edits wallets', () => {
    const migration = read('database/migrations/2026_12_02_000102_clear_paid_ai_feature_caps.php');
    assert.match(migration, /'resume_rewrite'/);
    assert.match(migration, /'daily_limit' => null/);
    assert.match(migration, /'daily_usd' => null/);
    assert.doesNotMatch(migration, /daily_challenge_review|resume_extract|scenario_generate|trend_draft|ai_credit_wallets|ai_credit_grants|ai_credit_ledger/);
});
