import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const scenario = read('resources/js/pages/scenarios/Show.tsx');
const admin = read('resources/js/pages/admin/DailyChallenge.tsx');
const adminCss = read('resources/css/pm-daily-challenge-admin.css');
const scenarioCss = read('resources/css/pm-daily-challenge.css');

test('queued review reuses the exam chat typing component and displays only the shortened message', () => {
    assert.match(scenario, /import \{ AiChatMessage \} from '@\/components\/ai\/AiChatTranscript'/);
    assert.match(scenario, /resp\.ai_review_status === 'queued' && <div className="pm-ai-review-pending">\s*<AiChatMessage role="assistant" typing\/>\s*<p>Your response is already posted; return shortly to see the score\.<\/p>/);
    assert.doesNotMatch(scenario, /AI evaluation is queued\./);
    assert.match(scenario, /resp\.ai_review_status === 'failed'/);
    assert.match(scenario, /resp\.ai_score !== null && resp\.ai_score !== undefined/);
    assert.match(scenarioCss, /\.pm-scenario-discussion \.pm-ai-review-pending \{[^}]*flex-wrap: wrap/);
});
test('pending response polling remains owner-scoped, bounded and partial', () => {
    assert.match(scenario, /const ownQueued = responses\.data\.filter\([\s\S]*?item\.user\.id === auth\?\.user\?\.id/);
    assert.match(scenario, /if \(attempts\+\+ >= 19\)/);
    assert.match(scenario, /router\.reload\(\{ only: \['responses'\] \}\)/);
    assert.match(scenario, /return \(\) => window\.clearInterval\(timer\)/);
});
test('challenge filter uses one grid cell and both actions share the second cell', () => {
    assert.match(admin, /pm-dc-list-toolbar[^\n]*<AdminChoice id="status-filter"[^\n]*<div className="pm-dc-list-actions">\{challengeList==='drafts'&&<Button[^\n]*?Generate test drafts\x27\}<\/Button>\}<Button[^\n]*?Refresh<\/Button><\/div><\/div>/);
    assert.match(adminCss, /\.pm-dc-list-actions \{grid-column:2;display:flex;align-items:center;justify-content:flex-end/);
    assert.match(adminCss, /\.pm-dc-list-actions \{grid-column:1;flex-wrap:wrap\}/);
});
