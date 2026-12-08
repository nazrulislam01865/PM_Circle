import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
const connection = read('app/Domain/AI/Services/EditorialImageConnection.php');
test('database and request validation scope uniqueness by model and capability', () => {
    const migration = read('database/migrations/2026_12_09_000003_allow_multiple_ai_model_capabilities.php');
    assert.match(migration, /unique\(\['code', 'capability'\]/);
    assert.match(migration, /dropUnique\('ai_workspace_models_code_unique'\)/);
    assert.match(migration, /havingRaw\('COUNT\(\*\) > 1'\)/);
    assert.match(controller, /Rule::unique\('ai_workspace_models','code'\)->where\('capability', \$cap\)/);
    assert.match(controller, /UniqueConstraintViolationException/);
});
test('model list retains both capabilities and image-only entries cannot enter text routing', () => {
    assert.match(controller, /keyBy\(fn \(\$row\) => \$row->code\.'\|'\.\$row->capability\)/);
    assert.match(controller, /'daily_challenge_compatible' => \$text && \$enabled/);
    assert.match(read('app/Domain/AI/Services/AiRuntimeSettings.php'), /! EditorialImageConnection::directIdentifier\(\$model\)/);
    assert.match(connection, /where\('capability', 'Image generation'\)/);
});
test('image diagnostic and production job share protocol and cost accounting', () => {
    for (const path of ['app/Domain/AI/Services/AiCredentialDiagnostic.php','app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php']) {
        const code = read(path);
        for (const method of ['price','request','result']) assert.ok(code.includes(`EditorialImageConnection::${method}(`));
        assert.match(code, /->settle\([^;]*\$toolUsage\)/);
    }
    assert.match(connection, /'provider_managed_image_tool'=>true/);
    assert.match(connection, /tool_usage\.image_gen/);
    assert.match(read('app/Domain/AI/Services/AiDirectUsage.php'), /\$amount \+= \$toolInput/);
});
