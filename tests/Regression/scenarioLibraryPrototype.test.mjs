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
const growth = read('resources/css/pm-growth-prototype.css');

test('library uses one horizontal filter form, shared controls and responsive wrapping', () => {
    const defaults = JSON.parse(read('resources/js/data/daily-challenge.json'));
    assert.equal(defaults.filters.searchLabel, 'Search challenges');
    assert.match(page, /aria-label=\{content\.filters\.searchLabel\}/);
    for (const label of ['Topic', 'Level', 'Completion status', 'Sort', 'Discussion status', 'Publication date']) assert.ok(page.includes(`aria-label="${label}"`));
    assert.match(page, /content\.library\.resetLabel/);
    assert.equal(defaults.library.resetLabel, 'Reset filters');
    assert.match(page, /className="filters"/);
    assert.match(page, /scenarios.current_page < scenarios.last_page/);
    assert.match(page, /content\.library\.moreLabel/);
    assert.equal(defaults.library.moreLabel, 'Load more');
    assert.match(growth, /\.growth-ui \.filters\{[^}]*flex-wrap:wrap/);
});
test('cards show dynamic image, metadata, reaction and share actions including featured scenarios', () => {
    assert.match(read('resources/js/components/scenarios/ScenarioPublicationMeta.tsx'), /timeZone: 'Asia\/Dhaka'/);
    assert.match(card, /<SocialShareDialog/);
    assert.match(card, /scenario\.reactions_count/);
    assert.match(card, /scenario\.responses_count/);
    assert.match(card, /<ScenarioImage scenario=\{scenario\}/);
    assert.match(read('resources/js/components/scenarios/ScenarioImage.tsx'), /onError=/);
    assert.match(card, /scenario\.viewer_bookmarked/);
    assert.match(card, /<ScenarioPublicationMeta scenario=\{scenario\}/);
    assert.doesNotMatch(card, /!featured &&/);
    for (const name of ['hybrid-delivery', 'stakeholder-management', 'procurement', 'risk-change-control', 'rail-pilot']) assert.ok(existsSync(new URL(`public/images/scenarios/${name}.webp`, root)));
});
test('library projects viewer-specific bookmark state without unused status counts and keeps pagination and visibility', () => {
    assert.doesNotMatch(index, /statusCounts/);
    assert.match(index, /withExists\(\[[\s\S]*viewer_bookmarked/);
    assert.match(index, /paginate\(9\)/);
    assert.match(index, /whereIn\('status', \['published', 'closed'\]\)/);
    assert.match(index, /where\('published_at', '<=', now\(\)\)/);
});
