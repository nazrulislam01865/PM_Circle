<?php
require __DIR__.'/../../app/Domain/AI/Support/AiFailureMessage.php';
use App\Domain\AI\Support\AiFailureMessage;
$catalogue = json_decode(file_get_contents(__DIR__.'/../../resources/js/lib/ai-failure-messages.json'), true, 512, JSON_THROW_ON_ERROR);
$count = 0;
function check(bool $condition): void { global $count; if (! $condition) throw new RuntimeException('Assertion failed at check '.($count+1)); $count++; }
foreach ($catalogue['messages'] as $code => $message) {
    check(AiFailureMessage::describe($code) === $message);
    check(! str_contains($message, $code));
}
$combined = AiFailureMessage::describe('INVALID_TAGS:GENERATION_RETRY_EXHAUSTED', '{"stage":"validation","issues":["INVALID_TAGS","INVALID_ASSESSMENT_CRITERIA","RAW_SECRET"],"stop":"GENERATION_RETRY_EXHAUSTED"}');
check(str_contains($combined, 'Content validation'));
check(str_contains($combined, 'approved list'));
check(str_contains($combined, '10 points'));
check(str_contains($combined, 'correction limit'));
check(! str_contains($combined, 'RAW_SECRET'));
check(substr_count($combined, 'approved list') === 1);
check(AiFailureMessage::describe('RAW_SECRET','bad json') === $catalogue['messages']['UNKNOWN_CAUSE']);
check(AiFailureMessage::describe(null,'{"issues":{"a":["bad"]},"stage":[],"stop":{}}') === $catalogue['messages']['UNKNOWN_CAUSE']);
check(str_contains(AiFailureMessage::notification('daily_challenge_failed', 'Draft #9 failed after 2 attempt(s): INVALID_TAGS · validation'), 'approved list'));
check(! str_contains(AiFailureMessage::notification('ai_health', 'Daily Challenge requires attention: PROVIDER_RATE_LIMITED'), 'PROVIDER_RATE_LIMITED'));
check(AiFailureMessage::notification('comment', 'INVALID_TAGS') === 'INVALID_TAGS');
echo "$count assertions passed\n";
