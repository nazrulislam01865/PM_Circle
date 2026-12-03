import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
test('four stages share a single wizard and practice brief', () => {
    const shared = read('resources/js/components/interview/InterviewFlow.tsx');
    for (const stage of ['Target role', 'Question set', 'Practice', 'Results']) assert.ok(shared.includes(stage));
    for (const page of ['Index','Practice','Results']) {
        const text = read(`resources/js/pages/interview/${page}.tsx`);
        assert.match(text, /<FlowPage/);
        assert.match(text, /<Wizard/);
        assert.match(text, /<Brief/);
    }
});
test('preview is scoped, expires, and consumes a server snapshot instead of client questions', () => {
    const controller = read('app/Http/Controllers/Interview/InterviewController.php');
    assert.match(controller, /session\(\)->put\('interview_draft'/);
    assert.match(controller, /\$draft\['user'\] !== \$request->user\(\)->id/);
    assert.match(controller, /hash_equals/);
    assert.match(controller, /\$questions = \$draft\['questions'\]/);
    assert.match(controller, /session\(\)->forget\('interview_draft'\)/);
});
test('local keyword matching is retained for the question catalog, never used for scoring', () => {
    const result = JSON.parse(execFileSync('php', ['-r', `require 'app/Domain/Interview/PracticeRubric.php'; echo json_encode(App\\Domain\\Interview\\PracticeRubric::keywords('How would you manage risks and dependencies?'));`], {encoding:'utf8'}));
    assert.ok(result.includes('risks')); assert.ok(result.includes('dependencies'));
    assert.doesNotMatch(read('app/Domain/Interview/PracticeRubric.php'), /function evaluate/);
});
test('skips are persisted and session finish uses a single aggregate', () => {
    const source = read('app/Http/Controllers/Interview/InterviewController.php');
    assert.match(source, /'status' => \$skipped \? 'skipped' : 'submitted'/);
    assert.match(source, /COUNT\(a\.score\) as scored/);
    assert.match(source, /lockForUpdate\(\)/);
    assert.match(read('resources/js/pages/interview/Practice.tsx'), /advance\(true\)/);
});
