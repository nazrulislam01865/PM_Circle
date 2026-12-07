import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const brief = read('app/Domain/DailyChallenge/Services/DailyChallengeGenerationBrief.php');
const gateway = read('app/Domain/AI/Services/AiGateway.php');
const worker = read('app/Domain/AI/Services/AiExecutionService.php');
const publisher = read('app/Domain/AI/Services/AiEditorialService.php');
test('keywords use the common rotation and recent content, not a bypass', () => {
    assert.match(brief, /\[\.\.\.\$keywords, \.\.\.WorkspaceRules::topics/);
    assert.match(brief, /WorkspaceRules::recentScenarios/);
    assert.match(brief, /matchingKeywords\(\$keywords, \(array\) \$scenario\)/);
    assert.match(brief, /matchingKeywords\(\$keywords, \$assigned\)/);
    assert.match(brief, /TOPIC_COOLDOWN/);
    assert.doesNotMatch(brief, /if \(\$workspaceActive && ! \$keywords\)/);
});
test('excluded keywords are checked before automatic release', () => {
    assert.match(gateway, /Never introduce any excluded_keywords/);
    assert.match(worker, /matchingKeywords\(\$excluded, \$validated\)[\s\S]*?\$status = 'pending_review'/);
    assert.match(publisher, /recentScenarios\(\$day[\s\S]*?matchingKeywords\(\$used[\s\S]*?'pending_review'/);
    assert.match(read('resources/js/pages/admin/DailyChallenge.tsx'), /Keywords join the enabled topics in rotation/);
});
