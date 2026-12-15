import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/AiWorkspace.tsx');
const picker = read('resources/js/components/admin/ai/EditorialImageConnectionPicker.tsx');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
const credentials = read('app/Domain/AI/Services/AiWorkspaceCredentials.php');
const css = read('resources/css/pm-ai-workspace.css');

test('saved OpenAI credentials offer explicit image setup without replacing the text default', () => {
    assert.match(page, /canUseImageConnection.*row\.source === 'registry'.*\[imageSlot, 'api_key', 'daily_challenge_api_key'\]/);
    assert.match(page, /href=\{applicationUrl\(`\$\{imageSetupHref\}&image_key=\$\{row.id\}`\)\}/);
    assert.match(page, /!dedicatedImage&&testButton\(row\)/);
    assert.match(page, /!dedicatedImage&&row.enabled/);
    assert.match(page, /This activation tests the text-generation route, not the image endpoint/);
    assert.match(credentials, /OpenAI denied the text-generation test \(POST \/v1\/responses\)/);
    assert.match(credentials, /throw ValidationException::withMessages\(\['credential' => \$message\]\)/);
});
test('image setup preselects only credentials in the authorized server list and still tests before saving', () => {
    assert.match(controller, /\$target === EditorialImageConnection::SLOT.*\$data\['initialImageKey'\] = \$imageKey/);
    assert.match(picker, /next.credentials.find\(k=>String\(k.id\)===preferredCredentialId\)/);
    assert.match(picker, /preferred \? String\(preferred.id\) : next.credential_id/);
    assert.match(controller, /\$credentials->probe\(EditorialImageConnection::SLOT/);
    assert.match(controller, /abort_unless\(\$code === 'OPERATION_VERIFIED'/);
});
test('new credentials created from image setup retain the dedicated image route', () => {
    assert.match(page, /initialSlot===imageSlot\s*\? providerOptions.find/);
    assert.match(page, /initialSlot===imageSlot\?providerOptions.filter\(p=>p.adapter==='openai'\)/);
    assert.match(page, /initialSlot!==imageSlot\|\|k.slot===imageSlot/);
});
test('saved credential diagnostics wrap within a dedicated table and actions stay in their column', () => {
    assert.match(page, /className="pm-ai-workspace-credential-table"/);
    assert.match(page, /className="pm-ai-credential-status"/);
    assert.match(css, /\.pm-ai-workspace-credential-table table\{[^}]*table-layout:fixed/);
    assert.match(css, /\.pm-ai-workspace-credential-table \.pm-ai-workspace-pill\{[^}]*white-space:normal;overflow-wrap:anywhere/);
    assert.match(css, /\.pm-ai-workspace-credential-table td \.pm-ai-credential-actions\{[^}]*min-width:0;flex-wrap:wrap/);
});

test('new image credentials have a dedicated entry point and are preselected after saving', () => {
    const guided = read('resources/js/components/admin/ai/GuidedConnectionFields.tsx');
    assert.match(guided, /Connect image service/);
    assert.match(guided, /\(text & review\)/);
    assert.match(page, /fields\.slot===imageSlot \? payload\.credential_id/);
    assert.match(page, /router\.visit\(applicationUrl\(`\$\{imageSetupHref\}&image_key=\$\{newImageKey\}`\)\)/);
    assert.match(controller, /'credential_id' => \(string\) \$savedId/);
});
test('legacy image-only keys never use generic text checks and can move only after successful image verification', () => {
    assert.match(credentials, /guardLegacyImageOnly\(\$row\)/);
    assert.match(credentials, /public function assertCanMoveToImage/);
    assert.match(credentials, /\$this->hasTextAssignment\(\(int\) \$row->id\)/);
    assert.match(picker, /move_to_image:moveToImage/);
    assert.match(controller, /if \(\$move\) \$credentials->assertCanMoveToImage\(\$key\)/);
    assert.ok(controller.indexOf("abort_unless($code === 'OPERATION_VERIFIED',422,") < controller.indexOf('$credentials->assertCanMoveToImage($fresh)'));
    assert.match(controller, /'slot' => EditorialImageConnection::SLOT, 'pool_label' => 'Editorial cover images', 'revision' => \$fresh->revision \+ 1, 'health_code' => 'OPERATION_VERIFIED'/);
    assert.match(page, /!k\.legacy_image_only/);
});
test('generic activation cannot bypass exact image model and size test', () => {
    assert.match(credentials, /abort_if\(\$slot === EditorialImageConnection::SLOT && \$id !== null/);
    assert.match(credentials, /abort_if\(\$slot === EditorialImageConnection::SLOT, 422/);
    assert.match(controller, /\$data\['model'\],\$data\['size'\]/);
});
