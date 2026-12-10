import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const controller = read('app/Http/Controllers/Exam/PmpExamController.php');
const route = read('routes/web.php');
const hook = read('resources/js/components/exam/useExamQuestionBatch.ts');
const take = read('resources/js/pages/exam/Take.tsx');
const view = read('resources/js/components/exam/PmpExamTakingView.tsx');
const review = read('resources/js/components/exam/PmpExamReviewView.tsx');
const result = read('resources/js/pages/exam/Result.tsx');

test('initial exam sends IDs and only first bounded question batch; active query omits answer data', () => {
    assert.match(controller, /QUESTION_BATCH_SIZE = 20/);
    assert.match(controller, /'questionIds' => \$this->questionIds\(\$record\)/);
    assert.match(controller, /'questions' => \$this->questions\(\$record, false, 0\)/);
    assert.match(controller, /array_slice\(\$this->questionIds\(\$record\), \$start, self::QUESTION_BATCH_SIZE\)/);
    assert.match(controller, /\$columns = \['id', 'domain', 'difficulty', 'prompt', 'options'\];\s*if \(\$includeAnswers\)/);
    assert.match(controller, /whereIn\('id', \$ids\)->get\(\$columns\)/);
});
test('batch request checks membership, ownership, state, alignment and bounds', () => {
    const method = controller.slice(controller.indexOf('public function questionBatch'), controller.indexOf('public function answer('));
    for (const check of ['authorizeMember', 'ownedAttempt', "'completed'", "'in_progress'", 'isFuture()', 'QUESTION_BATCH_SIZE', '422', 'private, no-store']) assert.ok(method.includes(check), check);
    assert.match(route, /question-batch.*throttle:pmp-exam-question-batch/);
});
test('on-demand fetch only for missing block, validates order, aborts stale requests and bounds memory', () => {
    assert.match(hook, /MAX_CACHED_BATCHES = 2/);
    assert.match(hook, /Math.floor\(index \/ batchSize\) \* batchSize/);
    assert.match(hook, /if \(attemptId === undefined \|\| start < 0 \|\| cached\) return/);
    assert.match(hook, /ids.slice\(start, start \+ batchSize\)/);
    assert.match(hook, /q.id !== expected\[i\]/);
    assert.match(hook, /return \(\) => controller.abort\(\)/);
    assert.match(hook, /while \(batches.size > MAX_CACHED_BATCHES\)/);
    const startOf = new Function('index', 'batchSize', 'return Math.floor(index / batchSize) * batchSize');
    for (const [index, start] of [[0,0],[19,0],[20,20],[48,40],[99,80],[179,160]]) assert.equal(startOf(index,20), start);
});
test('navigator and finishing remain based on all issued IDs, not loaded question bodies', () => {
    assert.match(take, /questionIds.map\(id => \(\{ id \}\)\)/);
    assert.match(take, /useExamQuestionBatch\(attempt.id, questionIds, index, questionBatchSize, 'take', initialQuestions\)/);
    assert.match(take, /total=\{questions.length\}/);
    assert.match(take, /Promise.allSettled\(\[\.\.\.pending.current.values\(\)\]\)/);
    assert.match(view, /<ExamQuestionLoading/);
    assert.match(view, /<PmpExamNavigator questions=\{questions\}/);
});
test('completed review loads only lightweight filter index and requested details', () => {
    assert.match(controller, /'questionIndex' => \$this->reviewIndex\(\$record\)/);
    assert.doesNotMatch(controller, /'questions' => \$this->questions\(\$record, true\)/);
    assert.match(review, /if \(filter === 'missed'\) return item.missed/);
    assert.match(review, /useExamQuestionBatch\(remote\?\.attemptId/);
});
test('result and review rely on shared member breadcrumbs; selected texts removed', () => {
    assert.doesNotMatch(result, /Attempt \$\{|<nav[^>]*Breadcrumb/);
    assert.doesNotMatch(read('resources/js/pages/exam/Review.tsx'), /<nav[^>]*Breadcrumb/);
    assert.doesNotMatch(read('resources/js/components/exam/PmpExamResultReport.tsx'), /PMwaypoint practice results are for preparation only/);
    assert.match(read('resources/js/components/exam/ExamShared.tsx'), /<MemberDashboardLayout/);
});
