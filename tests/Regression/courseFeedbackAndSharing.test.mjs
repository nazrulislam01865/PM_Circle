import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
test('course-only review surface uses the shared editor, reset only on success and delete only their own review',()=>{
 const editor=read('resources/js/components/learning/ReviewEditor.tsx');
 assert.match(editor,/if\(await save\(\{operation:'add'[\s\S]*?\)\)\{setBody\(''\)/);
 assert.match(editor,/setEditing\(comment.id\);setEditBody\(comment.body\)/);
 assert.match(editor,/Delete your rating/);
 assert.match(read('resources/js/components/learning/CourseDetail.tsx'),/<ReviewEditor title="Rate this course"/);
 assert.doesNotMatch(read('resources/js/components/learning/LessonCommunityPanels.tsx'),/<ReviewEditor/);
 assert.match(read('resources/js/components/learning/LessonCourseEngagement.tsx'),/#course-reviews/);
 assert.match(read('app/Http/Controllers/Learning/CourseReviewController.php'),/reviews\(\)->where\('user_id', \$request->user\(\)->id\)->delete\(\)/);
 assert.match(read('app/Services/Learning/LessonInteractions.php'),/case 'delete-review':[\s\S]*?abort\(410/);
});
test('practice answers are server-only and assessment is lazy, queued, and isolated',()=>{
 const controller=read('app/Http/Controllers/Learning/CourseLearningController.php');
 assert.match(controller,/'practice_scenario' => ! empty\(\$current\['practice_scenario'\]\['question'\]\)[\s\S]*?\? \['question' => \$current\['practice_scenario'\]\['question'\]\] : null/);
 const assistant=read('resources/js/components/learning/LessonAiAssistant.tsx');
 assert.match(assistant,/if \(!activated\) return/);assert.match(assistant,/onFocus=\{\(\)=>setActivated\(true\)\}/);
 assert.match(assistant,/Submit answer for AI feedback/);assert.match(assistant,/practice_review/);
 const context=read('app/Domain/AI/Services/LessonAiContext.php');assert.match(context,/'lprac:'/);assert.match(context,/\$limits\['history'\] = 0/);
 assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/Practice answer assessment/);
});
