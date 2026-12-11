<?php
// Pure effective-quota and tariff tests; no database, Laravel or provider needed.
require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/AI/Services/AiFeatureCatalog.php';
require __DIR__.'/../../app/Domain/AI/Services/AiChatQuotaService.php';
use App\Domain\AI\Services\AiFeatureCatalog as Catalog;
use App\Domain\AI\Services\AiChatQuotaService as Quota;
use App\Domain\AI\Support\AiFailure;
$enabled = true;
function config(string $key, mixed $default = null): mixed { global $enabled; return $key === 'pm-ai.shared_assistant_allowance' ? $enabled : $default; }
$count=0;
function check(bool $ok, string $label): void { global $count; if (!$ok) throw new RuntimeException($label); ++$count; echo "PASS: $label\n"; }
$policy = (object)['max_daily'=>2,'max_cycle'=>3,'max_per_conversation'=>2,'max_concurrent'=>1,'max_cycle_tokens'=>1000];
$hard = ['max_daily'=>100,'max_cycle'=>1000,'max_per_conversation'=>100,'max_concurrent'=>3,'max_cycle_tokens'=>250000];
$central = Quota::effectiveLimits($policy,null,$hard,true,true);
check($central === [...$hard,'max_concurrent'=>1], 'Positive legacy PMP plan limits yield to hard ceilings; concurrency remains');
$course = Quota::effectiveLimits($policy,null,$hard,true,false);
check($course['max_daily']===100 && $course['max_cycle']===1000 && $course['max_per_conversation']===100 && !isset($course['max_cycle_tokens']), 'Course shares wallet without PMP token allocation');
check(Quota::effectiveLimits($policy,null,$hard,false,true)===(array)$policy,'Legacy opt-out preserves stored policies');
$disabled = Quota::effectiveLimits((object)[...(array)$policy,'max_daily'=>0,'max_cycle_tokens'=>0],null,$hard,true,true);
check($disabled['max_daily']===0 && $disabled['max_cycle_tokens']===0,'Explicit zero limits are preserved');
$override = Quota::effectiveLimits($policy,(object)['max_daily'=>3,'max_cycle_tokens'=>12000,'max_concurrent'=>0],$hard,true,true);
check($override['max_daily']===3 && $override['max_cycle_tokens']===12000 && $override['max_concurrent']===0,'Explicit member override remains enforced');
$ceiling = Quota::effectiveLimits($policy,(object)['max_daily'=>9999,'max_cycle_tokens'=>999999,'max_concurrent'=>10],$hard,true,true);
check($ceiling['max_daily']===100 && $ceiling['max_cycle_tokens']===250000 && $ceiling['max_concurrent']===3,'Overrides cannot exceed platform hard ceilings');
foreach (['pmp_explain','pmp_followup','lesson_ai_assistant','ask_ai'] as $code) {
    check(Catalog::usesSharedAssistantAllowance($code),'Central mode applies to '.$code);
    Catalog::assertAssistantTariff($code,2); check(true,'Approved positive tariff accepted: '.$code);
    try { Catalog::assertAssistantTariff($code,0); check(false,'Zero tariff must be rejected'); }
    catch (AiFailure $e) { check($e->safeCode==='AI_CREDIT_RATE_NOT_CONFIGURED','Zero tariff rejected before admission: '.$code); }
}
Catalog::assertAssistantTariff('daily_challenge_review',0); check(!Catalog::usesSharedAssistantAllowance('daily_challenge_review'),'Free Daily Challenge unaffected');
Catalog::assertAssistantTariff('trend_draft',0); check(!Catalog::usesSharedAssistantAllowance('trend_draft'),'Staff Trend editorial unaffected');
$enabled=false; Catalog::assertAssistantTariff('pmp_explain',0); check(!Catalog::usesSharedAssistantAllowance('pmp_explain'),'Deliberate legacy mode supports local zero-charge tests');
echo "$count checks passed\n";
