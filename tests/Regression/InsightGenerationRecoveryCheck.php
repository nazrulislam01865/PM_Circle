<?php

require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendGeneration.php';

use App\Domain\Careers\Services\CareerTrendGeneration as Generation;

$count = 0;
function check(bool $result, string $message): void {
    global $count;
    if (! $result) throw new RuntimeException($message);
    ++$count;
    echo "PASS: $message\n";
}
$policy = ['automatic_research'=>true, 'research_retry'=>true, 'research_attempts'=>3];
check(Generation::canResearchDecision($policy,$policy,1,1,false),'One fresh-evidence pass after a no-story decision');
check(! Generation::canResearchDecision($policy,$policy,2,2,true),'No repeated automatic editorial recovery');
check(! Generation::canResearchDecision($policy,$policy,3,1,false),'Generation cap respected');
check(! Generation::canResearchDecision($policy,$policy,1,3,false),'Research cap respected');
check(! Generation::canResearchDecision($policy,array_replace($policy,['research_attempts'=>1]),1,1,false),'Pinned policy respected');
check(! Generation::canResearchDecision(array_replace($policy,['research_retry'=>false]),$policy,1,1,false),'Current disabled retries respected');
check(! Generation::canResearchDecision($policy,array_replace($policy,['automatic_research'=>false]),1,1,false),'Manual-only evidence never triggers web research');
check(! Generation::canResearchDecision($policy,array_replace($policy,['research_retry'=>false]),1,1,false),'Pinned disabled retries respected');
check(! Generation::canCorrect($policy,1,'TREND_NO_PUBLISH'),'Never blindly retry writing rejected evidence');
check(! Generation::canCorrect($policy,1,'PROVIDER_STATUS_UNKNOWN'),'Never replay an uncertain provider request');
check(Generation::canDeleteDraft('queued','provider_status_unknown',null),'Unconfirmed report can be archived');
check(Generation::canDeleteDraft('cancelled','completed',null),'No-story report can be archived');
check(Generation::canDeleteDraft('failed','failed',null),'Failed report can be archived');
check(! Generation::canDeleteDraft('queued','running',null),'Running report protected');
check(! Generation::canDeleteDraft('queued','queued',null),'Queued report protected');
check(! Generation::canDeleteDraft('queued','completed',null),'Pending automatic correction protected');
check(! Generation::canDeleteDraft('researching',null,null),'Active research protected');
check(! Generation::canDeleteDraft('research_queued',null,null),'Queued research protected');
check(! Generation::canDeleteDraft('pending_review','completed','running'),'Active cover protected');
check(! Generation::canDeleteDraft('published','completed',null),'Published report uses article deletion workflow');
$diagnostics=json_decode(Generation::diagnostics(['cause'=>'CONNECTION_TIMEOUT_OR_TRANSPORT','timeout_seconds'=>65,'http_status'=>408,'raw'=>'secret'],(object)['max_output_tokens'=>4096],'RECONCILING'),true);
check($diagnostics['cause']==='CONNECTION_TIMEOUT_OR_TRANSPORT'&&$diagnostics['timeout_seconds']===65&&$diagnostics['http_status']===408&&!isset($diagnostics['raw']),'Safe operational diagnostics retained');
$diagnostics=json_decode(Generation::diagnostics(['cause'=>'secret','http_status'=>900,'timeout_seconds'=>9999],(object)['max_output_tokens'=>4096],'RECONCILING'),true);
check($diagnostics['cause']===null&&$diagnostics['http_status']===null&&$diagnostics['timeout_seconds']===300,'Diagnostic allowlist and bounds enforced');
echo "$count checks passed\n";
