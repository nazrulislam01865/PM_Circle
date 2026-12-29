import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const cards = read('resources/js/components/learning/LessonStudyCards.tsx');
const page = read('resources/js/pages/learning/Lesson.tsx');
const css = read('resources/css/pm-course-workspace.css');
const tokens = read('resources/css/pm-design-tokens.css');
test('cue card has permanent front and back faces and a stable rotating inner grid', () => {
    assert.match(cards, /pm-lesson-cue-side pm-lesson-cue-front/);
    assert.match(cards, /pm-lesson-cue-side pm-lesson-cue-back/);
    assert.match(css, /\.pm-lesson-cue\.is-flipped \.pm-lesson-cue-rotor \{ transform:rotateY\(180deg\)/);
    assert.match(css, /backface-visibility:hidden/);
    assert.match(css, /min-height:var\(--pm-lesson-cue-height\)/);
    assert.match(css, /prefers-reduced-motion:reduce[^\n]*transition:none/);
});
test('five-second countdown is continuous and only auto-closes after expiry without focus or hover', () => {
    assert.match(tokens, /--pm-lesson-cue-countdown-duration: 5s/);
    assert.match(css, /animation:pm-lesson-cue-drain var\(--pm-lesson-cue-countdown-duration\) linear forwards/);
    assert.match(css, /to \{ transform:scaleX\(0\)/);
    assert.match(cards, /onAnimationEnd=\{\(\) => setExpired\(true\)\}/);
    assert.match(cards, /flipped && expired && !hover && !keyboard && !saving && !disabled/);
    assert.doesNotMatch(cards, /setInterval/);
});
test('review actions are outside the face, preserve errors, and reuse centralized outlined controls', () => {
    assert.match(cards, /<\/button>\s*<div className="pm-lesson-cue-actions">\{flipped && <div className="pm-lesson-cue-answer pm-course-workspace-actions">/);
    assert.match(cards, /is-outline[^\n]*Review again/);
    assert.match(cards, /is-outline[^\n]*Got it/);
    assert.match(cards, /if \(await onResult\(result, keyboard\)\)/);
    assert.match(page, /catch\(e\)[^\n]*return false/);
});
test('guest preview is removed from both desktop and mobile without changing server authorization', () => {
    assert.doesNotMatch(page, /Guest viewer|Preview as|setPreview/);
    assert.match(page, /type Panel = 'content'\|'due';/);
    assert.equal((page.match(/\['content','due'\] as const/g) ?? []).length, 2);
    const access = read('app/Services/Learning/CourseAccess.php');
    assert.match(access, /abort_unless\(\$this->canRead/);
    assert.match(access, /learning_demo_course_enrollments/);
});
