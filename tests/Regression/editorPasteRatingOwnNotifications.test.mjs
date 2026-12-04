import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url),'utf8');
test('document paste preserves text fallback and supports actual embedded raster images',()=>{
 const editor=read('resources/js/components/admin/learning/LessonFormatField.tsx');
 const paste=read('resources/js/components/admin/learning/courseClipboard.ts');
 assert.match(paste,/getData\('text\/plain'\)/);
 assert.match(paste,/createElement\('template'\)/);
 assert.match(paste,/if \(embedded\) return parts/);
 assert.match(paste,/if \(plain.trim\(\)\) return \[plain\]/);
 assert.match(editor,/courseClipboardParts\(event.clipboardData/);
 assert.match(editor,/editor-media\/draft/);
});
test('rating anchor points to actual learner review section without losing card layout',()=>{
 assert.match(read('resources/js/components/learning/PublicCourseCatalog.tsx'),/<a href=\{`\$\{href.split\('#'\)\[0\]\}#course-reviews`\}/);
 assert.match(read('resources/js/pages/learning/CourseShow.tsx'),/getElementById\('course-reviews'\)\?\.scrollIntoView/);
 assert.match(read('resources/js/components/learning/CourseDetail.tsx'),/<DetailSection id="reviews"/);
});
test('own activity uses committed writes and shared private delivery',()=>{
 for(const [path,method] of [['app/Domain/Community/Actions/PublishPost.php','forOwnPublishedPost'],['app/Http/Controllers/Learning/DemoCourseController.php','forCourseEnrollment'],['app/Services/Learning/CourseLessonProgress.php','forLessonCompletion'],['app/Http/Controllers/Learning/CoursePracticeController.php','forCoursePracticeCompletion']]){
  assert.match(read(path),new RegExp('DB::afterCommit[^\\n]*'+method));
 }
 const notifier=read('app/Domain/Notifications/ActivityNotifier.php');
 assert.match(notifier,/insertOrIgnore/);assert.match(notifier,/\$recipientId === \$actorId/);
});
