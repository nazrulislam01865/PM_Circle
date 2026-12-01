import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memberBreadcrumbs} from '../../resources/js/components/dashboard/memberBreadcrumbs.ts';
const read = path => readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
test('enrolled lesson uses the approved compact breadcrumb with the shared navigation',()=>{
    assert.deepEqual(memberBreadcrumbs('/dashboard/learning/courses/pmp/lessons/1',{canRead:true,course:{title:'PMP Exam Preparation'}}).map(item=>item.label),['My learning','PMP Exam Preparation']);
    const page=read('resources/js/pages/learning/Lesson.tsx');
    assert.match(page,/<CourseWorkspace lesson lessonCourse=/);
    assert.match(page,/<SheetContent side="bottom"/);
    assert.match(page,/safeVideo\?\[\{id:'transcript'/);
});
test('completion and review writes retain server-side guards',()=>{
    const controller=read('app/Http/Controllers/Learning/CourseLearningController.php');
    assert.match(controller,/\$access->ensureEnrolled/);
    assert.match(controller,/count\(\$checked\) !== \$questions->count\(\)/);
    const service=read('app/Services/Learning/LessonInteractions.php');
    assert.match(service,/question_version/);
    assert.match(service,/case 'delete-review':[\s\S]*?abort\(410/);
    assert.match(read('database/migrations/2026_11_30_000002_add_lesson_workspace_interactions.php'),/unique\(\['course_id','lesson_ref','user_id'\]/);
    assert.match(service,/where\(\$identity\)->where\('id',\$data\['id'\]\)/);
});
