import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const service = read('app/Domain/AI/Services/AiEditorialService.php');
const release = service.split('public function releaseScenario(')[1].split('/** Intentionally distinct')[0];
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
test('manual release is authorized, atomic, approved and independent of automation or occupied dates', () => {
  assert.match(release, /authorize\(\$actor, 'ai.manage_editorial'\)/);
  assert.match(release, /DB::transaction/);
  assert.match(release, /lockForUpdate\(\)/);
  assert.match(release, /\$draft->status !== 'approved'/);
  assert.match(release, /GENERATION_NOT_COMPLETED/);
  assert.match(release, /manualReleaseDate: \$day/);
  assert.match(release, /'status' => 'published'/);
  assert.doesNotMatch(release, /eligibleDay|->isReady\(|where\('daily_slot'|publishAutomatedScenario/);
  assert.match(service, /\$expires = \$manualReleaseDate === null/);
});
test('one-click release replaces the old date dialog and preserves manual labeling', () => {
  assert.match(page, /label="Release challenge"[^\n]*onClick=\{\(\)=>perform\(\x27post\x27,`[^`]*\/release`\)\}/);
  assert.match(page, /const saveDraft=\(\)=>perform\('put',[^\n]*approve:true/);
  assert.match(page, /Create manual/);
  assert.match(page, /row.created_by_ai\?'AI generated':'Manual'/);
  assert.doesNotMatch(page, /Release approved draft|Publish now|Generate for date|New draft/);
});
test('pricing selection and test readiness are separate; only selected model pricing is required', () => {
  const picker = read('resources/js/components/admin/ai/EditorialImageConnectionPicker.tsx');
  const connection = read('app/Domain/AI/Services/EditorialImageConnection.php');
  assert.match(picker, /data.models.map\(option=>\(\{\.\.\.option,disabled:false\}\)\)/);
  assert.match(picker, /data.models.some\(m=>m.value===model&&!m.disabled\)/);
  assert.doesNotMatch(connection, /Renderer price required|TOOL_MODEL/);
  assert.match(connection, /missing_prices/);
  assert.match(connection, /\$price->input_usd_per_m >= 0/);
  assert.match(connection, /\$price->output_usd_per_m > 0/);
});
