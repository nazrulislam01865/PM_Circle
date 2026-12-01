import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const page = read('resources/js/pages/scenarios/Index.tsx');
const filters = read('resources/js/components/scenarios/ScenarioLibraryFilters.tsx');
const card = read('resources/js/components/scenarios/ScenarioLibraryCard.tsx');
const css = read('resources/css/pm-daily-challenge.css');
const index = read('app/Http/Controllers/Scenario/ScenarioController.php').split('public function show(')[0];
test('library uses one horizontal filter form, shared controls and responsive wrapping', () => {
    assert.equal((filters.match(/<PMDropdown /g) || []).length, 4);
    for (const label of ['Search', 'Topic', 'Status', 'Published', 'Sort by']) assert.ok(filters.includes(`label="${label}"`));
    assert.match(filters, /Reset filters/);
    assert.doesNotMatch(filters, /MobileFilterPanel/);
    assert.match(css, /\.pm-challenge-filter-panel \{[\s\S]*?grid-template-columns:/);
    assert.match(css, /@container member-workspace \(max-width: 38rem\)/);
    assert.match(page, /Publication times in Dhaka/);
    assert.match(page, /scenarios\.last_page > 1/);
});
test('cards show dynamic image, metadata, reaction and share actions including featured scenarios', () => {
    assert.match(card, /timeZone: 'Asia\/Dhaka'/);
    assert.match(card, /useHomeShare\(/);
    assert.match(card, /scenario\.likes_count/);
    assert.match(card, /scenario\.responses_count/);
    assert.match(card, /<ScenarioImage scenario=\{scenario\}/);
    assert.match(read('resources/js/components/scenarios/ScenarioImage.tsx'), /onError=/);
    assert.doesNotMatch(card, /viewer_bookmarked|!featured &&/);
    for (const name of ['hybrid-delivery', 'stakeholder-management', 'procurement', 'risk-change-control', 'rail-pilot']) assert.ok(existsSync(new URL(`public/images/scenarios/${name}.webp`, root)));
});
test('library does not query unused bookmark or status counts and keeps pagination and visibility', () => {
    assert.doesNotMatch(index, /statusCounts|viewer_bookmarked/);
    assert.match(index, /paginate\(10\)/);
    assert.match(index, /whereIn\('status', \['published', 'closed'\]\)/);
    assert.match(index, /where\('published_at', '<=', now\(\)\)/);
});
