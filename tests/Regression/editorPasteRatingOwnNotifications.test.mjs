import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url),'utf8');
test('document paste prioritizes plain text and inert HTML text before image upload',()=>{
 const paste=read('resources/js/components/admin/learning/LessonFormatField.tsx').split('onPaste=')[1].split('onDrop=')[0];
 assert.ok(paste.indexOf("getData('text/plain')")<paste.indexOf('clipboard.files'));
 assert.match(paste,/if\(text.trim\(\)\)\{remember\(\);execute\('insertText',text\);return;\}/);
 assert.match(paste,/createElement\('template'\)/);
 assert.match(paste,/void uploadImage\(image\)/);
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
