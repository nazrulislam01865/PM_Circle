import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { publishingPreview } from '../../resources/js/components/admin/career-trends/schedule.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const defaults = { timezone: 'Asia/Dhaka', publish_day: '0', publish_time: '09:00', lead_hours: '24' };

test('weekly publishing preview calculates Bangladesh local draft and publish dates', () => {
    const result = publishingPreview(defaults, new Date('2026-11-24T06:00:00Z'));
    assert.equal(result.draft, 'Sat, 28 Nov · 9:00 AM');
    assert.equal(result.publish, 'Sun, 29 Nov · 9:00 AM');
    assert.equal(result.weekStart, '2026-11-23');
});
test('weekly publishing preview skips an elapsed lead-time window', () => {
    const result = publishingPreview(defaults, new Date('2026-11-28T04:00:00Z'));
    assert.equal(result.draft, 'Sat, 5 Dec · 9:00 AM');
    assert.equal(result.publish, 'Sun, 6 Dec · 9:00 AM');
});
test('schedule uses selected time zone, day, lead and time without an API', () => {
    const result = publishingPreview({ timezone: 'UTC', publish_day: '5', publish_time: '18:30', lead_hours: '48' }, new Date('2026-11-24T06:00:00Z'));
    assert.equal(result.draft, 'Wed, 25 Nov · 6:30 PM');
    assert.equal(result.publish, 'Fri, 27 Nov · 6:30 PM');
});
test('career trend settings reuse admin controls and preserve the secured editorial boundary', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    for (const title of ['Schedule & approval', 'Topics & audience', 'Generation template', 'AI integration', 'Research & source policy', 'Publishing preview']) assert.ok(page.includes(title));
    assert.match(page, /<AdminLayout/);
    assert.match(page, /<AdminChoice/);
    assert.match(page, /<AdminCreatableMultiChoice/);
    assert.match(page, /form\.put\('\/admin\/ai\/career-trends'/);
    assert.doesNotMatch(page, /localStorage|api_key\s*:/);
    const controller = read('app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php');
    assert.match(controller, /ai\.manage_editorial/);
    assert.match(controller, /lockForUpdate/);
    assert.match(controller, /career_trends\.settings\.update/);
    assert.match(read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php'), /ai\.manage_editorial/);
    assert.match(read('routes/web.php'), /Route::put\('\/career-trends'/);
    assert.match(read('resources/css/pm-career-trend-settings.css'), /var\(--pm-admin-settings-section-title\)/);
});


test('Career Trends leaves the shared admin shell unchanged', () => {
    const css = read('resources/css/pm-career-trend-settings.css');
    assert.doesNotMatch(css, /\.pm-admin-(sidebar|topbar|breadcrumb|content)\b/);
    assert.doesNotMatch(css, /\.pm-admin:has\(\.pm-career-settings\)\s*\{/);
    assert.doesNotMatch(read('resources/js/pages/admin/CareerTrendSettings.tsx'), /breadcrumb=\{/);
});
test('topics and target levels accept typed values and search master data', () => {
    const component = read('resources/js/components/admin/AdminCreatableMultiChoice.tsx');
    assert.match(component, /event.key === 'Enter'/);
    assert.match(component, /query.trim\(\)/);
    assert.match(component, /normalized\(option.label\).includes\(term\)/);
    const validation = read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php');
    assert.match(validation, /'max:500'/);
    assert.match(validation, /'distinct:ignore_case'/);
    const controller = read('app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php');
    assert.match(controller, /HomepageMasterData::options\(categories:/);
    assert.match(controller, /career_trend_topic/);
    assert.match(controller, /career_trend_target_level/);
});
test('provider is pinned for queued Trends requests, test is metered and never publishes', () => {
    const gateway = read('app/Domain/AI/Services/AiGateway.php');
    assert.match(gateway, /CareerTrendSettings::class\)->get\(\)\['ai_provider'\]/);
    assert.match(gateway, /'provider' => \$provider/);
    const execution = read('app/Domain/AI/Services/AiExecutionService.php');
    assert.match(execution, /\$route\['provider'\] === 'gemini' && \$request->feature_code !== 'trend_draft'/);
    assert.match(execution, /'gemini' => app\(.*GeminiTrendProvider::class\)/);
    assert.match(execution, /routing_snapshot/);
    const connection = read('app/Domain/AI/Services/TrendAiConnection.php');
    assert.match(connection, /'subject_type' => 'trend_connection_test'/);
    assert.match(connection, /AiBudgetService::class\)->reserve/);
    assert.match(connection, /ExecuteAiRequest::dispatch/);
    assert.doesNotMatch(connection, /DB::table\('ai_editorial_drafts'\)/);
    assert.match(connection, /where\('subject_id', \$actorId\)/);
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const shared = read('resources/js/components/admin/ai/SettingsShared.tsx');
    assert.match(page, /<ConnectionPanel[^>]*inline feature="career-trends"/);
    assert.match(shared, /while \(result.pending/);
    assert.match(shared, /JSON.stringify\(\{ provider: trendProvider \}\)/);
    assert.match(shared, /career-trends\/connection-test/);
    assert.match(read('resources/js/components/admin/ai/ConnectionControls.tsx'), /connection.code === 'NOT_TESTED' \? 'Assigned · Test required'/);
    assert.match(read('routes/web.php'), /career-trends\/connection-test\/\{uuid\}/);
});


test('Career Trends separates setup, reports and run history', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const reports = read('resources/js/pages/admin/CareerTrendReports.tsx');
    for (const tab of ['schedule', 'content', 'ai', 'history']) assert.ok(page.includes(`'${tab}'`));
    for (const title of ['Schedule & approval', 'Topics & audience', 'Generation template', 'Cover image', 'AI integration', 'Quality checks', 'Publishing preview']) assert.ok(page.includes(title));
    assert.match(page, /<EditorialImageConnectionPicker/);
    assert.match(reports, /<TrendDraftWorkspace/);
    assert.match(read('resources/js/layouts/admin/AdminLayout.tsx'), /pm-admin-trend-submenu/);
    const controller = read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php');
    assert.match(controller, /simplePaginate\(15/);
    assert.match(controller, /ai\.manage_editorial/);
    assert.match(controller, /lockForUpdate/);
    assert.match(controller, /INSUFFICIENT_SOURCES/);
    const workspace = read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
    assert.match(workspace, /document\.visibilityState/);
    assert.match(workspace, /controller\.abort/);
    assert.match(workspace, /Countdown/);
});


test('Career Trends setup has scoped single focus ring and sticky actions on all setup tabs', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const css = read('resources/css/pm-career-trend-settings.css');
    const history = read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
    assert.doesNotMatch(page, /headingAction=/);
    assert.match(page, /className="pm-trend-setup-savebar"/);
    assert.match(page, /type="submit" className="pm-admin-button pm-admin-button-primary"/);
    assert.match(page, /tab==='ai'&&actions/);
    assert.match(page, /<SourceReadiness[^>]*actions=\{saveButton\}/);
    assert.match(history, /history \? <div className="pm-dc-section-heading"[\s\S]*?button\('Refresh',reload\)/);
    assert.match(history, /history&&<div className="pm-trend-setup-savebar[^>]*>[\s\S]*?button\('Previous'/);
    assert.match(css, /\.pm-trend-setup \.pm-trend-setup-savebar \{[\s\S]*?position: sticky;[\s\S]*?bottom: env/);
    assert.match(css, /\.pm-admin-creatable-control:focus-within \{[\s\S]*?outline: 2px solid var\(--focus\)/);
    assert.match(css, /\.pm-admin-creatable-control > input[^}]*outline: none;/);
});
test('Career Trends uses the Daily Challenge inline connection and image settings without cross-feature writes', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const shared = read('resources/js/components/admin/ai/SettingsShared.tsx');
    const daily = read('resources/js/pages/admin/DailyChallenge.tsx');
    assert.match(page, /<ConnectionPanel[^>]*feature="career-trends" trendProvider=\{settings.ai_provider\}/);
    assert.doesNotMatch(page, /!providerChanged && <ConnectionPanel/);
    assert.match(shared, /feature === 'career-trends' \? \[\{ value: 'trend_draft'/);
    assert.match(shared, /isTrend \? '\/admin\/ai\/career-trends\/connection-test' :/);
    assert.match(page, /<EditorialImageConnectionPicker sharedWith="Daily Challenge"/);
    assert.match(page, /<EditorialCoverSettings compact id="trend"/);
    assert.match(daily, /<EditorialCoverSettings compact id="daily"/);
    assert.doesNotMatch(page, /daily-challenge\/workspace|<ConnectionDialogContent|<IntegrationCard/);
});


test('prototype source settings precede only required safeguards', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    assert.match(page, /<SettingsPanel title="Data Source & Crawler Configuration">/);
    assert.match(page, /<SettingsDisclosure title="Advanced source safeguards"/);
    assert.match(page, /form\.data\.rss_enabled\|\|errorFor\('rss_urls'\)/);
    assert.match(page, /<SettingsDisclosure title="Research budget and retries"/);
    for (const key of ['rss_enabled','rss_urls','crawl_frequency','research_max_tool_calls','research_daily_limit','preferred_domains','excluded_domains','research_attempts']) assert.ok(page.includes(key));
    assert.doesNotMatch(page, /research_tool_price_usd|research_reserve_usd|pricingReady/);
});

test('generation and section guidance share one panel, followed by research and quality checks', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const content = page.slice(page.indexOf("{tab === 'content' &&"), page.indexOf("{tab === 'ai' &&"));
    assert.deepEqual([...content.matchAll(/<SettingsPanel title="([^"]+)"/g)].map(match => match[1]), [
        'Topics & audience', 'Generation template', 'Research & source policy', 'Quality checks',
    ]);
    const generation = content.slice(content.indexOf('<SettingsPanel title="Generation template">'), content.indexOf('<SettingsPanel title="Research & source policy">'));
    assert.match(generation, /<h3>Section generation instructions<\/h3>/);
    assert.match(generation, /sectionGuidance\.map\(\(\[key, label\]\)/);
    assert.equal((generation.match(/<\/SettingsPanel>/g) ?? []).length, 1);
    const research = content.slice(content.indexOf('<SettingsPanel title="Research & source policy">'), content.indexOf('<SettingsPanel title="Quality checks">'));
    assert.match(research, /choice\('lookback_days','Source freshness'\)/);
    assert.match(research, /choice\('minimum_sources','Minimum sources'\)/);
    assert.match(research, /<SettingsDisclosure title="Advanced options"/);
});
