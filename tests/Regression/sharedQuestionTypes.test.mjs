import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('one master-data category supplies both modules, with a legacy PMP storage adapter', () => {
    const shared = read('app/Support/Admin/QuestionTypeMasterData.php');
    assert.match(shared, /CATEGORY = 'question_type'/);
    assert.match(shared, /'course', 'pmp' => QuestionAnswers::TYPES/);
    assert.match(read('app/Support/Admin/PmpQuestionTypes.php'), /QuestionTypeMasterData::options\('pmp'\)/);
    assert.match(read('app/Support/Admin/CourseMasterData.php'), /QuestionTypeMasterData::filter/);
    assert.doesNotMatch(read('resources/js/components/admin/catalog-groups.ts'), /pmp_question_type/);
});
test('all three course answer editors use the dynamic dropdown props', () => {
    const fields = read('resources/js/components/admin/learning/QuestionAnswerFields.tsx');
    assert.doesNotMatch(fields, /questionTypeOptions/);
    assert.match(fields, /options=\{choices\}/);
    for (const file of ['LessonKnowledgeChecks', 'LessonContentManager', 'PublicPracticeEditor']) {
        assert.match(read(`resources/js/components/admin/learning/${file}.tsx`), /<QuestionAnswerFields questionTypes=/);
    }
    assert.match(read('resources/js/pages/admin/LearningCourseEditor.tsx'), /<LessonKnowledgeChecks questionTypes=\{dropdowns.question_type/);
    assert.match(read('resources/js/pages/admin/LearningCourseEditor.tsx'), /<PublicPracticeEditor questionTypes=\{dropdowns.question_type/);
});
test('new course questions and both import pathways validate active master-data choices', () => {
    for (const file of ['app/Http/Requests/Admin/SaveLearningCourseQuestionRequest.php','app/Services/Learning/CourseQuestionImporter.php','app/Services/Learning/CourseWorkbookMapper.php']) {
        assert.ok(read(file).includes("$choices['question_type']"),file);
    }
    assert.match(read('app/Http/Requests/Admin/SaveLearningCourseRequest.php'), /ActivePublicQuestionType/);
    assert.match(read('app/Http/Requests/Admin/SavePmpExamQuestionRequest.php'), /PmpQuestionTypes::values\(\$historical\)/);
});
test('migration preserves existing data and catalog removal is independent of scoring', () => {
    const migration = read('database/migrations/2026_12_10_190000_seed_shared_question_types.php');
    for (const type of ['single_choice','multiple_choice','true_false','fill_blank','numeric','open_ended']) assert.ok(migration.includes(`'${type}'`));
    assert.match(migration,/insertOrIgnore/);
    assert.doesNotMatch(migration,/->delete\(/);
    const controller = read('app/Http/Controllers/Admin/MasterDataController.php');
    assert.doesNotMatch(controller,/\$masterDataOption->value === QuestionTypeMasterData::DEFAULT/);
    assert.match(controller,/abort_unless\(\$masterDataOption->category === QuestionTypeMasterData::CATEGORY, 404\)/);
    assert.match(controller,/\$masterDataOption->delete\(\)/);
});

test('add and remove controls and dynamic initial authoring choices are wired', () => {
    const master = read('resources/js/pages/admin/MasterData.tsx');
    assert.match(master, /Add question type/);
    assert.match(master, /router.delete/);
    assert.match(master, /supportedQuestionTypes.filter/);
    assert.doesNotMatch(master, /disabled=\{sharedQuestionTypes/);
    assert.match(read('routes/web.php'), /master-data.destroy/);
    for (const name of ['LessonKnowledgeChecks', 'PublicPracticeEditor', 'LessonContentManager']) {
        const source = read(`resources/js/components/admin/learning/${name}.tsx`);
        assert.match(source, /newQuestionAnswers/);
        assert.doesNotMatch(source, /!questionTypes.some\(option=>option.value==='single_choice'\)/);
    }
});

test('PMP shows all active types without permitting unsupported scoring formats to save', () => {
    const adapter = read('app/Support/Admin/PmpQuestionTypes.php');
    const editor = read('resources/js/pages/admin/PmpQuestionBank.tsx');
    assert.match(adapter, /'can_save' => \$supported/);
    assert.match(adapter, /array_filter\(self::options\(\$historical\)/);
    assert.match(editor, /emptyQuestion\(''\)/);
    assert.match(editor, /options=\{questionTypes\}/);
    assert.match(editor, /!question \|\| busy \|\| !canSaveType/);
    assert.match(editor, /disabled=\{busy \|\| !canSaveType \|\| !classificationReady\}/);
    assert.match(editor, /PMP answer handling and scoring are not implemented/);
});
