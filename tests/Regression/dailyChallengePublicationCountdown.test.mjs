import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');

test('publication countdown is attached to each draft, based on ISO timestamp, never a client-side publication', () => {
    assert.match(page, /<PublicationCountdown row=\{row\} now=\{now\}\/>/);
    assert.match(page, /remaining\(row\.publication_at,now\)/);
    assert.match(page, /row\.publication_block\?'Publication on hold':'Awaiting publication'/);
    assert.match(page, /Publication window ended/);
    assert.match(page, /row\.slot_key\.startsWith\('daily-scenario:'\)/);
    assert.match(controller, /'publication_at'=>\$iso\(\$row->publication_at\)/);
    assert.match(controller, /'publication_expires_at'=>\$publicationExpiresAt\?->toIso8601String\(\)/);
    assert.match(controller, /Administrator approval required/);
    assert.match(controller, /Waiting for the cover image/);
});
test('status refresh is bounded, active-tab only, and paused when editing or hidden', () => {
    assert.match(page, /nearPublication\?3000:activeGeneration\?2000:15000/);
    assert.match(page, /if\(section!=='challenges'\|\|reviewId\|\|dialogOpen\|\|busy\)return/);
    assert.match(page, /document\.hidden\|\|actionLock\.current\|\|pollInFlight\.current/);
    assert.match(page, /onFinish:\(\)=>\{pollInFlight\.current=false;\}/);
    assert.match(page, /only:challengeList==='published'\?\['published'/);
    assert.match(page, /document\.removeEventListener\('visibilitychange',onVisible\)/);
});
test('history tabs load only the chosen dataset and support validated run filters', () => {
    assert.match(page, /history_view=\$\{key\}/);
    for (const view of ['runs','publications','audit']) assert.ok(controller.includes(`if ($view === '${view}') $props['${view}']`));
    assert.match(controller, /where\('r.status', \$runStatus\)/);
    assert.match(page, /diagnostic\(r.error_code,r.generation_diagnostics\)/);
    assert.match(page, /Request #\{r.id\}/);
});
