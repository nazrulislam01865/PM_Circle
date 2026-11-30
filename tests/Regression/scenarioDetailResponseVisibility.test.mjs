import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/scenarios/Show.tsx');
const aside = read('resources/js/components/scenarios/ScenarioDetailsAside.tsx');
const controller = read('app/Http/Controllers/Scenario/ScenarioController.php');

test('the entire registration invitation is guest-only', () => {
    assert.match(page, /const isGuest = !auth\?\.user/);
    assert.match(aside, /\{isGuest && <section className="pm-cta-guest-card[\s\S]*?Your perspective belongs here\.[\s\S]*?href="\/register"[\s\S]*?href="\/login"[\s\S]*?<\/section>\}/);
    assert.match(page, /<ScenarioDetailsAside scenario=\{scenario\} isGuest=\{isGuest\}/);
});

test('response count is real and empty state does not render fake filters', () => {
    assert.match(page, /const responseCount = Math\.max\(0, \(responses\.total \?\? responses\.data\.length\) - removedAnswers\.filter/);
    assert.match(page, /responseCount === 0 && <p[^>]*>No responses yet\.<\/p>/);
    assert.doesNotMatch(page, /Most helpful|pm-sort-dropdown|responses\.total \?\? '128'/);
    assert.match(controller, /->orderByDesc\('is_community_helpful'\)[\s\S]*?->orderByDesc\('likes_count'\)[\s\S]*?->paginate\(10\)/);
});

test('pagination controls require real page links and remain within the discussion', () => {
    assert.match(page, /responseCount > 0 && \(responses\.prev_page_url \|\| responses\.next_page_url\) &&/);
    assert.match(page, /responses\.next_page_url && <Link href=\{`\$\{responses\.next_page_url\}#scenario-responses`\}[^>]*>Load more responses<\/Link>/);
    assert.match(page, /responses\.prev_page_url && <Link href=\{`\$\{responses\.prev_page_url\}#scenario-responses`\}[^>]*>Previous responses<\/Link>/);
});
