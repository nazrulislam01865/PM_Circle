import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
test('comment cap is enforced under a row lock, not by the UI alone',()=>{
 const service=read('app/Services/Learning/ReviewComments.php');
 assert.match(service,/const LIMIT = 5/);assert.match(service,/DB::transaction/);assert.match(service,/lockForUpdate/);assert.match(service,/count\(\$comments\) >= self::LIMIT/);
 assert.match(service,/array_search\(\$data\['comment_id'\]/);assert.match(service,/if \(\$index === false\) abort\(404\)/);
 assert.match(service,/"?legacy"?/);assert.match(service,/insertOrIgnore/);
 const migration=read('database/migrations/2026_12_01_000003_add_review_comments.php');assert.match(migration,/json\('comments'\)->nullable/);
});
test('review textbox remains visible after rating and the edit and delete actions are icon-only',()=>{
 const editor=read('resources/js/components/learning/ReviewEditor.tsx');assert.match(editor,/const limit = 5/);assert.match(editor,/own\?<CompactTextCommentEntry[^>]*submitLabel="Post comment"/);assert.match(editor,/'Save review'\}/);assert.match(editor,/\{!own && <fieldset/);assert.match(editor,/aria-label="Edit comment"/);assert.match(editor,/aria-label="Delete comment"/);assert.doesNotMatch(read('resources/js/pages/learning/Lesson.tsx'),/>Rate the course</);
});
test('course ratings and text publish immediately, with optional manual hide',()=>{
 const catalog=read('app/Domain/Learning/Queries/DemoCourseCatalog.php');assert.match(catalog,/withAvg\('reviews as public_rating', 'rating'\)/);
 assert.match(read('app/Http/Controllers/Learning/CourseReviewController.php'), /'is_published' => true/);
 const details=read('app/Http/Controllers/Learning/DemoCourseController.php');assert.match(details,/reviews\(\)->where\('is_published', true\)/);
 const hero=read('resources/js/components/learning/CourseDetail.tsx');assert.match(hero,/<RatingStars rating=/);assert.doesNotMatch(hero,/\(pending\)/);const share=read('resources/js/components/learning/CourseShareAction.tsx');assert.match(share,/aria-label="Share on Facebook"/);assert.match(share,/aria-label="Share on LinkedIn"/);assert.match(share,/aria-label="Share on X"/);
});
test('only the requested lesson actions and scenario details image are aligned',()=>{
 const cards=read('resources/js/components/learning/LessonStudyCards.tsx');assert.match(cards,/pm-lesson-end[^>]*>[\s\S]*?Check answer/);assert.match(cards,/pm-lesson-end[^>]*>[\s\S]*?Mark lesson complete/);assert.match(read('resources/css/pm-course-workspace.css'),/\.pm-lesson-section \.pm-lesson-end \{ justify-self:end; \}/);
 assert.match(read('resources/css/pm-daily-challenge.css'),/\.pm-scenario-detail-article \.pm-scenario-detail-image \{[^}]*width: 100%;[^}]*object-fit: cover/);
 assert.match(read('resources/js/pages/admin/LearningCourseEditor.tsx'),/<LessonFormatField iconToolbar label="About this course"/);
});
