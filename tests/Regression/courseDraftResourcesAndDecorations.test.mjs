import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inlinePieces,plainFormattedText,readingFormattingRanges,decorationStyle,decorationFromClasses} from '../../resources/js/components/learning/readingFormattingRanges.ts';
import {imageUploadGuidance} from '../../resources/js/components/pm/imageUploadGuidance.ts';
const read=p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');

test('custom decorations are escaped text with a strict CSS vocabulary and Unicode offsets',()=>{
    const spec='112233,ffffaa,0088cc,2,dashed';
    const body=`😀 [decor=${spec}][b]Important[/b][/decor] and ordinary text`;
    assert.equal(plainFormattedText(body),'😀 Important and ordinary text');
    const part=inlinePieces(body).find(p=>p.text==='Important');
    assert.ok(part.classes.includes('pm-reading-bold'));
    assert.equal(decorationFromClasses(part.classes),spec);
    const css=decorationStyle(spec);
    assert.equal(css.color,'#112233');assert.equal(css.backgroundColor,'#ffffaa');assert.equal(css.border,'2px dashed #0088cc');
    const range=readingFormattingRanges(body).find(r=>r.className===`pm-rich-decor-${spec}`);
    assert.equal(Array.from(body).slice(range.start,range.end).join(''),'Important');
    assert.equal(decorationStyle('red,url(javascript:alert(1)),none,2,solid'),undefined);
    assert.equal(decorationStyle('112233,ffffaa,0088cc,9,solid'),undefined);
    assert.equal(plainFormattedText('[decor=url(x),none,none,0,solid]text[/decor]'),'[decor=url(x),none,none,0,solid]text[/decor]');
});
test('draft resources use the same lesson-scoped private storage and transactional revision',()=>{
    const editor=read('resources/js/pages/admin/LearningCourseEditor.tsx');
    const controller=read('app/Http/Controllers/Admin/LearningCourseImportController.php');
    const service=read('app/Services/Learning/CourseDraftReview.php');
    assert.match(editor,/showTab\('Resources'\).*LessonReferenceLinks/);
    assert.match(editor,/draft_documents\[\$\{index\}\]/);
    assert.match(controller,/mimes:pdf,doc,docx,ppt,pptx,xls,xlsx/);
    assert.match(controller,/\$file->store\('learning\/course-resources\/'\.\$locked->id, 'local'\)/);
    assert.match(controller,/\$locked->resources\(\)->create\(\['lesson_uid' => \$lesson\['uid'\]/);
    assert.match(controller,/Storage::disk\('local'\)->delete\(\$storedDocuments\)/);
    assert.match(service,/draft_documents_state/);
    assert.match(controller,/fingerprint\(\$savedPayload\)/);
});
test('image upload guidance is shared and supports proportional resolutions',()=>{
    assert.match(imageUploadGuidance.courseCover,/1600 × 1000 px \(16:10\)/);
    assert.match(imageUploadGuidance.courseCover,/2:1/);
    assert.match(imageUploadGuidance.favicon,/1:1/);
    assert.match(imageUploadGuidance.flexible,/Any aspect ratio/);
    for(const file of ['resources/js/components/pm/ImageUploadField.tsx','resources/js/components/admin/HomepageFields.tsx','resources/js/components/admin/learning/CourseFileUpload.tsx']) assert.match(read(file),/imageUploadGuidance/);
});
