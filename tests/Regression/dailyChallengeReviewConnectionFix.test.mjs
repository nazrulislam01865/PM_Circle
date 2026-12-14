import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page=read('resources/js/pages/admin/DailyChallenge.tsx');
const controller=read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
test('private test generation restored without changing direct release',()=>{
    assert.match(page,/onClick=\{generateTest\}>\{testSubmitting\?.*Generate test drafts/);
    assert.match(page,/mode:'test',key:testKey\.current,count:1/);
    assert.match(controller,/\$mode === 'test' \? 'daily-test:'/);
    assert.match(page,/label="Release challenge"[^\n]*onClick=\{\(\)=>perform\(\x27post\x27,`[^`]*\/release`\)\}/);
    assert.doesNotMatch(page,/Release approved draft|Publish now|Generate for date/);
});
test('answer review has its own configuration and actual diagnostic',()=>{
    assert.match(page,/dailyOperation="daily_challenge_review"/);
    assert.match(page,/Save review settings/);
    const panel=read('resources/js/components/admin/ai/SettingsShared.tsx');
    assert.match(panel,/idPrefix=\{dailyOperation\?\?\(isTrend\?"trend-draft":"connection"\)\}/);
    assert.match(panel,/review \? 'daily-challenge-review'/);
    assert.match(controller,/\$tab === 'review'/);
    assert.match(controller,/\$props\['reviewConnection'\]/);
    const policy=read('app/Domain/DailyChallenge/Services/DailyChallengeSettings.php').split('function isReviewReady')[1].split('function closeExpired')[0];
    assert.doesNotMatch(policy,/editorial_enabled/);
    assert.match(policy,/configured\('daily_challenge_review'/);
});
test('failed review reason is retained and visible only in admin history',()=>{
    const job=read('app/Domain/DailyChallenge/Jobs/QueueDailyChallengeReview.php');
    const exec=read('app/Domain/AI/Services/AiExecutionService.php');
    assert.match(job,/failReview\(\$e->safeCode\)/);
    assert.match(job,/'ai_review_error_code' => \$code/);
    assert.match(exec,/'ai_review_error_code' => null/);
    assert.match(controller,/whereIn\('subject_id',\$rows->pluck\('id'\)\)/);
    assert.match(page,/Answer review history/);
    assert.match(read('app/Models/ScenarioResponse.php'),/\$hidden = \[\.\.\.self::PRIVATE_ASSESSMENT_FIELDS, 'ai_review_error_code'\]/);
    assert.match(read('app/Domain/AI/Providers/ProviderSafety.php'),/Allow irrelevant, very short, misspelled or incorrect answers unless actually unsafe/);
});
test('image denial is reported with safe endpoint metadata, not a fallback model',()=>{
    const image=read('app/Domain/AI/Services/EditorialImageConnection.php');
    const diagnostic=read('app/Domain/AI/Services/AiCredentialDiagnostic.php');
    const worker=read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
    assert.match(image,/provider_request_id/);
    assert.match(diagnostic,/EditorialImageConnection::rejection\(\$response, \$model, \$endpoint\)/);
    assert.match(worker,/EditorialImageConnection::rejection\(\$response, \$model, \$endpoint\)/);
    assert.match(read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php'),/Enable Write access to/);
    assert.doesNotMatch(image,/TOOL_MODEL|Renderer price required/);
});
