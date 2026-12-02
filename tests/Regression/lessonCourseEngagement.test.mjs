import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
test('course reviews leave the lesson tabs and appear between content and review due on desktop and mobile',()=>{
    const lesson=read('resources/js/pages/learning/Lesson.tsx');
    assert.doesNotMatch(lesson,/id:'review',label:'Course reviews'|activeTab==='review'/);
    assert.equal((lesson.match(/\['content',\.\.\.\(engagement\?\['course-review' as const\]:\[\]\),'due'\]/g)||[]).length,2);
    assert.match(lesson,/<LessonCourseEngagement/);
    assert.match(lesson,/onClick=\{openAllNotes\}[^>]*>All notes/);
});
test('lesson card reuses course-level controls and rating, not lesson discussion recommendation',()=>{
    const card=read('resources/js/components/learning/LessonCourseEngagement.tsx');
    assert.match(card,/<CourseEngagementActions/);
    assert.match(card,/<CourseRatingBreakdown/);
    assert.match(card,/<CourseReviewForm[^>]*compact/);
    assert.match(card,/demoCourseHref\(course.slug\)\}\/\$\{action\}/);
    assert.match(card,/recommended: !recommended/);
    assert.match(card,/preserveScroll: true/);
    const controller=read('app/Http/Controllers/Learning/CourseLearningController.php');
    assert.match(controller,/findPublished\(\$course, true, \$this->member\(\$request\)\?->id\)/);
    assert.match(controller,/\$ownReview = \$record->reviews\(\)->where\('user_id', \$request->user\(\)->id\)/);
    assert.match(controller,/\$saved = DB::table\('learning_demo_course_saves'\)->where\('user_id', \$request->user\(\)->id\)/);
    assert.match(controller,/'recommended' => \(bool\) \$record->viewer_recommended/);
});
test('both question banks share correct-answer styling and one explanation per answer card',()=>{
    const option=read('resources/js/components/admin/learning/QuestionOptionCard.tsx');
    assert.match(option,/correct \? ' is-correct'/);
    assert.match(option,/pm-question-correct-label">Correct answer/);
    assert.match(option,/multiple \? 'checkbox' : 'radio'/);
    assert.match(read('resources/js/components/admin/learning/QuestionAnswerFields.tsx'),/<QuestionOptionCard/);
    assert.match(read('resources/js/pages/admin/PmpQuestionBank.tsx'),/<QuestionOptionCard/);
    assert.match(read('resources/css/pm-admin.css'),/\.pm-question-option-card\.is-correct\{border-color:var\(--pm-guide-green\)\}/);
    assert.match(read('resources/css/pm-admin.css'),/\.pm-question-option-card\.is-correct \.pm-question-correct-label\{color:var\(--pm-guide-green\)\}/);
});
