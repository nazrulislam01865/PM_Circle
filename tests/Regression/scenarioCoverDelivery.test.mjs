import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const image = read('resources/js/components/scenarios/ScenarioImage.tsx');
const controller = read('app/Http/Controllers/Scenario/ScenarioController.php');
const route = read('routes/application.php');
const delivery = controller.split('public function cover(')[1].split('public function show(')[0];

test('generated covers use static delivery first and retry the exact stored cover, not the generic thumbnail', () => {
    assert.match(image, /source: `\/storage\/\$\{path\}`, recovery: `\/scenarios\/\$\{scenario.id\}\/cover\/\$\{path.split/);
    assert.match(image, /if \(scenario.daily_slot \|\| path\) return null/);
    assert.match(image, /src === source && recovery !== source \? recovery : null/);
});
test('server-rendered failures are recovered after hydration, and a second failure stops', () => {
    assert.match(image, /image\?\.complete && image\.naturalWidth === 0/);
    assert.match(image, /current === src \? \(src === source && recovery !== source \? recovery : null\) : current/);
    assert.match(image, /if \(!src\) return null/);
});
test('delivery only serves the exact published cover and rejects private draft paths', () => {
    assert.ok(read('routes/web.php').includes("base_path('routes/application.php')"));
    assert.match(route, /\/scenarios\/\{scenario\}\/cover\/\{filename\}/);
    assert.match(route, /whereNumber\('scenario'\)->where\('filename'/);
    assert.match(delivery, /\['published', 'closed'\]/);
    assert.match(delivery, /published_at\?->lte\(now\(\)\)/);
    assert.match(delivery, /\$scenario->cover_image_path === \$path, 404/);
    assert.match(delivery, /'Content-Type' => 'image\/webp'/);
    assert.match(delivery, /'X-Content-Type-Options' => 'nosniff'/);
});
test('missing public file falls back to the published private copy without paid work', () => {
    assert.match(delivery, /Storage::disk\('public'\)/);
    assert.match(delivery, /if \(! \$disk->exists\(\$path\)\) \{\s*\$disk = Storage::disk\('local'\)/);
    assert.match(delivery, /abort_unless\(\$disk->exists\(\$path\), 404\)/);
    assert.doesNotMatch(delivery, /dispatch\(|Http::|AiDirectUsage|->put\(|->delete\(/);
});
