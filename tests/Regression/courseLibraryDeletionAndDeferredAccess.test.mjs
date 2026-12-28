import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('courses navigation has both submenus; sample promotion is removed', () => {
 const layout=read('resources/js/layouts/admin/AdminLayout.tsx');
 assert.match(layout, /pm-admin-courses-toggle[\s\S]*?<span>Courses<\/span>/);
 assert.match(layout, /pm-admin-learning-submenu[\s\S]*?<span>Course library<\/span>[\s\S]*?<span>Bulk upload<\/span>/);
 const ui=read('resources/js/pages/admin/LearningCourseImport.tsx');
 assert.doesNotMatch(ui, /Try the Scrum course|Use sample workbook|Download sample/);
 assert.match(ui, /Category and membership access may be left blank during upload/);
});
test('both admin course entries share visible row actions and typed deletion', () => {
 assert.match(read('resources/js/pages/admin/LearningCourses.tsx'), /export \{ default \} from '.\/ai-courses\/Index'/);
 const ui=read('resources/js/pages/admin/ai-courses/Index.tsx');
 assert.doesNotMatch(ui, /DropdownMenuTrigger/);
 for(const label of ['Reviews','Archive','Delete course','Find courses','Clear filters','Create course by AI','Bulk import']) assert.ok(ui.includes(label));
 assert.match(ui, /<DeleteContentDialog open kind="course"/);
 const dialog=read('resources/js/components/pm/DeleteContentDialog.tsx');
 assert.match(dialog, /confirmation\.trim\(\)\.toLowerCase\(\) !== 'delete'/); assert.match(dialog, /onPaste=/);
});
test('nullable access remains private until explicit validated publication', () => {
 assert.match(read('app/Services/Learning/CourseWorkbookMapper.php'), /\$access = \$accessValue === '' \? null/);
 assert.match(read('app/Services/Learning/CourseBulkImporter.php'), /\$rules\['access_tier'\]\[0\] = 'nullable'/);
 assert.match(read('app/Http/Requests/Admin/SaveLearningCourseRequest.php'), /\$bulk && ! \$this->boolean\('finalize'\)/);
 assert.match(read('app/Http/Controllers/Admin/LearningCourseController.php'), /Choose an active membership access option/);
});
test('deletion soft-deletes, unpublishes, requires admin and confirmation, and audits', () => {
 const c=read('app/Http/Controllers/Admin/LearningCourseController.php');
 assert.match(c, /function destroy[\s\S]*?abort_unless\(\$request->user\(\)\?->is_admin/);
 assert.ok(c.includes('DELETE\\s*\\z/i')); assert.match(c, /\$locked->update\(\['is_published' => false\]\);[\s\S]*?\$locked->delete\(\)/);
 assert.match(c, /'event' => 'course_deleted'/);
 assert.match(read('app/Models/LearningCourse.php'), /use SoftDeletes;/);
 assert.match(read('routes/application.php'), /Route::delete\('\/learning\/courses\/\{course\}'/);
});

test('category and access are optional only for drafts and required before publication', () => {
 const mapper = read('app/Services/Learning/CourseWorkbookMapper.php');
 const importer = read('app/Services/Learning/CourseBulkImporter.php');
 const request = read('app/Http/Requests/Admin/SaveLearningCourseRequest.php');
 assert.match(mapper, /\$category = \$categoryValue === '' \? null/);
 assert.match(importer, /\$rules\['category'\]\[0\] = 'nullable'/);
 assert.match(request, /if \(\$bulk && ! \$this->boolean\('finalize'\)\) \{\s*\$rules\['category'\]\[0\] = 'nullable'/);
 assert.match(request, /'category' => \['required', 'string', 'max:100'/);
 assert.match(read('app/Http/Controllers/Admin/LearningCourseController.php'), /Choose an active category in the course editor before publishing/);
 assert.match(read('resources/js/pages/admin/LearningCourseEditor.tsx'), /category: course.category \?\? ''/);
 assert.match(read('database/migrations/2026_11_30_000100_allow_unassigned_course_category.php'), /string\('category', 100\)->nullable\(\)->change\(\)/);
});
