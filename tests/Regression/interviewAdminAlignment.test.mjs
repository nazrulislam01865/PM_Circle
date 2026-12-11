import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const catalog = read('resources/js/pages/admin/InterviewCatalog.tsx');
const settings = read('resources/js/components/admin/InterviewPracticeSettings.tsx');
const css = read('resources/css/pm-interview-admin.css');
const assistant = read('resources/js/components/admin/ai/AssistantSettingsForm.tsx');

test('difficulty values and displayed labels use central master data, not an inline array', () => {
    assert.match(catalog, /item.group === 'difficulty' && \(item.is_active \|\| item.key === form.difficulty\)/);
    assert.match(catalog, /labelFor\('difficulty', item.difficulty\)/);
    assert.doesNotMatch(catalog, /\['Easy', 'Medium', 'Hard'\]/);
    assert.match(read('app/Support/Admin/InterviewMasterData.php'), /'interview_difficulty' =>/);
    assert.match(read('app/Http/Requests/Admin/SaveInterviewQuestionRequest.php'), /Rule::exists\('master_data_options', 'value'\)->where\('category', 'interview_difficulty'\)/);
    assert.match(read('database/migrations/2026_12_11_160000_seed_interview_difficulty_master_data.php'), /insertOrIgnore/);
});
test('shared alignment uses the same label metrics and control height for dropdowns and inputs', () => {
    assert.match(css, /:is\(span:first-child,label\)\{font:var\(--semibold\) var\(--text-ui\)\/var\(--line-ui\)/);
    assert.match(css, /\.pm-admin-choice-trigger\)\{height:var\(--control-height\);min-height:var\(--control-height\)/);
    assert.match(css, /@media\(max-width:45rem\).*grid-template-columns:minmax\(0,1fr\)/);
});
test('all editing forms have one sticky action footer and AI footer is outside the overflow panel', () => {
    assert.equal((catalog.match(/<footer className="pm-interview-sticky-actions"/g) ?? []).length, 2);
    assert.match(settings, /pm-interview-config-actions pm-interview-sticky-actions/);
    assert.match(assistant, /<\/Panel>\s*\{centralControls && interviewActions\}/);
    assert.match(css, /position:sticky;bottom:env\(safe-area-inset-bottom,0px\);z-index:var\(--pm-guide-sticky-action-layer\)/);
});
test('practice configuration is one panel and all role values use the existing master data options', () => {
    assert.equal((settings.match(/className="pm-admin-panel/g) ?? []).length, 1);
    assert.equal((settings.match(/className="pm-interview-practice-section"/g) ?? []).length, 3);
    assert.match(settings, /options=\{roles\}/);
    assert.match(catalog, /roles=\{options.filter\(item => item.group === 'role'\)/);
});
