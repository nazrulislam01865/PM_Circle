import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('uncertain diagnostics no longer block a fresh budgeted review test', () => {
    const status = read('app/Domain/AI/Services/FeatureConnectionStatus.php');
    assert.match(status, /if \(\$feature === 'daily-challenge-review'\) \{[\s\S]*?\$query->whereIn\('status', \['queued', 'running'\]\);\s*\} else \{/);
    assert.match(status, /app\(AiBudgetService::class\)->reserve/);
    assert.match(status, /if \(! \$superseded &&/);
    const ui = read('resources/js/components/admin/ai/SettingsShared.tsx');
    assert.doesNotMatch(ui, /refund-unknown|unresolvedReview|reconciliationConfirmed/);
    assert.match(ui, /if \(routingBusy \|\| !operationReady/);
    assert.match(read('resources/js/components/admin/ai/ConnectionControls.tsx'), /Test incomplete · Retry available/);
    assert.match(read('app/Http/Controllers/Admin/AI/AiCreditAdminController.php'), /refreshCompleted\(\$record\)/);
});
test('assessment fields are hidden by default and exposed only to the answer author', () => {
    const model = read('app/Models/ScenarioResponse.php');
    const controller = read('app/Http/Controllers/Scenario/ScenarioController.php');
    const page = read('resources/js/pages/scenarios/Show.tsx');
    const review = read('resources/js/components/scenarios/GrowthChallengeResponse.tsx');
    assert.match(model, /PRIVATE_ASSESSMENT_FIELDS = \['ai_score', 'ai_feedback', 'ai_review_status'\]/);
    assert.match(model, /protected \$hidden = \[\.\.\.self::PRIVATE_ASSESSMENT_FIELDS, 'ai_review_error_code'\]/);
    assert.match(controller, /if \(\$canSeeFeedback && \(int\) \$response->user_id === \(int\) \$viewerId\) \{\s*\$response->makeVisible\(ScenarioResponse::PRIVATE_ASSESSMENT_FIELDS\)/);
    assert.match(controller, /\$canSeeFeedback \? 'ai_feedback' : null/);
    assert.match(controller, /header\('Cache-Control', 'private, no-store'\)/);
    assert.match(page, /<GrowthAssessment answer=\{ownAnswer\}/);
    assert.match(review, /status === 'queued'/);
    assert.match(review, /status === 'failed'/);
    assert.match(review, /answer.ai_score != null/);
});
test('review timeouts cover both safety checks and scoring within the queued job limit', () => {
    const provider = read('app/Domain/AI/Providers/OpenAiResponsesProvider.php');
    assert.match(provider, /\$safetyCall \? 15 : 35/);
    const job = read('app/Domain/AI/Jobs/ExecuteAiRequest.php');
    const timeout = Number(job.match(/DAILY_REVIEW_TIMEOUT = (\d+)/)[1]);
    assert.ok(timeout > 15 + 35 + 15);
    for (const file of ['app/Domain/AI/Services/FeatureConnectionStatus.php','app/Domain/AI/Services/AiGateway.php']) assert.match(read(file), /DAILY_REVIEW_TIMEOUT/);
    assert.match(read('routes/console.php'), /ExecuteAiRequest::timeoutFor/);
    assert.match(job, /'daily_challenge_review' => self::DAILY_REVIEW_TIMEOUT/);
    const execution = read('app/Domain/AI/Services/AiExecutionService.php');
    assert.match(execution, /'stage' => \$e->details\['stage'\]/);
    assert.match(execution, /\$this->budget->finish\(\$id, \$knownCost\)/);
});
test('guest prompt uses centralized spacing and responsive login actions', () => {
    const page = read('resources/js/pages/scenarios/Show.tsx');
    const css = read('resources/css/pm-growth-challenge.css');
    assert.match(page, /className="row gc-guest-actions"/);
    assert.match(page, /!expired && !auth.user && \(/);
    assert.match(css, /@media \(max-width: 420px\) \{\s*\.growth-ui \.gc-reader \.gc-guest-actions \{\s*align-items: stretch;\s*flex-direction: column/);
});
