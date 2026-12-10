import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/PmpQuestionBank.tsx');
const css = read('resources/css/pm-admin.css');
const request = read('app/Http/Requests/Admin/SavePmpExamQuestionRequest.php');
const importer = read('app/Services/Exam/PmpQuestionImporter.php');
const controller = read('app/Http/Controllers/Admin/PmpExamBankController.php');

test('PMP import uses one file selection path for browse and drop, with explicit progress and activation', () => {
    for (const term of ['onDrop=', 'onDragOver=', 'chooseImportFile(e.dataTransfer.files[0])', 'chooseImportFile(e.target.files?.[0]', 'selected.size === 0', 'selected.size > 5 * 1024 * 1024', 'Remove selected file', 'checked={activateAll}', 'pm-pmp-import-footer', 'onProgress:', 'onCancel:', 'onError:', 'onSuccess:']) assert.ok(editor.includes(term), term);
    assert.match(css, /\.pm-pmp-import-drop\.is-dragging/);
    assert.match(editor, /disabled=\{!file \|\| busy\}/);
});
test('add and edit share a sticky, responsive, guarded editor action bar', () => {
    assert.match(css, /#pmp-question-editor \.pm-pmp-editor-actions \{ position: sticky; bottom: env\(safe-area-inset-bottom, 0px\)/);
    assert.match(css, /#pmp-question-editor \.pm-pmp-editor-actions \{ display: grid; grid-template-columns: repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(editor, /disabled=\{busy \|\| !canSaveType \|\| !classificationReady\}/);
    assert.match(editor, /question.id \? 'Save changes' : 'Add question'/);
});
test('classification dropdowns and filters use the server catalog without initial fixed selections', () => {
    for (const field of ['domain', 'difficulty', 'approach', 'review_status']) assert.ok(editor.includes(`options={classification.${field}}`), field);
    assert.match(editor, /\.\.\.classification.status/);
    assert.match(editor, /domain: '', difficulty: ''/);
    assert.match(editor, /review_status: ''/);
    assert.match(editor, /options=\{questionTypes\}/);
    assert.match(read('resources/js/components/admin/PmpSampleQuestionSelect.tsx'), /options=\{domainOptions\}/);
    assert.doesNotMatch(editor, /const (domains|approaches|reviewStatuses) =/);
});
test('manual saves, imports and filters validate database-managed values and preserve historical selections', () => {
    for (const field of ['domain', 'difficulty', 'approach', 'review_status']) {
        assert.ok(request.includes(`Rule::in($values['${field}'])`), field);
        assert.ok(importer.includes(`Rule::in($classification['${field}'])`), field);
    }
    assert.match(controller, /PmpClassificationMasterData::options\(\(array\) \$record\)/);
    assert.match(controller, /Rule::in\(\$values\['domain'\]\)/);
    const service = read('app/Support/Admin/PmpClassificationMasterData.php');
    assert.match(service, /where\('is_active', true\)/);
    assert.match(service, /orderBy\('sort_order'\)->orderBy\('id'\)/);
    assert.match(service, /\$value\.' \(inactive\)'/);
    assert.match(service, /whereIn\('category', array_keys\(self::GROUPS\)\)/);
    assert.match(read('database/migrations/2026_12_10_200000_seed_pmp_classification_master_data.php'), /insertOrIgnore/);
});
