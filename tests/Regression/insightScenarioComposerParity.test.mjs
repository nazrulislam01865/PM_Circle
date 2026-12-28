import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const composer = read('resources/js/components/community/CommentComposer.tsx');
const scenario = read('resources/js/pages/scenarios/Show.tsx');
const insight = read('resources/js/components/trends/InsightDiscussion.tsx');
test('all scenario and insight composers share text, emoji and body-marker image controls', () => {
    const scenarioReply = scenario.match(/<CommentComposer\b[\s\S]*?\/>/g);
    assert.ok(scenarioReply?.length);
    for (const call of scenarioReply) assert.match(call,/allowMedia=\{false\}/);
    const insightCalls = insight.match(/<CommentComposer\b[\s\S]*?\/>/g);
    assert.ok(insightCalls?.length >= 2);
    for (const call of insightCalls) assert.match(call,/allowMedia=\{false\}/);
    assert.match(composer, /<Smile size=\{22\}/);
    assert.match(composer, /const inlineImage = !allowMedia && Boolean\(onSubmitText\)/);
    assert.match(composer, /\{media && <>[\s\S]*?Attach a GIF[\s\S]*?Attach an image/);
    const response = read('resources/js/components/scenarios/GrowthChallengeResponse.tsx');
    assert.match(response, /<GrowthCommentComposer[\s\S]*?allowMedia=\{false\}/);
    assert.match(read('resources/js/components/community/GrowthCommentComposer.tsx'), /aria-label="Insert emoji"/);
    assert.doesNotMatch(response, /type="file"/);
});
test('scenario retains its root response endpoint, AI review and error handling', () => {
    const response = read('resources/js/components/scenarios/GrowthChallengeResponse.tsx');
    assert.match(response, /router.post\(\s*applicationUrl\('\/scenarios\/' \+ scenarioId \+ '\/responses'\),\s*\{ body, visibility \}/);
    assert.match(response, /onError: \(e\)/);
    assert.match(response, /onNetworkError:/);
    assert.match(scenario, /canRespond \? \(\s*<GrowthResponseForm/);
    assert.match(read('app/Http/Controllers/Scenario/ScenarioController.php'), /QueueDailyChallengeReview::dispatch/);
});
test('insight root comment retains request key and text validation limits', () => {
    assert.match(insight, /minLength=\{1\}/);
    assert.match(insight, /await submit\(body,intent.current.key,undefined,mentions\)/);
    assert.match(insight, /request_key:key/);
    assert.match(composer, /await onSubmitText\(\[body\.trim\(\), image\]\.filter\(Boolean\)\.join\('\\n'\), mentionPayload/);
});
test('sidebar badges share one blue style and retain original editorial variant', () => {
    const css = read('resources/css/pm-member-sidebar-restore.css');
    assert.match(css, /\.pm-member-restored-sidebar \.pm-dash-nav-link \.pm-member-ai-badge \{[\s\S]*?display: inline-flex;[\s\S]*?flex: 0 0 auto;[\s\S]*?white-space: nowrap;/);
    assert.doesNotMatch(css, /is-insight-ai/);
    assert.match(css, /\.pm-member-ai-badge \{[^}]*background: var\(--blue-soft\); color: var\(--blue\)/);
    assert.match(read('resources/js/components/dashboard/DashboardSidebar.tsx'), /hasAi && <AiBadge\/>/);
    assert.doesNotMatch(read('resources/js/components/pm/AiBadge.tsx'), /sidebar-insights|is-insight-ai/);
    assert.match(read('resources/js/components/trends/InsightActions.tsx'), /variant="editorial"/);
});
test('all scenario and insight save actions share filled bookmark and identical labels', () => {
    const action = read('resources/js/components/community/SaveContentAction.tsx');
    assert.match(action, /fill=\{saved \? 'currentColor' : 'none'\}/);
    assert.match(action, /saved \? 'Saved' : 'Save'/);
    assert.match(action, /aria-pressed=\{saved\}/);
    for (const source of [scenario, read('resources/js/components/scenarios/GrowthScenarioCard.tsx'), read('resources/js/components/trends/InsightActions.tsx')]) assert.match(source, /<SaveContentAction/);
});

test('saving insights does not insert another header action; saved tab remains available', () => {
    const actions = read('resources/js/components/trends/InsightActions.tsx');
    assert.doesNotMatch(actions, /View Reading List|pm-insight-reading-list-link/);
    assert.match(actions, /<SaveContentAction saved=\{bookmark.saved\}/);
    assert.match(actions, /onToggle=\{bookmark.toggle\}/);
    assert.match(actions, /setSaved\(result.saved\)/);
    assert.match(read('resources/js/pages/trends/Index.tsx'), /Saved insights/);
    assert.doesNotMatch(read('resources/css/pm-insights.css'), /pm-insight-reading-list-link/);
});

test('Insights heading and generated label share the blue badge palette', () => {
    const page=read('resources/js/pages/trends/Index.tsx');
    assert.equal((page.match(/<AiBadge\/>/g)||[]).length,2);
    assert.doesNotMatch(page, /<InsightBadge label="AI"/);
    assert.match(read('resources/css/pm-member-sidebar-restore.css'), /\.pm-member-ai-badge,\s*\.pm-member-restored-sidebar/);
    assert.match(read('resources/css/pm-insights.css'), /\.pm-insight-ai[^}]*color:var\(--blue\); background:var\(--blue-soft\)/);
});
test('text-only comment composer uses shared avatar alignment without changing media composers', () => {
    assert.match(composer, /!allowMedia \? ' pm-comment-compose--text-only'/);
    assert.match(read('resources/css/pm-comment-thread.css'), /\.pm-comment-compose > \.pm-avatar\s*\{[^}]*margin-block-start/);
});
