import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('resources/css/pm-mobile-card-actions.css');
test('phone card action and slide rules are centralized and use the existing tokens', () => {
    assert.match(read('resources/css/app.css'), /@import '\.\/pm-mobile-card-actions\.css';/);
    assert.match(css, /@media \(max-width: 42rem\)/);
    assert.match(css, /\.pm-v2-hero-tab \{[\s\S]*?overflow-wrap: normal; word-break: normal/);
    for (const selector of ['.pm-v2-card-content', '.pm-sim-card-copy', '.pm-explore-feature-body', '.pm-purchase-aside', '.pm-sim-reviews', '.pm-learn-v3-course-body']) assert.ok(css.includes(selector));
    assert.match(css, /width: 100%; max-width: 100%; min-width: 0;/);
    assert.match(css, /min-height: var\(--control-touch\)/);
});
test('shared comment composer keeps member submissions and guest join action', () => {
    const composer = read('resources/js/components/community/CommentComposer.tsx');
    const inline = read('resources/js/components/community/InlinePostComments.tsx');
    assert.match(composer, /data-interactive=\{canInteract\}/);
    assert.match(composer, /submission_key/);
    assert.match(inline, /!canInteract && <button[^>]*className="pm-button pm-comment-guest-action"/);
    assert.match(css, /\.pm-inline-comments \.pm-comment-compose\[data-interactive='false'\] \{ display: none; \}/);
    const thread = read('resources/css/pm-comment-thread.css');
    assert.match(thread, /\.pm-comment-compose-input-row \{\s*display: flex; flex-wrap: wrap;/);
    assert.doesNotMatch(css, /\.pm-comment-submit\s*\{[^}]*width:\s*100%/);
    assert.doesNotMatch(css, /\.pm-comment-compose > \.pm-avatar\s*\{\s*display:\s*none/);
});
test('sample and paid exam share the labelled responsive header without changing callbacks', () => {
    const exam = read('resources/js/components/exam/PmpExamTakingView.tsx');
    for (const name of ['pm-exam-time-status', 'pm-exam-question-status', 'pm-exam-mark-action']) assert.ok(exam.includes(name) && css.includes(name));
    assert.match(exam, /onClick=\{onFinish\}/);
    assert.match(exam, /aria-pressed=\{selected.marked\}/);
    assert.match(exam, /role="timer"/);
});
