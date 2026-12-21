import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const scenario = read('resources/js/pages/scenarios/Show.tsx');
const admin = read('resources/js/pages/admin/DailyChallenge.tsx');
const adminCss = read('resources/css/pm-daily-challenge-admin.css');
const scenarioCss = read('resources/css/pm-daily-challenge.css');

const response = read('resources/js/components/scenarios/GrowthChallengeResponse.tsx');
const growthCss = read('resources/css/pm-growth-challenge.css');

test('queued review reuses the exam chat typing component and displays only the shortened message', () => {
    assert.match(response, /import \{ AiChatMessage \} from '@\/components\/ai\/AiChatTranscript'/);
    assert.match(response, /status === 'queued'[\s\S]*?<AiChatMessage role="assistant" typing/);
    assert.match(response, /Evaluation pending\. Your response was saved\./);
    assert.match(response, /status === 'failed'/);
    assert.match(response, /answer.ai_score != null/);
    assert.match(growthCss, /\.growth-ui \.gc-reader \.gc-review-pending,[\s\S]*?flex-wrap: wrap/);
});
test('pending response polling remains owner-scoped, bounded and partial', () => {
    assert.match(scenario, /if \(ownAnswer\?\.ai_review_status !== 'queued'\) return/);
    assert.match(scenario, /if \(count\+\+ >= 19\)/);
    assert.match(scenario, /router.reload\(\{ only: \['ownAnswer', 'responses'\] \}\)/);
    assert.match(scenario, /return \(\) => window.clearInterval\(id\)/);
});
test('challenge filter uses one grid cell and both actions share the second cell', () => {
    assert.match(admin, /pm-dc-list-toolbar[^\n]*<AdminChoice id="status-filter"[^\n]*<div className="pm-dc-list-actions">\{challengeList==='drafts'&&<Button[^\n]*?Generate test drafts\x27\}<\/Button>\}<Button[^\n]*?Refresh<\/Button><\/div><\/div>/);
    assert.match(adminCss, /\.pm-dc-list-actions \{grid-column:2;display:flex;align-items:center;justify-content:flex-end/);
    assert.match(adminCss, /\.pm-dc-list-actions \{grid-column:1;flex-wrap:wrap\}/);
});
