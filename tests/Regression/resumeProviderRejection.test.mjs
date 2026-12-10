import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');

test('provider rejection classification is specific and never returns raw provider data', () => {
    const php = `require 'app/Domain/AI/Support/ProviderHttpFailure.php'; require 'app/Domain/AI/Support/ResumeProviderRejection.php'; use App\\Domain\\AI\\Support\\ResumeProviderRejection as R; $cases = [[400,'invalid_value','max_output_tokens'],[400,'invalid_json_schema','text.format.schema'],[400,'unsupported_value','reasoning.effort'],[401,'invalid_api_key',null],[403,'missing_scope',null],[404,'model_not_found','model'],[429,'insufficient_quota',null],[429,'rate_limit_exceeded',null],[400,'content_policy_violation',null],[400,'private text','private resume content'],[500,null,null],[400,[],[]]]; echo json_encode(array_map(fn($x) => R::classify(...$x), $cases));`;
    const result = JSON.parse(execFileSync('php', ['-r', php], {cwd: root, encoding:'utf8'}));
    assert.deepEqual(result.map(r=>r.code), ['EXTRACTION_TOKEN_CONFIGURATION_REJECTED','EXTRACTION_SCHEMA_REJECTED','EXTRACTION_REASONING_REJECTED','PROVIDER_AUTH_FAILED','PROVIDER_PERMISSION_DENIED','PROVIDER_MODEL_NOT_FOUND','PROVIDER_QUOTA_EXHAUSTED','PROVIDER_RATE_LIMITED','EXTRACTION_DECLINED','PROVIDER_INVALID_REQUEST','PROVIDER_UNAVAILABLE','PROVIDER_INVALID_REQUEST']);
    assert.equal(result[9].parameter_category, null);
    assert.doesNotMatch(JSON.stringify(result), /private/);
});
test('request preserves configured token limit and limits minimal reasoning to the existing Nano capability', () => {
    const service = read('app/Domain/AI/Services/CvExtractionService.php');
    assert.match(service, /'max_output_tokens' => \$settings->outputLimit\(\)/);
    assert.match(service, /if \(str_starts_with\(\$model, 'gpt-5-nano'\)\) \{\s*\$body\['reasoning'\] = \['effort' => 'minimal'\]/);
    assert.match(service, /\$ledger->reject\(\$requestId, \$diagnostic\['code'\]\)/);
    assert.match(service, /else \$ledger->unknown\(\$requestId\)/);
    assert.match(service, /if \(in_array\(\$status, \[401,402,403,404,429\], true\)\) continue;/);
    assert.match(service, /'parameter_category' => \$diagnostic\['parameter_category'\]/);
    assert.doesNotMatch(service, /\$response->(?:body\(|json\('error\.message'\))/);
    const controller = read('app/Http/Controllers/Account/ResumeAssistantController.php');
    assert.match(controller, /'EXTRACTION_SCHEMA_REJECTED'/);
    assert.match(controller, /'PROVIDER_QUOTA_EXHAUSTED'/);
    assert.match(controller, /'reference' =>/);
});
