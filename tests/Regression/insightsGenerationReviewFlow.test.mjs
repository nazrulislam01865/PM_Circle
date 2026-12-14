import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canReviewInsight, insightReviewListPath, isProviderUnconfirmed} from '../../resources/js/components/admin/career-trends/reviewState.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const workspace = read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');

test('new test generation opens the list, not an individual draft', () => {
    assert.equal(insightReviewListPath, '/admin/ai/insights?section=reports&list=review');
    for (const path of ['resources/js/pages/admin/TrendReports.tsx', 'resources/js/pages/admin/CareerTrendSettings.tsx']) {
        const source = read(path);
        assert.match(source, /router\.visit\(applicationUrl\(insightReviewListPath\)/);
        assert.doesNotMatch(source, /list=review&draft=\$\{result\.draft_id\}/);
    }
    assert.match(workspace, /if\(reviewId\)\{router\.visit\(applicationUrl\(reportList\)\);return;\}/);
    assert.doesNotMatch(workspace, /goReview\(result\.draft_id\)/);
    assert.match(workspace, /setPending\(previous => previous\?\.key === key/);
});

test('only completed reviewable content exposes review and approval', () => {
    const ready = {status:'pending_review', request_status:'completed', has_payload:true};
    assert.equal(canReviewInsight(ready), true);
    assert.equal(canReviewInsight({...ready, has_payload:false}), false);
    for (const status of ['research_queued','researching','queued','failed','cancelled','approved','published','deleted']) {
        assert.equal(canReviewInsight({...ready,status}),false,status);
    }
    for (const request_status of ['reserved','queued','running','provider_status_unknown']) {
        assert.equal(canReviewInsight({...ready,request_status}), false, request_status);
    }
    assert.match(workspace, /label=\{canReviewInsight\(row\)\?'Review & approve'/);
    assert.match(workspace, /reviewable&&<ReviewChecklist/);
    assert.match(workspace, /checks\.length!==4\|\|qualityHeld\(detailQuality\)\|\|duplicateBlocked\|\|dirty/);
    assert.match(workspace, /Approve & Publish Now/);
});

test('unconfirmed provider requests are identified and not treated as active generation', () => {
    assert.equal(isProviderUnconfirmed({status:'queued',request_status:'provider_status_unknown'}),true);
    assert.equal(isProviderUnconfirmed({status:'queued',request_status:'running'}),false);
    assert.match(workspace,/next\.data\.some\(row=>active\(row\)&&!isProviderUnconfirmed\(row\)\)\?4000:20000/);
    assert.match(workspace,/Reconcile the existing request before retrying/);
    assert.match(workspace,/row\.can_delete&&<ReportRowAction/);
    assert.match(workspace,/without settling or resending the provider request/);
});
