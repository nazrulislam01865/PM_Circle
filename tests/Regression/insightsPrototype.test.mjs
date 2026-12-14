import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trendArticleHref } from '../../resources/js/data/pm-trends.ts';
const read = (file) => readFileSync(new URL(`../../${file}`,import.meta.url),'utf8');
test('Insights canonical routes preserve legacy URL access',()=>{
 assert.equal(trendArticleHref('example-report'),'/insights/example-report');
 const routes=read('routes/application.php');
 assert.match(routes,/Route::get\('\/insights',/);
 assert.match(routes,/Route::get\('\/pm-trends\/\{path\?\}',/);
 assert.match(routes,/Route::get\('\/insight-reports',/);
 assert.match(routes,/Route::get\('\/insights\/drafts',/);
});
test('list and details use shared article engagement and labels',()=>{
 const row=read('resources/js/components/trends/TrendShared.tsx');
 const show=read('resources/js/pages/trends/Show.tsx');
 for(const source of [row,show]){assert.match(source,/InsightActions/);assert.match(source,/InsightLabels/);}
 const actions=read('resources/js/components/trends/InsightActions.tsx');
 assert.match(actions,/ReactionPicker/);assert.match(actions,/SocialShareDialog/);assert.match(actions,/\/bookmark/);
 assert.doesNotMatch(actions,/localStorage/);
 assert.match(show,/InsightDiscussion/);assert.match(show,/InsightSidebar/);
});
test('persistent interactions require authentication and preserve editorial data',()=>{
 const routes=read('routes/application.php');
 assert.match(routes,/\['auth','pm.member','verified','pm.onboarded'/);
 const migration=read('database/migrations/2026_12_14_140000_create_insight_engagement_tables.php');
 for(const table of ['trend_reactions','trend_bookmarks','trend_comments','trend_comment_likes','trend_comment_reports','trend_subscribers','trend_digest_deliveries'])assert.ok(migration.includes(table));
 assert.match(migration,/unique\(\['article_id','user_id', 'request_key'\]/);
 assert.match(read('app/Http/Controllers/PublicSite/ContentPagesController.php'),/InsightEngagement::hydrate/);
});
test('weekly digest is scheduled and deduplicated',()=>{
 assert.match(read('routes/console.php'),/weeklyOn\(1,'08:00'\)->timezone\('Asia\/Dhaka'\)/);
 const job=read('app/Jobs/DeliverInsightWeekly.php');
 assert.match(job,/insertOrIgnore/);assert.match(job,/email_verified_at/);assert.match(job,/trend_subscribers/);
});
