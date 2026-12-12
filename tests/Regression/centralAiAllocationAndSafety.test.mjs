import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const service = name => read(`app/Domain/AI/Services/${name}.php`);
test('cycle grants top up the issued total under a shared wallet lock, never reset spent credits', () => {
    const s = service('AiCreditService');
    const cycle = s.slice(s.indexOf('public function ensureCycle'), s.indexOf('public function balance'));
    assert.match(cycle, /sum\('total'\)/); assert.match(cycle, /\$this->wallet\(\$userId\)/);
    assert.match(cycle, /\$target - \$issued/); assert.match(cycle, /:topup:/);
    assert.doesNotMatch(cycle, /delete\(|->update\(/);
    for (const file of ['AiSubscriptionGrantService','AiComplimentaryGrantService']) assert.match(service(file), /ensureCycle\(/);
});
test('member admission syncs before transactional reservation and plan switches stay admin-controlled', () => {
    assert.match(service('AiGateway'), /AiMemberAllowance::class\)->sync\(\$user\);[\s\S]*return DB::transaction/);
    assert.match(service('AiAllowancePolicy'), /auto_issue/); assert.match(service('AiAllowancePolicy'), /include_complimentary/);
    assert.match(read('resources/js/pages/admin/AiUsageManagement.tsx'), /Apply current plan allowance/);
    assert.match(read('app/Http/Controllers/Admin/AI/AiQuotaAdminController.php'), /AiAllowancePolicy::publish\([\s\S]*?\$data\['auto_issue'\] \?\? true/);
    assert.match(service('AiAllowancePolicy'), /'auto_issue' => \$autoIssue/);
});
test('paid safety classification stays on the routed provider and unknown usage does not trigger a blind retry', () => {
    for (const p of ['OpenAiResponsesProvider','GeminiTrendProvider','AnthropicMessagesProvider']) {
        const code=read(`app/Domain/AI/Providers/${p}.php`);assert.match(code,/ProviderSafety::class/);assert.doesNotMatch(code,/\/moderations/);
    }
    assert.match(read('app/Domain/AI/Providers/ProviderSafety.php'), /\$known === null && \$failure->retrySafe/);
    assert.match(service('AiExecutionService'), /Keep all reservations until the unknown stage is reconciled/);
});
test('career operations have versioned instructions and report requests use saved settings and real sources', () => {
    assert.match(read('resources/js/pages/admin/AiWorkspace.tsx'), /VersionedAiPrompt feature=\{feature\}/);
    assert.match(service('AiEditorialService'), /'report_settings' => \$settings/);
    assert.match(service('AiEditorialService'), /'verified_sources' => \$context/);
    assert.match(read('resources/js/pages/admin/CareerTrendSettings.tsx'), /<TrendDraftWorkspace/);
    assert.match(read('app/Http/Controllers/Admin/AI/AiEditorialController.php'), /'rights_confirmed' => \['required', 'accepted'\]/);
});
