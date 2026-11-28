import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchesReviewFilter } from '../../resources/js/components/exam/pmpReviewContent.ts';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const report = read('resources/css/pm-exam-simulator.css');
const review = read('resources/css/pm-pmp-review-prototype.css');
const view = read('resources/js/components/exam/PmpExamReviewView.tsx');
const rule = (css, selector) => {
    const start = css.indexOf(`${selector} {`);
    assert.notEqual(start, -1, selector);
    return css.slice(start, css.indexOf('}', start));
};

test('result report uses shared card, readable body and 44px action roles', () => {
    for (const selector of ['.pm-exam-report-card', '.pm-exam-report-summary']) {
        assert.match(rule(report, selector), /var\(--pm-guide-card-padding\)/);
        assert.match(rule(report, selector), /var\(--radius-card\)/);
    }
    assert.match(rule(report, '.pm-exam-report-outcome p'), /var\(--text-body\)/);
    assert.match(rule(report, '.pm-exam-report-domain-row'), /var\(--text-body\)/);
    assert.match(rule(report, '.pm-exam-report-actions .pm-exam-report-action'), /var\(--control-height\)/);
    assert.match(rule(report, '.pm-exam-report-actions .pm-exam-report-action'), /var\(--pm-guide-weight-control\)/);
    assert.match(rule(report, '.pm-exam-report-band.is-above-target,.pm-exam-report-status.is-above-target'), /var\(--green-soft\).*var\(--green\)/);
});

test('review cards and explanation content have the shared card geometry and type hierarchy', () => {
    for (const selector of ['.pm-exam-panel', '.pm-review-explanation', '.pm-review-correct-rationale']) {
        assert.match(rule(review, `.pm-exam-review-page ${selector}`), /var\(--radius-card\)/);
    }
    assert.match(rule(review, '.pm-exam-review-page .pm-exam-review-main'), /var\(--pm-guide-card-padding\)/);
    assert.match(rule(review, '.pm-exam-review-page .pm-exam-choice-label'), /var\(--text-body\).*var\(--line-body\)/);
    assert.match(rule(review, '.pm-exam-review-page .pm-review-tab-content h3'), /var\(--text-h3\)/);
    assert.match(rule(review, '.pm-exam-review-page .pm-review-tab-content'), /var\(--pm-guide-card-padding\)/);
});

test('review buttons and navigation meet central touch target sizes', () => {
    for (const selector of ['.pm-review-outline-button', '.pm-exam-review-page .pm-pmp-review-filter-actions button', '.pm-exam-review-page .pm-exam-review-prevnext button', '.pm-exam-review-page .pm-review-tabs button', '.pm-exam-review-page .pm-review-question-footer .pm-review-outline-button', '.pm-exam-review-page .pm-review-ai-send']) {
        assert.match(rule(review, selector), /min-height: var\(--control-height\)/);
    }
    assert.match(rule(review, '.pm-exam-review-page .pm-exam-review-prevnext button'), /min-width: var\(--control-height\)/);
});

test('empty filters offer truthful feedback and a client-side reset without changing filter semantics', () => {
    assert.match(view, /No incorrect answers/);
    assert.match(view, /Unanswered questions are listed separately/);
    assert.match(view, /No unanswered questions/);
    assert.match(view, /No flagged questions/);
    assert.match(view, /questions.length === 0/);
    assert.match(view, /questions.length > 0 && filter !== 'all'/);
    assert.match(view, /onClick=\{\(\) => selectFilter\('all'\)\}>View all questions/);
    assert.match(view, /setFilter\(next\); setPosition\(0\)/);
    assert.match(view, /aria-labelledby="pm-review-empty-title"/);
    assert.match(rule(review, '.pm-exam-review-page .pm-review-empty-state'), /justify-items: center.*gap: var\(--s3\)/);
    const q = { id: 1, correct: 'A' };
    assert.equal(matchesReviewFilter(q, { choice: null, marked: false }, 'missed'), false);
    assert.equal(matchesReviewFilter(q, { choice: null, marked: false }, 'unanswered'), true);
    assert.equal(matchesReviewFilter(q, { choice: 'B', marked: false }, 'missed'), true);
    assert.equal(matchesReviewFilter(q, { choice: 'A', marked: true }, 'flagged'), true);
    assert.equal(matchesReviewFilter(q, undefined, 'all'), true);
});
