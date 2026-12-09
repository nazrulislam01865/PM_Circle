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
check(Generation::outputAllowance(1200,1,4096,8192)===4096,'Independent first report allowance');
check(Generation::outputAllowance(1200,2,4096,8192)===8192,'Retry increases report allowance');
check(Generation::outputAllowance(1200,6,4096,8192)===8192,'Retry remains bounded');
check(Generation::outputAllowance(12000,2,4096,8192)===12000,'Explicit higher allowance is preserved');
check(Generation::outputAllowance(1500,2,2000,3000)===3000,'Custom limits honored');
check(Generation::safetyAllowance()===1024,'Independent safety allowance');
check(Generation::safetyAllowance(2)===2048,'Safety retry allowance');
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
echo "$checks checks passed\n";
