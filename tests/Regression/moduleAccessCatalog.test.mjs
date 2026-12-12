import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availableDurations, planName, planCodes } from '../../resources/js/components/admin/membership/catalog.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('plan names come from the catalog, matrix order remains stable', () => {
    assert.deepEqual(planCodes, ['free', 'plus', 'pro']);
    assert.equal(planName('plus', [{code:'plus',name:'Professional'}]), 'Professional');
});
test('disabled terms are not shown as available; shortest available term is first', () => {
    const rows = [{code:'plus', months:6, active:true}, {code:'plus', months:1, active:false}, {code:'pro', months:1, active:true}, {code:'plus', months:3, active:true}];
    assert.deepEqual(availableDurations('plus', rows).map(row=>row.months), [3,6]);
    assert.deepEqual(availableDurations('free', rows), []);
    assert.equal(rows[0].months,6);
});
test('both admin pages share the catalog and tab component', () => {
    for (const page of ['MembershipValidity','ModuleAccess']) {
        assert.match(read(`app/Http/Controllers/Admin/${page}Controller.php`), /\$catalog->durations\(/);
        assert.match(read(`app/Http/Controllers/Admin/${page}Controller.php`), /\$catalog->plans\(/);
        assert.match(read(`resources/js/pages/admin/${page}.tsx`), /<MembershipTabs/);
    }
    assert.match(read('resources/js/components/admin/membership/MembershipTabs.tsx'), /pm-workspace-tabs/);
});
