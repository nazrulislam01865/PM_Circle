import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/DailyChallenge.tsx');
const controller = read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php');
const routes = read('routes/application.php');
const limits = read('app/Providers/AppServiceProvider.php');
test('paid generation is isolated from ordinary admin and workspace reads', () => {
    assert.match(routes, /workspace\/drafts', \[\$workspaceDaily, 'create'\]\)->withoutMiddleware\('throttle:60,1'\)->middleware\('throttle:admin-daily-generation'\)/);
    assert.match(limits, /Limit::perMinute\(5\)->by\('daily-generation:'/);
    assert.match(limits, /Limit::perMinute\(\$request->isMethod\('GET'\) \? 60 : 20\)/);
    assert.match(page, /onHttpException:response=>/);
    assert.match(page, /retryAfterSeconds/);
    assert.match(page, /actionLock\.current/);
});
test('pending editorial approval is discoverable and saves the reviewed content atomically', () => {
    assert.match(page, /status=pending_approval/);
    assert.match(page, /const saveDraft=\(\)=>perform\('put',[^\n]*approve:true/);
    assert.match(page, /Save & approve/);
    assert.match(controller, /if \(\$status === 'pending_approval'\) \$drafts->whereNotNull/);
    assert.match(controller, /DB::transaction\(function \(\) use \(\$request, \$draft, \$data, \$editorial\)[\s\S]*\$editorial->edit[\s\S]*\$editorial->approve/);
    assert.match(controller, /Assessment criteria must total exactly 10 points/);
});
test('unnecessary cards removed and individual criterion removal available', () => {
    assert.doesNotMatch(page, /title="(?:Release workflow|Time zone|Difficulty on public cards)"/);
    assert.doesNotMatch(page, /Remove last criterion|Approve saved draft|Publish when due \/ recover archive/);
    assert.match(page, /Remove criterion \$\{i\+1\}/);
    assert.match(page, /fixed_rubric\.filter\(\(_,j\)=>i!==j\)/);
});
