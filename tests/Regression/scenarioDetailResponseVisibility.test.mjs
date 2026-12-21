import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/scenarios/Show.tsx');
const defaults = JSON.parse(read('resources/js/data/daily-challenge.json'));
const aside = read('resources/js/components/scenarios/ScenarioDetailsAside.tsx');
const controller = read('app/Http/Controllers/Scenario/ScenarioController.php');

test('the entire registration invitation is guest-only', () => {
    assert.match(page, /!expired && !auth.user && \([\s\S]*?applicationUrl\('\/register'\)[\s\S]*?applicationUrl\('\/login'\)/);
    assert.match(page, /auth.user[\s\S]*?content\.response\.onboardingText/);
    assert.equal(defaults.response.onboardingText, 'Complete member onboarding to submit a response.');
});

test('response count is real and empty state does not render fake filters', () => {
    assert.match(page, /\{responses.total \?\? wall.length\} \{content\.discussion\.countLabel\}/);
    assert.equal(defaults.discussion.countLabel, 'shared perspectives');
    assert.match(page, /!wall.length && <div className="empty">\{content\.discussion\.emptyText\}/);
    assert.equal(defaults.discussion.emptyText, 'No shared perspectives on this page.');
    assert.doesNotMatch(page, /Most helpful|pm-sort-dropdown|responses.total \?\? '128'/);
    assert.match(controller, /->whereNull\('visibility'\)[\s\S]*?->orWhereIn\('visibility', \['public', 'anonymous'\]\)/);
    assert.match(controller, /->orderByDesc\('is_community_helpful'\)[\s\S]*?->orderByDesc\('likes_count'\)[\s\S]*?->paginate\(10\)/);
});

test('pagination controls require real page links and remain within the discussion', () => {
    assert.match(page, /\(responses.prev_page_url \|\| responses.next_page_url\) && <nav/);
    for (const key of ['next_page_url', 'prev_page_url']) {
        assert.ok(page.includes(`responses.${key} && (`));
        assert.ok(page.includes(`applicationUrl(responses.${key} + '#scenario-responses')`));
    }
    assert.match(page, /id="scenario-responses"/);
});
