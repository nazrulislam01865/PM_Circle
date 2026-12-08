import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const brief = read('app/Domain/DailyChallenge/Services/DailyChallengeGenerationBrief.php');
const guard = read('app/Domain/DailyChallenge/Services/KeywordCooldown.php');
const gateway = read('app/Domain/AI/Services/AiGateway.php');
const worker = read('app/Domain/AI/Services/AiExecutionService.php');
const publisher = read('app/Domain/AI/Services/AiEditorialService.php');
test('keywords use the common rotation and recent content, not a bypass', () => {
    assert.match(brief, /\[\.\.\.\$keywords, \.\.\.WorkspaceRules::topics/);
    assert.match(brief, /KeywordCooldown::reserved/);
    assert.match(guard, /matchingKeywords\(\$keywords, \$data\)/);
    assert.match(guard, /r\.subject_id/);
    assert.doesNotMatch(brief, /\$eligible = \$eligible \?: \$pool/);
    assert.match(brief, /TOPIC_COOLDOWN/);
    assert.doesNotMatch(brief, /if \(\$workspaceActive && ! \$keywords\)/);
});
test('excluded keywords are checked before automatic release', () => {
    assert.match(gateway, /Never introduce any excluded_keywords/);
    assert.match(worker, /matchingKeywords\(\$excluded, \$validated\)[\s\S]*?\$status = 'pending_review'/);
    assert.match(publisher, /KeywordCooldown::conflicts\(\$data, \$day/);
    assert.match(publisher, /KeywordCooldown::assertAvailable/);
    assert.match(read('resources/js/pages/admin/DailyChallenge.tsx'), /Keywords cannot repeat during cooldown/);
});
