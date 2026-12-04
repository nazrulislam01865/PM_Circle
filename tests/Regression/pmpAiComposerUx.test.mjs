import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const chat = read('resources/js/components/exam/PmpQuestionAiChat.tsx');
const css = read('resources/css/pm-ai-chat.css');

test('PMP composer has a visible, labelled multiline control independent of the public shell', () => {
    assert.match(chat, /<label className="sr-only" htmlFor=\{`\$\{panelId\}-message`\}>Your question/);
    assert.match(chat, /<textarea ref=\{draftInput\} id=\{`\$\{panelId\}-message`\} rows=\{2\}/);
    assert.match(css, /\.pm-exam-review-page \.pm-review-ai-composer \.pm-review-ai-textarea \{[^}]*width: 100%;[^}]*border: 1px solid var\(--control-border\)/s);
    assert.match(css, /\.pm-review-ai-composer \.pm-review-ai-textarea:focus-visible/);
});
test('quick questions fill the draft without spending credits; submit remains explicit', () => {
    assert.match(chat, /onClick=\{\(\) => \{ updateDraft\(question\); draftInput.current\?\.focus\(\); \}\}/);
    assert.match(chat, /const canSubmit = !cannotSend && \(!isFollowup \|\| draft.trim\(\).length >= 2\)/);
    assert.match(chat, /!isFollowup && !draft.trim\(\) \? 'Explain answer' : 'Send'/);
    assert.match(chat, /!event.shiftKey && !event.nativeEvent.isComposing/);
    assert.match(chat, /accepted_max_credits: settings!\.cost/);
});

test('input and submit share a responsive row and credits remain below', () => {
    assert.match(chat, /className="pm-review-ai-input-row">[\s\S]*?<textarea[\s\S]*?<button type="submit"[\s\S]*?<\/button>\s*<\/div>\s*<div className="pm-review-ai-composer-bottom">/);
    assert.match(css, /\.pm-review-ai-input-row \{[^}]*grid-template-columns: minmax\(0, 1fr\) auto/);
    assert.doesNotMatch(chat, /questionMeta|pm-review-question-meta/);
    assert.doesNotMatch(read('resources/js/components/exam/PmpSampleReview.tsx'), /pm-review-question-meta/);
    assert.doesNotMatch(read('resources/js/components/exam/PmpExamReviewView.tsx'), /'Single Select'/);
});
