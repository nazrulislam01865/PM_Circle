<?php
// Pure effective-quota and tariff tests; no database, Laravel or provider needed.
require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/AI/Services/AiFeatureCatalog.php';
require __DIR__.'/../../app/Domain/AI/Services/AiMemberConcurrency.php';
use App\Domain\AI\Services\AiFeatureCatalog as Catalog;
use App\Domain\AI\Services\AiMemberConcurrency as Concurrency;
use App\Domain\AI\Support\AiFailure;
$enabled = true;
function config(string $key, mixed $default = null): mixed { global $enabled; return $key === 'pm-ai.shared_assistant_allowance' ? $enabled : $default; }
$count=0;
function check(bool $ok, string $label): void { global $count; if (!$ok) throw new RuntimeException($label); ++$count; echo "PASS: $label\n"; }
$legacy = (object)['feature_scope'=>'feature:pmp','max_daily'=>0,'max_cycle'=>0,'max_per_conversation'=>0,'max_concurrent'=>2,'max_cycle_tokens'=>0];
$course = (object)['feature_scope'=>'feature:ask_ai','max_concurrent'=>1];
$central = (object)['feature_scope'=>Concurrency::SCOPE,'max_concurrent'=>3];
check(Concurrency::planLimit([$legacy],3)===2,'Legacy zero reply and token fields do not restrict shared concurrency');
check(Concurrency::planLimit([$legacy,$course],3)===1,'Before first save inherit stricter legacy concurrency');
check(Concurrency::planLimit([$legacy,$course,$central],3)===3,'Central policy supersedes legacy feature concurrency');
check(Concurrency::planLimit([$central],2)===2,'Central policy cannot exceed server ceiling');
check(Concurrency::planLimit([(object)['feature_scope'=>Concurrency::SCOPE,'max_concurrent'=>0]],3)===0,'Zero concurrency pauses new requests');
check(Concurrency::planLimit([],3)===3,'Unconfigured plan uses server concurrency ceiling');
foreach (['pmp_explain','pmp_followup','lesson_ai_assistant','ask_ai'] as $code) {
    check(Catalog::usesSharedAssistantAllowance($code),'Central mode applies to '.$code);
    Catalog::assertAssistantTariff($code,2); check(true,'Approved positive tariff accepted: '.$code);
    try { Catalog::assertAssistantTariff($code,0); check(false,'Zero tariff must be rejected'); }
    catch (AiFailure $e) { check($e->safeCode==='AI_CREDIT_RATE_NOT_CONFIGURED','Zero tariff rejected before admission: '.$code); }
}
foreach (['resume_analyze','resume_rewrite','resume_extract','interview_answer_review','course_starting_point','scenario_review','scenario_comment_review'] as $code) {
    check(Catalog::requiresPositiveCredits($code), 'Central metering applies to '.$code);
    Catalog::assertAssistantTariff($code, 1); check(true, 'Positive charge accepted: '.$code);
    try { Catalog::assertAssistantTariff($code, 0); check(false, 'Zero charge must fail'); }
    catch (AiFailure $e) { check($e->safeCode === 'AI_CREDIT_RATE_NOT_CONFIGURED', 'Zero charge rejected: '.$code); }
}
Catalog::assertAssistantTariff('daily_challenge_review',0); check(!Catalog::usesSharedAssistantAllowance('daily_challenge_review'),'Free Daily Challenge unaffected');
Catalog::assertAssistantTariff('trend_draft',0); check(!Catalog::usesSharedAssistantAllowance('trend_draft'),'Staff Trend editorial unaffected');
$enabled=false;
check(Catalog::usesSharedAssistantAllowance('pmp_explain'),'Legacy configuration cannot disable central wallet mode');
try { Catalog::assertAssistantTariff('pmp_explain',0); check(false,'Zero-charge legacy mode must be rejected'); }
catch (AiFailure $e) { check($e->safeCode==='AI_CREDIT_RATE_NOT_CONFIGURED','Zero-charge legacy mode rejected'); }
echo "$count checks passed\n";
