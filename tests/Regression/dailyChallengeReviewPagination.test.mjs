import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const css = read('resources/css/pm-daily-challenge-admin.css');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const editorial = read('app/Domain/AI/Services/AiEditorialService.php');
test('challenge lists use server numbered pagination and the shared pagination component', () => {
    assert.match(controller, /paginate\(10, \['ai_editorial_drafts\.id'.*?'draft_page', \$reviewId !== null \? 1 : null\)/);
    assert.match(controller, /paginate\(10, \['id','title','focus'.*?'published_page'\)/);
    assert.match(page, /<LinkedPagination links=\{page.links\}/);
    assert.match(page, /<ChallengeTable page=\{props.drafts\} name=\{challengeList==='failed'\?'Failed challenges':'Drafts'\}/);
    assert.match(page, /<ChallengeTable page=\{props.published\} name="Published challenges"/);
});
test('review page keeps approval in a sticky footer and manual dialogs retain their shell', () => {
    assert.match(page, /useEffect\(\(\)=>\{if\(dialogOpen&&dialog.current&&!dialog.current.open\)/);
    assert.match(page, /pm-dc-dialog-body.*ref=\{dialogBody\}/);
    assert.match(page, /pm-insight-sticky-actions pm-dc-actions pm-dc-actions-end/);
    assert.match(page, /reviewRow&&<DailyDraftReview/);
    assert.match(css, /\.pm-dc-main > \.pm-dc-editor\[open\] \{display:flex;flex-direction:column/);
    assert.match(css, /\.pm-dc-editor > \.pm-dc-dialog-body \{[^}]*overflow:auto/);
    assert.match(css, /\.pm-dc-heading-actions \{display:flex;align-items:flex-end/);
});
test('test approval stays private until an explicit, validated release', () => {
    assert.match(page, /const saveDraft=\(\)=>perform\('put',[^\n]*approve:true/);
    assert.match(page, /label="Release challenge"[^\n]*onClick=\{\(\)=>perform\(\x27post\x27,`[^`]*\/release`\)\}/);
    assert.match(controller, /allowPrivateTestReview: true/);
    assert.match(editorial, /bool \$allowPrivateTestReview = false/);
    assert.match(editorial, /str_starts_with\(\$draft->slot_key, 'daily-test:'\) && ! \$allowPrivateTestReview/);
    assert.match(controller, /\$isTest = str_starts_with\(\$row->slot_key, 'daily-test:'\)/);
    assert.match(controller, /KeywordCooldown::assertAvailable\(\$content, \$date, \$rules, \$draft\)/);
    assert.match(controller, /\$editorial->publishAutomatedScenario\(\$draft, \$request->user\(\)->id\)/);
    assert.match(editorial, /str_starts_with\(\$draft->slot_key, 'daily-test:'\)\) throw new AiFailure\('DRAFT_NOT_SCHEDULED'/);
    assert.match(editorial, /! str_starts_with\(\$draft->slot_key, 'daily-scenario:'\)/);
});
