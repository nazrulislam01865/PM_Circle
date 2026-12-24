import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../../'+path, import.meta.url),'utf8');
const release = ['release_pmp','release_resume_ai','release_interview_ai','release_course_starting_point'];
test('all release opt-ins are separate boolean permissions defaulting off', () => {
    const config = JSON.parse(read('config/module-access.json'));
    for (const key of release) {
        const row = config.find(row=>row.key===key);
        assert.ok(row, key);
        assert.equal(row.kind,'boolean');
        assert.deepEqual(row.defaults,[false,false,false]);
        assert.equal(row.group, 'Release access');
    }
});
test('current and historic policy snapshots retain legacy permissions and default missing release permissions to false', () => {
    const controller = read('app/Http/Controllers/Admin/ModuleAccessController.php');
    const history = read('app/Domain/Billing/Queries/ModuleAccessHistory.php');
    for (const key of release) assert.ok(history.includes(key),key);
    assert.match(history,/if \(! array_key_exists\(\$key, \$matrix\)\) \$matrix\[\$key\] = \[false, false, false\]/);
    assert.match(history,/\$snapshot = self::withReleaseDefaults\(\$snapshot\)/);
    assert.match(controller,/\$published = ModuleAccessHistory::withReleaseDefaults\(\$published\)/);
    assert.match(controller,/\$draft = ModuleAccessHistory::withReleaseDefaults\(\$draft\)/);
    assert.match(controller,/if \(count\(\$matrix\) !== count\(\$definitions\)\)/);
});
test('matrix distinguishes Free-only switches, preserved paid permissions, and AI/purchase controls', () => {
    const matrix = read('resources/js/components/admin/module-access/AccessMatrix.tsx');
    const page = read('resources/js/pages/admin/ModuleAccess.tsx');
    assert.match(matrix,/freeOnlyReleaseFlags.has\(feature.key\) && index > 0/);
    assert.match(matrix,/Existing plan permissions apply/);
    assert.match(page,/does not enable checkout, change a member's subscription or grant AI credits/);
    assert.match(page,/canSeeRequestAllowances\(can\)/);
    assert.match(page,/requestAllowanceDestination.href/);
});
