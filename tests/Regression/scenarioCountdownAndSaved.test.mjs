import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { remainingScenarioSeconds, scenarioIsClosed, formatScenarioCountdown } from '../../resources/js/components/scenarios/scenarioDeadline.ts';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const deadline = '2026-12-15T06:00:00.000Z';
const end = Date.parse(deadline);

test('countdown uses the exact saved expiry, rounds up partial seconds and never goes negative', () => {
    assert.equal(remainingScenarioSeconds(deadline, end - 1), 1);
    assert.equal(remainingScenarioSeconds(deadline, end), 0);
    assert.equal(remainingScenarioSeconds(deadline, end + 40000), 0);
    assert.equal(remainingScenarioSeconds(deadline, end - 225320000), 225320);
    assert.equal(formatScenarioCountdown(225320), '2 days remaining (02d : 14h : 35m : 20s)');
    assert.equal(formatScenarioCountdown(86400), '1 day remaining (01d : 00h : 00m : 00s)');
    assert.equal(formatScenarioCountdown(59), '00d : 00h : 00m : 59s');
});
test('closed status takes priority, no deadline and malformed dates never invent a timer', () => {
    assert.equal(remainingScenarioSeconds(null, end), null);
    assert.equal(remainingScenarioSeconds('not-a-date', end), null);
    assert.equal(scenarioIsClosed('closed', deadline, end - 10000), true);
    assert.equal(scenarioIsClosed('published', deadline, end - 1), false);
    assert.equal(scenarioIsClosed('published', deadline, end), true);
    assert.equal(scenarioIsClosed('published', null, end), false);
});
test('list and detail share the local countdown clock, with expiry closing the response form', () => {
    const clock = read('resources/js/components/scenarios/useScenarioDeadline.ts');
    const meta = read('resources/js/components/scenarios/ScenarioPublicationMeta.tsx');
    assert.equal((clock.match(/setInterval\(/g) || []).length, 1);
    assert.match(clock, /clearInterval\(timer\)/);
    assert.doesNotMatch(clock + meta, /fetch\(|router\./);
    assert.match(meta, /role="timer" aria-live="off"/);
    assert.match(meta, /Discussion closed/);
    assert.match(read('resources/js/components/scenarios/ScenarioLibraryCard.tsx'), /<ScenarioPublicationMeta scenario=\{scenario\}/);
    assert.match(read('resources/js/components/scenarios/ScenarioStoryContent.tsx'), /<ScenarioPublicationMeta scenario=\{scenario\} detail/);
    assert.match(read('resources/js/pages/scenarios/Show.tsx'), /const expired = useScenarioClosed\(scenario.status, scenario.expires_at\)/);
});
test('Saved tab is filtered at database level before pagination and isolated to the current viewer', () => {
    const backend = read('app/Http/Controllers/Scenario/ScenarioController.php');
    assert.match(backend, /in:library,open,discussed,mine,saved/);
    assert.match(backend, /when\(\$tab === 'saved'[\s\S]*?whereHas\('reactions'[\s\S]*?where\('user_id', \$viewerId\)->where\('type', 'save'\)[\s\S]*?whereRaw\('1 = 0'\)/);
    assert.match(backend, /'reactions as viewer_bookmarked' => fn \(\$q\) => \$q->where\('user_id', \$viewerId\)->where\('type', 'save'\)/);
    assert.match(backend, /when\(\$tab === 'saved'[\s\S]*?->paginate\(9\)/);
    assert.match(read('resources/js/pages/scenarios/Index.tsx'), /\['saved', content\.library\.savedTab\]/);
    assert.equal(JSON.parse(read('resources/js/data/daily-challenge.json')).library.savedTab, 'Saved');
    assert.match(read('app/Support/Admin/PageVisibility.php'), /'challenge-saved' => 'challenge'/);
});
test('list and detail share authoritative bookmark props and the existing protected endpoints', () => {
    const hook = read('resources/js/components/scenarios/useScenarioBookmark.ts');
    for (const file of ['resources/js/components/scenarios/ScenarioLibraryCard.tsx', 'resources/js/pages/scenarios/Show.tsx']) {
        assert.match(read(file), /useScenarioBookmark\(scenario.id,/);
        assert.match(read(file), /scenario.viewer_bookmarked/);
    }
    assert.match(hook, /if \(lock.current\) return/);
    assert.match(hook, /if \(saved\) router.delete\(url, options\)/);
    assert.match(hook, /else router.post\(url, \{\}, options\)/);
    assert.match(hook, /onHttpException/);
    assert.match(hook, /onNetworkError/);
    assert.match(read('app/Http/Controllers/Scenario/ScenarioReactionController.php'), /function bookmark[\s\S]*?published_at\?->lte\(now\(\)\)/);
});
