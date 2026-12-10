import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumeReviewMessage, resumeReviewPending, resumeReviewSections } from '../../resources/js/components/profile/resumeReviewPresentation.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url),'utf8');

test('review presentation has meaningful error messages, ordered labels and pending statuses', () => {
    assert.equal(resumeReviewPending('queued'),true);
    assert.equal(resumeReviewPending('running'),true);
    assert.equal(resumeReviewPending('provider_status_unknown'),true);
    assert.equal(resumeReviewPending('failed'),false);
    assert.equal(resumeReviewPending('completed'),false);
    assert.match(resumeReviewMessage('CONTENT_REJECTED'), /safety check/);
    assert.match(resumeReviewMessage('OUTPUT_TRUNCATED'), /incomplete/);
    assert.match(resumeReviewMessage('RECONCILING'), /still being checked/);
    assert.deepEqual(resumeReviewSections({improvements:['Make dates clear',''], strengths:['Relevant experience'],role_alignment:'Software development',disclaimer:'Verify details'}).map(x=>x.title),['Strengths','Areas to improve','Role alignment','Important note']);
    assert.deepEqual(resumeReviewSections({strengths:[]}),[]);
});
test('polling preserves request identity, refreshes intermediate states and reconnects without submitting again', () => {
    const ui=read('resources/js/components/profile/ResumeAiReview.tsx');
    assert.match(ui,/data.request_id !== receipt.request_id/);
    assert.match(ui,/setReceipt\(data\); setError\(''\); failures = 0/);
    assert.match(ui,/\+\+failures >= 5/);
    assert.match(ui,/controller.abort\(\); clearTimeout\(timer\)/);
    assert.match(ui,/const check = \(\) => .*setPollCycle/);
    assert.match(ui,/reviewRequestKey \?\? localRequestKey/);
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    assert.match(page,/initialReceipt=\{reviewReceipt\} onReceiptChange=\{setReviewReceipt\}/);
});
test('analysis uses its scoped modal and structured context while keeping shared safety and billing', () => {
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const css=read('resources/css/pm-resume-assistant.css');
    const provider=read('app/Domain/AI/Providers/OpenAiResponsesProvider.php');
    const execution=read('app/Domain/AI/Services/AiExecutionService.php');
    assert.match(page,/overlayClassName="pm-resume-analysis-overlay"/);
    assert.match(page,/resumeAnalysisContext\(data,cv/);
    assert.match(css,/\.pm-resume-analysis-overlay[^}]*opacity:1; animation:none/);
    assert.match(css,/\.pm-resume-analysis-body[^}]*overflow:auto/);
    assert.match(provider,/ProviderSafety::resumeScreeningInput/);
    assert.match(provider,/ProviderSafety::class\)->run/);
    assert.match(execution,/now\(\)->toDateString\(\)/);
    assert.match(execution,/Resume AI review failed/);
    assert.match(execution,/\$this->credits->finish\(\$row->user_id, \$id, 0\)/);
});
