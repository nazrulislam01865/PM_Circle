import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('existing course reviews are published, while admin hides survive edits', () => {
    assert.match(read('database/migrations/2026_12_01_000004_publish_existing_course_reviews.php'), /where\('is_published', false\)->update\(\['is_published' => true\]\)/);
    assert.match(read('app/Services/Learning/ReviewComments.php'), /unset\(\$publication\['is_published'\]\)/);
    assert.doesNotMatch(read('resources/js/components/learning/CourseDetail.tsx'), /after moderation/);
});
test('rating histogram counts all ratings, written list excludes blank bodies, and only initials are public', () => {
    const controller = read('app/Http/Controllers/Learning/DemoCourseController.php');
    assert.match(controller, /groupBy\('rating'\)->pluck\('total', 'rating'\)/);
    assert.match(controller, /where\('body', '<>', ''\)/);
    assert.match(controller, /join\('users'/);
    assert.match(controller, /'initials' => \$initials/);
    assert.match(controller, /'reviewedOn' => \$review->created_at/);
    assert.match(controller, /limit\(11\)/);
    assert.match(controller, /take\(10\)/);
});
test('review prototype has a dynamic histogram and reviewer cards with date and five stars', () => {
    const component = read('resources/js/components/learning/CourseLearnerReviews.tsx');
    assert.match(component, /\[5, 4, 3, 2, 1\]/);
    assert.match(component, /count \/ total \* 100/);
    assert.match(component, /\[1, 2, 3, 4, 5\]/);
    assert.match(component, /review.initials/);
    assert.match(component, /review.reviewedOn/);
    assert.match(component, /review.body/);
    assert.doesNotMatch(component, /dangerouslySetInnerHTML/);
    const css = read('resources/css/pm-learning-course-detail.css');
    assert.match(css, /pm-course-reviews-layout \{ display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(0, 2fr\)/);
    assert.match(css, /@container \(max-width: 36rem\)/);
});
test('lesson notes and course-wide notes have distinct entry points', () => {
    const lesson = read('resources/js/pages/learning/Lesson.tsx');
    const panels = read('resources/js/components/learning/LessonCommunityPanels.tsx');
    assert.match(lesson, /id:'notes',label:'My notes'/);
    assert.match(panels, /id="lesson-notes">My notes<\/h2>/);
    assert.match(lesson, /content:\(\)=>[^\n]*<button className="pm-lesson-link"[^>]*onClick=\{openAllNotes\}[^>]*>All notes<\/button>/);
    assert.match(lesson, /<Dialog open=\{panel==='all-notes'\}/);
    assert.match(lesson, /<Sheet open=\{panel!==null&&panel!=='all-notes'\}/);
    assert.match(lesson, /<SheetContent side="bottom"/);
    assert.doesNotMatch(lesson, /pm-course-all-notes-sheet/);
    assert.match(lesson, /onCloseAutoFocus=\{event=>\{event.preventDefault\(\);notesReturnFocus.current\?\.focus/);
    const css = read('resources/css/pm-course-workspace.css');
    assert.match(css, /pm-course-all-notes-dialog\[data-slot="dialog-content"\]/);
    assert.match(css, /\.pm-course-all-notes \{[^}]*overflow-y:auto/);
    assert.match(css, /blockquote\.is-highlight/);
});
