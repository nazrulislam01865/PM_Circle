import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/scenarios/Show.tsx');
const story = read('resources/js/components/scenarios/ScenarioStoryContent.tsx');
const aside = read('resources/js/components/scenarios/ScenarioDetailsAside.tsx');
const css = read('resources/css/pm-daily-challenge.css');

const growth = read('resources/css/pm-growth-challenge.css');

test('scenario detail uses isolated, reusable story and context components', () => {
    assert.match(page, /<GrowthLayout mainClassName="reader gc-reader">/);
    assert.match(page, /<ChallengeArt scenario=\{scenario\}/);
    assert.match(page, /<GrowthResponseForm/);
    assert.match(page, /<GrowthAssessment answer=\{ownAnswer\}/);
    assert.match(page, /function WallCard/);
});

test('prototype story sections render server scenario facts, topics, and expiry', () => {
    for (const label of ['The situation', 'What you know', 'Your decision', "TODAY'S SCENARIO"]) {
        assert.ok(story.includes(label), `Missing: ${label}`);
    }
    assert.match(story, /scenario\.situation\.split/);
    assert.match(story, /scenario\.known_facts\.map/);
    assert.match(story, /scenario\.topics\.map/);
    assert.match(story, /<ScenarioPublicationMeta scenario=\{scenario\} detail/);
    assert.match(story, /scenario\.ai_generated/);
});

test('prototype sidebar reuses its stat row, AI disclosure, and existing community links', () => {
    assert.equal((aside.match(/<ScenarioFactRow /g) ?? []).length, 3);
    for (const label of ['About this scenario', 'How AI feedback works', 'Your perspective belongs here.', 'View assessment criteria', '/register', '/login']) {
        assert.ok(aside.includes(label), `Missing: ${label}`);
    }
});

test('scoped visual rules use centralized tokens and leave actions intact', () => {
    assert.match(growth, /\.growth-ui \.gc-reader \.gc-body/);
    assert.match(growth, /\.growth-ui \.gc-reader textarea\[aria-invalid="true"\]/);
    for (const label of ['<ReactionPicker', '<SocialShareDialog', '<SaveContentAction', '<CommentComposer', 'scenario-responses', '<GrowthResponseForm']) {
        assert.ok(page.includes(label), `Existing interaction altered: ${label}`);
    }
});


test('guest and member details share the in-card title and the same illustration before the situation', () => {
    const routes = read('routes/application.php');
    assert.match(routes, /Route::get\('\/scenarios\/\{scenario:slug\}', \[ScenarioController::class, 'show'\]\)/);
    assert.match(routes, /Route::get\('\/dashboard\/daily-challenge\/\{scenario:slug\}', \[ScenarioController::class, 'show'\]\)/);
    assert.match(page, /<h1>\{scenario.title\}<\/h1>[\s\S]*?<ChallengeArt scenario=\{scenario\}[\s\S]*?<h2>\{content\.detail\.situationTitle\}<\/h2>/);
    assert.equal(JSON.parse(read('resources/js/data/daily-challenge.json')).detail.situationTitle, 'The situation');
    assert.match(read('resources/js/components/scenarios/GrowthScenarioCard.tsx'), /<ScenarioImage scenario=\{scenario\}/);
    assert.match(growth, /\.growth-ui \.gc-art img \{[^}]*object-fit: cover/);
});


test('detail cover height is capped at 300px without forcing a tall mobile image or stretching it', () => {
    const selector = /\.pm-scenario-detail-article \.pm-scenario-detail-image\s*\{([^}]+)\}/g;
    const rules = [...css.matchAll(selector)];
    assert.equal(rules.length, 1);
    const banner = rules[0][1];
    assert.match(banner, /width:\s*100%;/);
    assert.match(banner, /(?:^|\n)\s*height:\s*auto;/);
    assert.match(banner, /max-height:\s*300px;/);
    assert.match(banner, /aspect-ratio:\s*16\s*\/\s*9;/);
    assert.match(banner, /object-fit:\s*cover;/);
    assert.match(banner, /object-position:\s*center;/);
});


test('detail metadata matches editorial byline and topic pills reuse course styling', () => {
    const course = read('resources/css/pm-learning-course-detail.css');
    assert.match(story, /<div className="pm-scenario-editorial-meta">[\s\S]*By PMwaypoint Editorial[\s\S]*<Clock3[\s\S]*4 min read[\s\S]*AI-generated educational scenario/);
    assert.match(css, /\.pm-scenario-detail-meta \{[^}]*border-block: 1px solid var\(--border\);[^}]*font-size: var\(--pm-guide-text-meta\)/);
    assert.match(css, /\.pm-scenario-countdown \{[^}]*padding: var\(--s1\) var\(--s2\);[^}]*border-radius: var\(--radius-control\);[^}]*color: var\(--pm-guide-amber\);[^}]*background: var\(--pm-guide-amber-bg\)/);
    assert.match(css, /\.pm-scenario-countdown\.is-closed \{[^}]*color: var\(--muted\);[^}]*background: var\(--canvas\)/);
    assert.doesNotMatch(css, /\.pm-scenario-detail-meta\s+\.pm-scenario-countdown\s*\{/);
    assert.doesNotMatch(css, /\.pm-scenario-detail-meta\s+\.pm-scenario-countdown::before/);
    assert.doesNotMatch(css, /\.pm-scenario-detail-meta\s+\.pm-scenario-meta-separator\s*\{/);
    assert.match(css, /\.pm-scenario-detail-meta \.pm-scenario-publication-meta, \.pm-scenario-editorial-meta \{[^}]*flex-wrap: wrap/);
    assert.match(story, /<ul className="pm-scenario-detail-topics pm-course-detail-tags"[^>]*>\{scenario.topics.map\(topic => <li key=\{topic\}><span>\{topic\}<\/span><\/li>/);
    assert.match(course, /\.pm-course-detail-tags li > span, \.pm-course-detail-tags a \{[^}]*background: var\(--pm-guide-pale\); color: var\(--pm-guide-blue\)/);
});
