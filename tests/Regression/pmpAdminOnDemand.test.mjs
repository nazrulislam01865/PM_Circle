import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const bank = read('resources/js/pages/admin/PmpQuestionBank.tsx');
const controller = read('app/Http/Controllers/Admin/PmpExamBankController.php');
const routes = read('routes/web.php');
const ai = read('resources/js/pages/admin/PmpAiSettings.tsx');

test('question list selects lightweight summaries in pages of twenty and settings skip the list', () => {
    const index = controller.slice(controller.indexOf('public function index('), controller.indexOf('public function create('));
    assert.match(index, /\$questions = null;\s*if \(\$tab === 'bank'\)/);
    assert.match(index, /paginate\(20, \[/);
    assert.match(index, /Str::limit\(\$q->prompt, 220\)/);
    for (const field of ['option_rationales', 'correct_answer_text', 'references', 'explanation']) assert.doesNotMatch(index, new RegExp(`'${field}'`));
    assert.match(bank, /<LinkedPagination links=\{questions.links\}/);
});

test('create and edit are administrator routes and load just the selected question', () => {
    assert.match(routes, /Route::middleware\(\['auth', 'pm.admin', 'verified'\]\)->prefix\('admin'\)/);
    assert.match(routes, /questions\/create', \[PmpExamBankController::class, 'create'\]/);
    assert.match(routes, /questions\/\{question\}\/edit', \[PmpExamBankController::class, 'edit'\]\)->whereNumber\('question'\)/);
    assert.match(controller, /where\('id', \$question\)->first\(\)/);
    assert.match(bank, /href=\{`\$\{pmpBankUrl\}\/\$\{item.id\}\/edit`\}/);
    assert.match(bank, /<PmpQuestionEditor key=/);
    assert.doesNotMatch(bank, /scrollIntoView/);
    assert.match(controller, /whereJsonContains\('question_ids', \$question\)/);
});

test('editor and sample picker use centralized dropdowns and aligned learning feedback', () => {
    assert.doesNotMatch(bank, /<select\b|Use semicolon-separated names/);
    assert.match(bank, /label="Question Type"[^\n]*options=\{questionTypes\}/);
    const feedback = bank.slice(bank.indexOf('Additional learning feedback'), bank.indexOf('Source references and review'));
    assert.match(feedback, /pm-pmp-feedback-grid/);
    assert.equal((feedback.match(/textarea rows=\{5\}/g) || []).length, 2);
    const sample = read('resources/js/components/admin/PmpSampleQuestionSelect.tsx');
    assert.match(sample, /<AdminChoice/);
    assert.doesNotMatch(sample, /<select\b/);
    assert.match(sample, /portalContainer=\{dialogContent\}/);
});

test('question types are a master-data category but unsafe scoring formats cannot be introduced', () => {
    const master = read('app/Support/Admin/PmpQuestionTypes.php');
    const registry = read('app/Support/Admin/HomepageMasterData.php');
    const shared = read('app/Support/Admin/QuestionTypeMasterData.php');
    const request = read('app/Http/Requests/Admin/SavePmpExamQuestionRequest.php');
    assert.match(master, /QuestionTypeMasterData::options\('pmp'\)/);
    assert.match(shared, /whereIn\('value', self::supported\(\$module\)\)/);
    assert.match(shared, /where\('is_active', true\)/);
    assert.match(registry, /QuestionTypeMasterData::CATEGORY/);
    assert.match(request, /Rule::in\(PmpQuestionTypes::values\(\$historical\)\)/);
    assert.match(read('app/Services/Exam/PmpQuestionImporter.php'), /Rule::in\(\$questionTypes\)/);
    assert.match(read('resources/js/components/admin/catalog-groups.ts'), /question_type/);
    assert.match(read('database/migrations/2026_12_10_190000_seed_shared_question_types.php'), /insertOrIgnore/);
});

test('AI settings are a route-backed tab with the shared inline connection and a simple toggle form', () => {
    const tabs = read('resources/js/components/admin/PmpManagementTabs.tsx');
    assert.match(tabs, /label:'AI settings'/);
    assert.match(ai, /<PmpManagementTabs active="ai"/);
    assert.match(ai, /<ConnectionPanel inline feature="pmp"/);
    assert.match(ai, /Enable AI question explanations/);
    assert.match(ai, /Enable follow-up tutoring/);
    assert.doesNotMatch(ai, /SettingsDisclosure|Preview exam|model:\s*features/);
    assert.match(read('app/Http/Controllers/Admin/AI/FeatureSettingsController.php'), /\$data\['features'\]\[\$code\]\['model'\] \?\? \$before->model/);
});
