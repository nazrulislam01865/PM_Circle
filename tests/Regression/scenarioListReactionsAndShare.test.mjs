import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('shared dialog renders local brand-colored vector marks and preserves link behavior', () => {
    const dialog = read('resources/js/components/pm/SocialShareDialog.tsx');
    const icons = read('resources/js/components/pm/SocialBrandIcon.tsx');
    for (const brand of ['facebook', 'linkedin', 'x', 'whatsapp', 'telegram']) {
        assert.ok(dialog.includes(`<SocialBrandIcon brand="${brand}"/>`));
        assert.ok(icons.includes(`case '${brand}':`));
    }
    for (const color of ['#0866FF', '#0A66C2', '#25D366', '#26A5E4']) assert.ok(icons.includes(color));
    assert.doesNotMatch(icons, /https?:\/\/|<img/);
    assert.match(dialog, /navigator\.clipboard\.writeText\(url\)/);
    assert.match(dialog, /rel="noopener noreferrer"/);
});
test('scenario list reuses the detail reaction picker and never implements a separate Like-only write path', () => {
    const card = read('resources/js/components/scenarios/ScenarioLibraryCard.tsx');
    const shared = read('resources/js/components/home/HomeEngagement.tsx');
    assert.match(card, /<ReactionPicker endpoint=\{`\/scenarios\/\$\{scenario.id\}\/reactions`\} initial=\{scenario.viewer_reaction\}/);
    assert.match(card, /total=\{scenario.reactions_count\}[^\n]*showZeroCount/);
    assert.doesNotMatch(card, /router\.(post|delete)|viewer_liked/);
    assert.match(shared, /showZeroCount = false/);
    assert.match(shared, /showCount && \(count > 0 \|\| showZeroCount\)/);
    assert.match(card, /useScenarioBookmark/);
});
test('list projects only actual reactions and the current viewer selection in the paginated query', () => {
    const index = read('app/Http/Controllers/Scenario/ScenarioController.php').split('public function show(')[0];
    assert.match(index, /\$reactionTypes = ReactionIconCatalog::allTypes\(\)/);
    assert.match(index, /'reactions as reactions_count' => fn \(\$q\) => \$q->whereIn\('type', \$reactionTypes\)/);
    assert.match(index, /'viewer_reaction' => DB::table\('scenario_reactions'\)->select\('type'\)[\s\S]*?whereColumn\('scenario_id', 'scenarios.id'\)->where\('user_id', \$viewerId\)[\s\S]*?whereIn\('type', \$reactionTypes\)->orderByDesc\('id'\)->limit\(1\)/);
    assert.ok(index.indexOf("'viewer_reaction' =>") < index.indexOf('paginate(10)'));
});
test('library compact button rules do not override picker choices and picker wraps on narrow screens', () => {
    const css = read('resources/css/pm-daily-challenge.css');
    const shared = read('resources/css/pm-engagement.css');
    assert.match(css, /\.pm-challenge-metrics > :is\(a, button\)/);
    assert.doesNotMatch(css, /\.pm-challenge-metrics :is\(a, button\)/);
    assert.match(css, /\.pm-challenge-metrics \.pm-home-reaction-options \{ flex-wrap: wrap;/);
    assert.match(shared, /:is\(:hover, :focus-within, \[data-open="true"\]\) \.pm-home-reaction-options/);
});
