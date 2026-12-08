import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
const picker = read('resources/js/components/admin/ai/WorkspaceConnectionPicker.tsx');
const guided = read('app/Domain/AI/Services/AiGuidedConnection.php');
const form = read('resources/js/components/admin/ai/GuidedConnectionFields.tsx');
test('compatible unpriced models are visible but cannot be saved', () => {
    assert.match(controller, /'unpriced_models' => \$modelOptions\['unpriced'\]/);
    assert.match(controller, /array_diff\(\$models, \$priced\)/);
    assert.match(picker, /Price required/);
    assert.match(picker, /disabled: !data.models.includes\(value\)/);
    assert.match(picker, /canSave = .*data.models.includes\(model\)/);
    assert.match(form, /disabled: !m.price/);
});
test('explicit guided choice is applied and validated before credentials are saved', () => {
    assert.match(guided, /\$code !== 'lesson_ai_assistant' && filled\(\$data\['selected_model'\]/);
    assert.match(guided, /AiFeatureRouting::price\(\$model\)/);
    assert.match(read('resources/js/pages/admin/AiWorkspace.tsx'), /selected_model:fallbackModel/);
});
test('credential probe tests selected operation and model', () => {
    assert.match(picker, /JSON.stringify\(\{feature: operation, model\}\)/);
    assert.match(controller, /\$target = \[\$data\['feature'\], \$data\['model'\]\]/);
    assert.match(controller, /\$credentials->test\(\$id, \$request->user\(\)->id, \$access, \$target\)/);
});
