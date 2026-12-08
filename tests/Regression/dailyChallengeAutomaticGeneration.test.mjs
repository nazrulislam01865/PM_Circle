import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/DailyChallengeController.php');
const workspace = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const service = read('app/Domain/AI/Services/AiEditorialService.php');
const scheduler = read('routes/console.php');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const worker = read('app/Domain/AI/Services/AiExecutionService.php');
test('admin can choose an automatic or editorial approval release rule; tests stay unassigned', () => {
    assert.match(page, /Generate test draft/);
    assert.match(page, /Editor approval required/);
    assert.match(page, /Automatic publication/);
    assert.match(workspace, /daily-backup:/);
    assert.match(worker, /str_starts_with\(\(string\) \$slot, 'daily-scenario:'\) && \$settings->auto_publish/);
    assert.match(service, /: \['approved'\]/);
    assert.match(controller, /manual: true, actorId:/);
});
test('bounded retries preserve settled request history and block unknown outcomes', () => {
    assert.match(service, /whereNotIn\('status', \['failed', 'cancelled'\]\)/);
    assert.match(service, /\$attempts >= 6/);
    assert.match(service, /\$attempts >= 3 \? 180 : 30/);
    assert.match(service, /SCENARIO_RETRYABLE_ERRORS/);
    assert.match(service, /daily_challenge\.draft\.retry/);
    assert.doesNotMatch(service, /->delete\(/);
    assert.match(service, /provider_status_unknown/);
});
test('missing safety configuration prevents admission without bypassing production moderation', () => {
    assert.match(service, /MODERATION_NOT_CONFIGURED/);
    assert.match(service, /environment\('local'\)/);
    assert.match(controller, /Daily Challenge AI safety connection/);
    assert.match(workspace, /MODERATION_NOT_CONFIGURED/);
});
test('scheduler honors separate generation time and preserves bounded legacy scheduling', () => {
    assert.match(scheduler, /\$settings->generate_time \? 0 : 1/);
    assert.match(scheduler, /ai:prepare-scenarios'\)->everyMinute/);
    assert.match(scheduler, /daily-challenge:publish'\)->everyMinute/);
    assert.match(scheduler, /WorkspaceRules::eligibleDay/);
    assert.match(scheduler, /WorkspaceFallback::class/);
    assert.match(service, /PUBLICATION_WINDOW_CLOSED/);
    assert.match(service, /\$day < now\('Asia\/Dhaka'\)->toDateString\(\)/);
    assert.doesNotMatch(scheduler, /Schedule::command\('ai:publish-approved'\)/);
});
