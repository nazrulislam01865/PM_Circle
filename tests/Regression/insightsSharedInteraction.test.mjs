import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
test('Insights and Daily Challenge reuse shared discussion input, reply composer and reaction actions', () => {
    const insight = read('resources/js/components/trends/InsightDiscussion.tsx');
    const challenge = read('resources/js/pages/scenarios/Show.tsx');
    for (const source of [insight, challenge]) for (const component of ['CommentComposer','CommentEngagementActions']) assert.match(source, new RegExp(`<${component}\\b`));
    assert.match(insight, /<CommentThreadEntry/);
    assert.match(insight, /pm-thread-branch/);
    assert.match(insight, /replyToUserId=\{comment.author.id\}/);
    assert.match(insight, /comment.id\}\/reactions/);
    assert.match(read('resources/js/components/trends/InsightActions.tsx'), /<EngagementActionBar/);
});
test('comment reactions retain old likes and validate selected types', () => {
    const migration=read('database/migrations/2026_12_14_153000_extend_insight_comment_engagement.php');
    assert.match(migration, /string\('type', 32\)->default\('like'\)/);
    assert.match(migration, /json\('mentions'\)->nullable/);
    const controller=read('app/Http/Controllers/PublicSite/InsightInteractionController.php');
    assert.match(controller,/Rule::in\(ReactionIconCatalog::activeTypes\(\)\)/);
    assert.match(controller,/CommentMentions::resolve/);
    assert.match(controller,/rootId: \$parent/);
    assert.match(read('app/Domain/Trends/InsightEngagement.php'), /'viewer_reaction'=>\$mine->get/);
});
test('saved tab uses the private bookmark filter and standard tab styles', () => {
    const list=read('resources/js/pages/trends/Index.tsx');
    assert.match(list,/Saved insights/);assert.match(list,/pm-workspace-tabs/);assert.match(list,/onBookmarkChanged/);
    assert.match(read('app/Http/Controllers/PublicSite/ContentPagesController.php'),/DB::table\('trend_bookmarks'\)->where\('user_id',\$request->user\(\)->id\)/);
});
test('subscription records are visible only in the protected admin area', () => {
    const routes=read('routes/application.php');
    assert.ok(routes.indexOf("Route::get('/insight-reports/subscribers'")>routes.indexOf("Route::middleware(['auth', 'pm.admin', 'verified'])->prefix('admin')"));
    assert.match(read('app/Http/Controllers/Admin/TrendReportController.php'), /DB::table\('trend_subscribers as s'\)->join\('users as u'/);
    assert.match(read('resources/js/pages/admin/InsightSubscribers.tsx'), /LinkedPagination/);
});
test('sidebar scrolls with page and AI tags reuse the navigation badge', () => {
    const css=read('resources/css/pm-insights.css');
    assert.match(css,/\.pm-insight-sidebar \{ position:static; max-height:none; overflow:visible/);
    assert.doesNotMatch(css,/\.pm-insight-sidebar\s*\{[^}]*overflow-y:auto/);
    assert.match(read('resources/js/components/trends/InsightActions.tsx'),/<AiBadge label=\{label\}/);
    assert.match(read('resources/js/components/dashboard/DashboardSidebar.tsx'),/import \{ AiBadge \}/);
    assert.match(read('resources/css/pm-comment-thread.css'),/\.pm-comment-compose-field \{/);
});
test('overview reads actual article metadata and source absence is not fabricated', () => {
    const sidebar=read('resources/js/components/trends/InsightSidebar.tsx');
    for(const field of ['category','classification','readMinutes','date'])assert.match(sidebar,new RegExp(`article\\.${field}`));
    assert.match(sidebar,/<InsightSources article=\{article\}/);
    assert.match(read('resources/js/components/trends/InsightActions.tsx'), /titles.length \? titles.join\(', '\) : 'Not specified'/);
});
