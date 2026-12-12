import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
test('both screens show the effective central allowances, including zero', () => {
    const module = read('app/Http/Controllers/Admin/ModuleAccessController.php');
    const dashboard = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
    assert.match(module, /AiAllowancePolicy::amounts\(\$allowances\)/);
    assert.match(dashboard, /AiAllowancePolicy::amounts\(\$current\)/);
    assert.doesNotMatch(module, /AiAllowancePolicy::publish/);
    assert.doesNotMatch(read('resources/js/components/admin/module-access/AccessMatrix.tsx'), /type="number"/);
});
test('one membership panel saves plan policy and concurrency, and pricing is a separate advanced view', () => {
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    const editor = read('resources/js/components/admin/ai/AiPlanConfiguration.tsx');
    assert.match(page, /<AiPlanConfiguration/);
    assert.doesNotMatch(page, /<AiMonthlyCreditEditor|<AiSharedAllowanceEditor|<AiConcurrencyEditor|<summary>Advanced settings/);
    assert.match(editor, /allocation\[plan\]\[key\]/);
    assert.match(editor, /concurrency\.maximum/);
    assert.match(page, /tab === 'pricing'/);
    assert.doesNotMatch(page.slice(page.indexOf("{tab === 'plans'"), page.indexOf("{tab === 'pricing'")), /AiFeatureLimitEditor/);
    assert.match(read('resources/js/components/admin/ai/workspace-navigation.ts'), /Credit pricing & safety/);
    assert.match(read('app/Http/Controllers/Admin/AI/AiQuotaAdminController.php'), /if \(isset\(\$data\['allowances'\]\)\) \$this->writeAllowances[\s\S]*?if \(isset\(\$data\['concurrency'\]\)\) \$this->writeConcurrency/);
});
