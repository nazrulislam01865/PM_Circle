import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('a separate encrypted-registry slot and optional environment key connect both editorial image jobs', () => {
    assert.match(read('config/pm-ai.php'), /'editorial_image_api_key' => env\('OPENAI_EDITORIAL_IMAGE_API_KEY'\)/);
    assert.match(read('app/Domain/AI/Services/AiRuntimeSettings.php'), /'editorial_image_api_key' => \['name' => 'Editorial image generation', 'provider' => 'openai'/);
    assert.match(read('database/migrations/2026_12_03_000105_register_editorial_image_connection.php'), /insertOrIgnore\(\['slot' => 'editorial_image_api_key'\]\)/);
    const job = read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
    assert.match(job, /\$slot = EditorialImageConnection::SLOT;/);
    assert.doesNotMatch(job, /selectPrimary\(|daily_challenge_api_key|\$trend \? 'api_key'/);
    assert.ok(job.indexOf('->ready()') < job.indexOf("'cover_status' => 'running'"));
});
test('unconfigured image service never queues or claims work and pricing is required', () => {
    const connection = read('app/Domain/AI/Services/EditorialImageConnection.php');
    assert.match(connection, /if \(! \$this->runtime->credential\(self::SLOT\)\) return 'Not configured'/);
    assert.match(connection, /'Pricing required'/);
    assert.match(connection, /'AI disabled'/);
    assert.match(read('app/Console/Commands/PrepareCareerTrends.php'), /EditorialImageConnection::class\)->ready\(\) \? DB::table/);
    assert.match(read('routes/console.php'), /if \(! app\(\\App\\Domain\\AI\\Services\\EditorialImageConnection::class\)->ready\(\)\) return/);
});
test('image key diagnostic calls the image endpoint explicitly and is metered, not a text diagnostic', () => {
    const diagnostic = read('app/Domain/AI/Services/AiCredentialDiagnostic.php');
    assert.match(diagnostic, /\$image = \$slot === EditorialImageConnection::SLOT/);
    assert.match(diagnostic, /EditorialImageConnection::request\(\$model,/);
    assert.match(diagnostic, /->post\(config\('pm-ai.endpoint'\)\.\$endpoint, \$payload\)/);
    assert.match(read('app/Domain/AI/Services/EditorialImageConnection.php'), /'\/images\/generations'/);
    assert.match(diagnostic, /'editorial_image_api_key' => \['scenario_generate', app\(EditorialImageConnection::class\)->model\(\)\]/);
    for (const method of ['begin','settle','reject','unknown']) assert.ok(diagnostic.includes(`->${method}(`));
});
test('both settings screens link to the dedicated slot and the image model has a price action', () => {
    const shared = read('resources/js/components/admin/ai/EditorialCoverSettings.tsx');
    assert.match(shared, /slot=editorial_image_api_key/);
    for (const page of ['DailyChallenge','CareerTrendSettings']) assert.match(read(`resources/js/pages/admin/${page}.tsx`), /connection=\{coverConnection\}/);
    const workspace = read('resources/js/pages/admin/AiWorkspace.tsx');
    assert.match(workspace, /'Add image API key'/);
    assert.match(workspace, /Image generation/);
    assert.match(workspace, /EditorialImageConnectionPicker/);
    assert.match(workspace, /k\.slot!=='editorial_image_api_key'/);
});
