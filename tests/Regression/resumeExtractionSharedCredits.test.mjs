import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
test('visible extraction settings save the exact configured output limit', () => {
    const ui = read('resources/js/components/admin/ai/AssistantSettingsForm.tsx');
    const form = ui.slice(ui.indexOf('<form onSubmit={submit}'), ui.indexOf('</form>'));
    assert.match(form, /Maximum output tokens/);
    assert.match(form, /draft\[extraction.code\]\.outputLimit/);
    assert.match(ui, /expected_output_token_limit: Number\(original.outputLimit\)/);
    assert.match(read('app/Domain/AI/Services/AiFeatureRouting.php'), /'output_token_limit' => \$change\['output_token_limit'\]/);
    assert.match(read('app/Domain/AI/Services/CvExtractionService.php'), /'max_output_tokens' => \$settings->outputLimit\(\)/);
});
test('shared wallet reservation happens before any provider request and known failures release it', () => {
    const service = read('app/Domain/AI/Services/CvExtractionService.php');
    const ledger = read('app/Domain/AI/Services/AiDirectUsage.php');
    assert.match(read('app/Domain/AI/Services/ResumeExtractionSettings.php'), /where\('code', 'resume_rewrite'\)->value\('credit_tariff'\)/);
    assert.ok(service.indexOf('$ledger->begin(') < service.indexOf('Http::withToken('));
    assert.match(ledger, /AiCreditService::class\)->reserve\(\$memberId, \$id, \$hold\)/);
    assert.match(ledger, /\$errorCode === null \? ResumeCreditPricing::settle/);
    assert.match(ledger, /AiCreditService::class\)->finish\(\(int\) \$row->user_id, \$id, 0\)/);
    assert.match(service, /EXTRACTION_OUTPUT_LIMIT/);
    assert.ok(service.indexOf('$result = $validate($payload)') < service.indexOf('$ledger->settle('));
    assert.match(service, /\$error\?->safeCode/);
    assert.doesNotMatch(service, /\$estimate, 35\)/);
});
test('existing token tariff rounds actual usage and caps settlement at reserved credits', () => {
    const code = `require 'app/Domain/AI/Services/ResumeCreditPricing.php'; use App\\Domain\\AI\\Services\\ResumeCreditPricing as P; echo json_encode([P::charge(0,2), P::charge(1,2), P::charge(4000,2), P::charge(8495,2), P::settle(['input_tokens'=>2543,'output_tokens'=>5952],2,100), P::settle(['input_tokens'=>2543,'output_tokens'=>5952],2,10), P::charge(5000,0)]);`;
    const output = execFileSync('php', ['-r', code], {cwd: new URL('../../', import.meta.url), encoding: 'utf8'});
    assert.deepEqual(JSON.parse(output), [0,1,8,17,17,10,0]);
});
test('private direct requests have safe history without persisting raw output', () => {
    assert.match(read('app/Domain/AI/Services/AiDirectUsage.php'), /Crypt::encryptString\('\{\}'\)/);
    assert.match(read('app/Http/Controllers/AI/AiRequestController.php'), /if \(\$row->result_encrypted !== null\)/);
    assert.match(read('resources/js/components/profile/ResumeImportReview.tsx'), /AI credits used:/);
    assert.match(read('app/Http/Controllers/Account/ResumeAssistantController.php'), /'EXTRACTION_OUTPUT_LIMIT' =>/);
});
