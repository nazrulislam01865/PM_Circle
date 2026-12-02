import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readingEditorText,readingEditorPatch} from '../../resources/js/components/admin/learning/readingEditor.ts';
import {readingFormattingRanges} from '../../resources/js/components/learning/readingFormattingRanges.ts';
const read=p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
test('existing reading headings and bodies round-trip through one editor',()=>{
    const reading_sections=[{heading:'The Scrum Guide',body:'First paragraph.'},{heading:'Worked example',body:'Second paragraph.'}];
    const body=reading_sections.map(p=>`${p.heading}\n${p.body}`).join('\n\n');
    const text=readingEditorText({reading_sections,body});
    assert.equal(text,'## The Scrum Guide\nFirst paragraph.\n\n## Worked example\nSecond paragraph.');
    const patch=readingEditorPatch(text);
    assert.equal(patch.body,body);assert.deepEqual(patch.reading_sections,reading_sections);
    assert.equal(readingEditorPatch('A single paragraph').body,'A single paragraph');
    assert.equal(readingEditorPatch('A single paragraph').reading_sections,undefined);
});
test('formatted reading offsets keep Unicode and canonical body intact',()=>{
    const body='😀 **Bold**\n### Subheading\n- Item\n*Italic*';
    const spans=readingFormattingRanges(body); const chars=Array.from(body);
    assert.equal(chars.slice(spans.find(p=>p.className==='pm-reading-bold').start,spans.find(p=>p.className==='pm-reading-bold').end).join(''),'Bold');
    assert.ok(spans.some(p=>p.className==='pm-reading-subheading'));
    assert.ok(spans.some(p=>p.className==='pm-reading-italic'));
    assert.ok(spans.some(p=>p.className==='pm-reading-bullet'));
    assert.match(read('resources/js/components/learning/LessonReading.tsx'),/readingFormattingRanges\(lesson.body\)/);
});
test('one course review workflow, without lesson review queries or writes',()=>{
    const service=read('app/Services/Learning/LessonInteractions.php');
    assert.doesNotMatch(service,/learning_lesson_reviews/);
    assert.match(service,/case 'delete-review':[\s\S]*?abort\(410/);
    assert.match(read('resources/js/components/learning/LessonCourseEngagement.tsx'),/#course-reviews/);
});
test('lesson media is uploaded with bounded files, scoped path validation and enrollment gating',()=>{
    const request=read('app/Http/Requests/Admin/SaveLearningCourseRequest.php');
    assert.match(request,/'lesson_images\.\*'.*'image'.*'max:3072'/);
    assert.match(request,/'lessons\.\*\.image_url'.*'url:https'/);
    const service=read('app/Services/Learning/LessonImages.php');
    assert.match(service,/\$path !== \$oldPath/);assert.match(service,/store\('learning\/lesson-images', 'local'\)/);
    assert.match(service,/DB::afterCommit/);
    const controller=read('app/Http/Controllers/Learning/CourseLearningController.php');
    assert.match(controller,/public function image\([\s\S]*?\$access->ensureEnrolled/);
    assert.match(controller,/unset\(\$current\['image_path'\]\)/);
    assert.match(read('resources/js/pages/learning/Lesson.tsx'),/<LessonImage[^>]+src=\{lesson.image_url\}/);
});
test('no default course images are requested and missing lesson images are not rendered',()=>{
    for(const file of ['CourseDetail','PublicCourseCatalog','CourseWorkspace','CourseCard','PublicCourseDetail'])assert.doesNotMatch(read(`resources/js/components/learning/${file}.tsx`),/course-\$\{course.thumbnail\}/);
    assert.match(read('resources/js/components/learning/LessonImage.tsx'),/if\(!src \|\| failed/);
    assert.match(read('resources/js/pages/admin/LearningCourseEditor.tsx'),/<LessonFormatField iconToolbar label="Reading content"/);
});
