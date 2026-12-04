import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
const editor=read('resources/js/pages/admin/LearningCourseEditor.tsx');
const manager=read('resources/js/components/admin/learning/LessonContentManager.tsx');
const controller=read('app/Http/Controllers/Admin/LearningCourseController.php');
const old=read('app/Http/Controllers/Admin/LearningCourseContentController.php');
test('all course sections are tabs and only active course panel mounts',()=>{
 for (const key of ['course-info','course-objectives','course-outline','course-lessons','course-provider','course-practice-settings','course-publication']) assert.ok(editor.includes(`showCourseSection('${key}')`));
 assert.match(editor,/role="tablist" aria-label="Course editing sections"/);
 assert.match(editor,/aria-selected=\{courseTab===id\}/);
 assert.match(editor,/showCourseSection\(`course-\$\{field\}`\)/);
 assert.match(editor,/courseErrorTab\(first\)/);
 assert.match(editor,/preserveState: true/);
 assert.match(editor,/preserveScroll: true/);
 assert.match(editor,/form="course-editor-submit"/);
});
test('existing lesson content is managed within the selected lesson, not a standalone page',()=>{
 assert.match(editor,/lessonContent\?\.initialLesson===lesson.uid/);
 assert.match(editor,/tab==='Knowledge check'\?'questions':tab==='Resources'\?'resources'/);
 assert.match(editor,/openLessonContent\(managerTab,lesson.uid\)/);
 assert.match(editor,/bulkReview \|\| !lesson.uid/);
 assert.match(editor,/only:\['lessonContent'\]/);
 assert.match(manager,/router\.post\(editingResourceId/);
 assert.match(manager,/router\.put\(`\$\{base\}\/questions/);
 assert.match(old,/redirect\(\)->route\('admin.learning-courses.edit'/);
 assert.ok(!existsSync(new URL('../../resources/js/pages/admin/LearningCourseContent.tsx',import.meta.url)));
});
test('lazy, lesson scoped content loading only queries the selected resource or question bank',()=>{
 assert.match(controller,/'lessonContent' => fn \(\) => \(\$request->has\('tab'\) \|\| \$request->query\('editor_section'\) === 'course-resources'\)/);
 assert.match(controller,/\$tab === 'questions' \? \$query->orderBy\('id', \$lessonFilter \? 'asc' : 'desc'\)/);
 assert.match(controller,/\$tab === 'resources' \? LearningCourseResource::query/);
 assert.match(controller,/where\('lesson_uid', \$lessonFilter\)/);
 assert.match(controller,/paginate\(15,/);
 assert.match(controller,/withQueryString\(\)/);
});
test('shared resource list serves course and lesson with the existing protected URL and no new query',()=>{
 const lesson=read('resources/js/pages/learning/Lesson.tsx');
 const detail=read('resources/js/components/learning/CourseDetail.tsx');
 const list=read('resources/js/components/learning/CourseResourceList.tsx');
 assert.match(lesson, /id:'resources' as const,label:'Resources'/);
 assert.match(lesson, /activeTab==='resources'.*<CourseResourceList/);
 assert.match(detail, /<CourseResourceList courseSlug=\{course.slug\} resources=\{resources\} canRead=\{canRead\}/);
 assert.match(list, /\/resources\/\$\{resource.id\}/);
 assert.match(list, /canRead \? <a/);
 assert.match(read('app/Http/Controllers/Learning/DemoCourseController.php'), /where\('is_published', true\)[\s\S]*?->orderBy\('section_title'\)/);
 assert.match(read('app/Http/Controllers/Learning/CourseLearningController.php'), /orWhere\('lesson_uid', \$current\['uid'\]\)/);
});

 test('course information includes all former additional fields in the shared panel',()=>{
 const panel=editor.slice(editor.indexOf("{showCourseSection('course-info')"),editor.indexOf("{showCourseSection('course-objectives')"));
 assert.doesNotMatch(editor, /course-details|Additional course details/);
 for (const field of ['audience','language','source_attribution','course_note','source_course_id']) assert.ok(panel.includes(`value.presentation.${field}`) || (field === 'language' && panel.includes('value={languageText}')));
 assert.match(editor,/const showCourseSection = \(id: CourseTab\) => !!bulkReview \|\| courseTab === id/);
 assert.match(editor,/courseTabs.find\(\(\[id\]\) => id === editorSection\)\?\.\[0\] \?\? 'course-info'/);
 assert.doesNotMatch(controller, /'course-info', 'course-details'/);
 });
