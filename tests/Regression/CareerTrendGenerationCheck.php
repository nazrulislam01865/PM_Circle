<?php
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendGeneration.php';
use App\Domain\Careers\Services\CareerTrendGeneration as Generation;
function config($key,$default=null) { return $default; }
$checks = 0;
function check(bool $ok,string $label): void {
    global $checks;
    if (!$ok) { fwrite(STDERR,"FAIL: $label\n"); exit(1); }
    ++$checks; echo "PASS: $label\n";
}
check(Generation::outputAllowance(1200,4096,8192)===4096,'Independent first report allowance');
check(Generation::outputAllowance(1200,4096,8192,4096)===4096,'Ordinary correction does not inflate allowance');
check(Generation::outputAllowance(1200,4096,8192,4096,true)===8192,'Observed truncation increases allowance');
check(Generation::outputAllowance(1200,4096,8192,8192,true)===8192,'Retry remains bounded');
check(Generation::outputAllowance(12000,4096,8192,12000,true)===12000,'Explicit higher allowance is preserved');
check(Generation::outputAllowance(1500,2000,3000,2000,true)===3000,'Custom limits honored');
check(Generation::outputAllowance(1200,4096,8192,8192)===8192,'Retain previously expanded allowance');
check(Generation::safetyAllowance()===1024,'Independent safety allowance');
check(Generation::safetyAllowance(pinned:2048)===2048,'Pinned safety allowance is preserved');
check(Generation::safetyAllowance(pinned:99999)===4096,'Safety cap enforced');
check(in_array('OUTPUT_TRUNCATED',Generation::RETRYABLE,true),'Definitive truncation retryable');
check(in_array('TREND_SAFETY_TRUNCATED',Generation::RETRYABLE,true),'Definitive safety truncation retryable');
check(!in_array('PROVIDER_STATUS_UNKNOWN',Generation::RETRYABLE,true),'No automatic replay of ambiguous requests');
check(!in_array('CONTENT_REJECTED',Generation::RETRYABLE,true),'No automatic replay of rejected content');
check(str_contains(Generation::corrective('OUTPUT_TRUNCATED'),'entire JSON'),'Corrective prompt requires complete JSON');
$diagnostics=json_decode(Generation::diagnostics(['stage'=>'generation','reason'=>'max_output_tokens','output_tokens'=>4096,'output_limit'=>4096,'secret'=>'secret'],(object)['max_output_tokens'=>4096],'OUTPUT_TRUNCATED'),true);
check($diagnostics['stage']==='generation' && $diagnostics['output_tokens']===4096 && !isset($diagnostics['secret']),'Diagnostics retain stage and usage only');
$diagnostics=json_decode(Generation::diagnostics(['stage'=>'untrusted','reason'=>'secret'],(object)['max_output_tokens'=>4096],'INCOMPLETE_AI_RESPONSE'),true);
check($diagnostics['stage']==='validation' && $diagnostics['reason']===null,'Untrusted diagnostic values omitted');
$diagnostics=json_decode(Generation::diagnostics(['stage'=>'input','reason'=>'classifier_denied'],(object)['max_output_tokens'=>1024],'CONTENT_REJECTED'),true);
check($diagnostics['reason']==='classifier_denied','Local safety rejection origin preserved');
check(str_contains(Generation::rejectionMessage($diagnostics),'application safety classifier') && str_contains(Generation::rejectionMessage($diagnostics),'input safety screening'),'Local rejection distinguished from provider filtering');
check(str_contains(Generation::rejectionMessage(['stage'=>'generation','reason'=>'content_filter']),'AI provider safety filter'),'Provider rejection distinguished');
check(str_contains(Generation::rejectionMessage(null),'undetermined processing stage'),'Legacy rejection does not invent a cause');
$policy=['research_retry'=>true,'research_attempts'=>3];
check(Generation::canCorrect($policy,1,'TREND_QUALITY_BELOW_MINIMUM'),'First low quality candidate automatically corrected');
check(Generation::canCorrect($policy,2,'TREND_REPEATED_CONTENT'),'Second duplicate candidate automatically corrected');
check(!Generation::canCorrect($policy,3,'TREND_QUALITY_BELOW_MINIMUM'),'Correction cap enforced');
check(!Generation::canCorrect(['research_retry'=>false,'research_attempts'=>3],1,'TREND_QUALITY_BELOW_MINIMUM'),'Disabled retries honored');
check(!Generation::canCorrect($policy,1,'PROVIDER_STATUS_UNKNOWN'),'Unknown paid outcome not replayed');
check(!Generation::canCorrect($policy,1,'CONTENT_REJECTED'),'Safety refusal not replayed');
check(Generation::qualityHeld('{"score":75,"minimum":80}'),'75/80 report held');
check(!Generation::qualityHeld('{"score":80,"minimum":80}'),'Passing quality not held');
check(!Generation::qualityHeld(null),'No invented score for legacy drafts');
check(!Generation::needsMoreEvidence('{"score":75,"minimum":80,"accuracy":18,"credibility":18}'),'Writing quality alone reuses evidence');
check(Generation::needsMoreEvidence('{"score":65,"minimum":80,"accuracy":10,"credibility":18}'),'Weak evidence dimension permits bounded enrichment');
check(!Generation::needsMoreEvidence('{"score":85,"minimum":80,"accuracy":10,"credibility":18}'),'Passing report not researched again');
echo "$checks checks passed\n";
