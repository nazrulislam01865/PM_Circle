import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const rules = read('app/Domain/DailyChallenge/Services/WorkspaceRules.php');
test('weekly options come from master data and are validated server side', () => {
    assert.match(controller, /DailyChallengeMasterData::options\(\)/);
    assert.match(controller, /'weekly_day'=>\['exclude_unless:frequency,weekly','required'/);
    assert.match(controller, /Rule::exists\('master_data_options','value'\)->where\('category','daily_challenge_weekday'\)/);
    assert.match(rules, /'weekly' => \(string\) \$day->isoWeekday\(\)/);
    // The screen now offers several publishing days at once, or specific dates.
    assert.match(page, /publish_days/);
    assert.match(rules, /'custom' =>.*publish_days/);
});
test('explicit release keeps slot and cooldown guards under the settings lock', () => {
    const assign = controller.split('public function assign(')[1];
    assert.match(assign, /lockForUpdate\(\)/);
    assert.match(assign, /\$row->status !== 'approved'/);
    assert.match(assign, /GENERATION_NOT_COMPLETED/);
    assert.match(assign, /KeywordCooldown::assertAvailable/);
    assert.match(assign, /where\('slot_key',\$slot\)->exists\(\)/);
    assert.match(assign, /publishAutomatedScenario/);
});
test('drafts and published are mutually exclusive paginated tabs', () => {
    assert.match(controller, /\$list === 'published' \? null : \$drafts/);
    assert.match(controller, /\$list === 'published' \? function \(\) use \(\$published, \$status\)/);
    assert.match(page, /list=drafts/);
    assert.match(page, /list=published/);
});
