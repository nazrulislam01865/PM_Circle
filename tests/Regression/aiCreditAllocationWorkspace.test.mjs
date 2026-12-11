import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
const editors = read('resources/js/components/admin/ai/AiAllocationEditors.tsx');
const quotas = read('app/Http/Controllers/Admin/AI/AiQuotaAdminController.php');
const dashboard = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
const credits = read('app/Http/Controllers/Admin/AI/AiCreditAdminController.php');

test('plan credit allocation is first and uses independent Plus and Pro cards', () => {
    assert.match(page, /useState<Tab>\(initialFeature \? 'plans' : initialTab \?\? \(capabilities\.credits \|\| capabilities\.quotas \? 'plans'/);
    assert.match(page, /\['plus', 'pro'\] as const/);
    assert.match(page, /Edit reply and token limits/);
    assert.match(page, /<AiMonthlyCreditEditor plan=\{plan\}/);
    assert.match(page, /\/admin\/ai\/refill-packages/);
});
test('immediate activation is server-timed and explicit scheduled dates remain validated', () => {
    assert.equal((quotas.match(/'active_from_utc' => \['sometimes', 'required', 'date', 'after_or_equal:now'\]/g) || []).length, 2);
    assert.equal((quotas.match(/'active_from_utc' => \$data\['active_from_utc'\] \?\? now\(\)/g) || []).length, 2);
    assert.match(editors, /scheduled \? \{ active_from_utc: utcFromLocal\(effective\)/);
    assert.match(editors, /Zero limits can block AI requests/);
});
test('credit grant retries keep the same generated reference, with audited backend limits', () => {
    assert.match(page, /crypto\.getRandomValues/);
    assert.match(page, /grant\.external_reference \|\| newGrantReference\(\)/);
    assert.match(page, /external_reference: reference/);
    assert.match(page, /readOnly=\{!!grant\.external_reference/);
    assert.match(credits, /'credits' => \['required', 'integer', 'min:1', 'max:100000'\]/);
    assert.match(credits, /'ai\.manage_credits'/);
});
test('admin lookup includes opt-in concurrency information and bounded grant history', () => {
    assert.match(dashboard, /includeConcurrent: true/);
    assert.match(dashboard, /\$canCredits \? DB::table\('ai_credit_grants'\)/);
    assert.match(dashboard, /orderByDesc\('id'\)->limit\(10\)/);
    assert.match(page, /zero concurrent limit/);
    assert.match(read('app/Domain/AI/Services/AiChatQuotaService.php'), /bool \$includeConcurrent = false/);
});
test('financial reconciliation is explicit and only unresolved provider requests can be released', () => {
    assert.match(page, /\/admin\/ai\/credits\/reconciliation/);
    assert.match(page, /upstream_reconciled: true/);
    assert.match(page, /if \(!resolution\.confirmed\) return/);
    assert.match(credits, /where\('status', 'provider_status_unknown'\)->lockForUpdate\(\)->first\(\)/);
    assert.match(credits, /'auto_repaired' => false/);
});
