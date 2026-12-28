// Exercise rendered editorial values without a browser; only page-shell/services are stubbed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const defaults = require('../../resources/js/data/daily-challenge.json');
const h = React.createElement;
let member = false;
let overviewModule;
const passthrough = ({ children }) => children;
const empty = () => null;
// The reader delegates its configurable discussion heading to the real shared shell.
const shellPath = path.resolve(__dirname, '../../resources/js/components/community/growth/CommunityDiscussionSection.tsx');
const shellModule = new Module(shellPath, module);
shellModule.require = id => id.endsWith('.css') ? {} : require(id);
shellModule._compile(ts.transpileModule(fs.readFileSync(shellPath, 'utf8'), {compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS,
}}).outputText, shellPath);
function loadPage(name) {
    const filename = path.resolve(__dirname, '../../resources/js/pages/scenarios', name + '.tsx');
    const mod = new Module(filename, module);
    const stubs = {
        '@/components/community/growth/CommunityDiscussionSection': shellModule.exports,
        ...(name === 'Index' ? { '@/components/scenarios/MemberChallengeOverview': overviewModule } : {}),
        '@inertiajs/react': { Head: empty, Link: ({ href, children, ...props }) => h('a', { href, ...props }, children) },
        '@/lib/application-url': { applicationUrl: url => url },
        '@/hooks/use-application-page': { useApplicationPage: () => ({ props: {auth: {user: member ? {id: 2, onboarding_step: 3} : null}, memberShell: member} }) },
        '@/components/availability/pageVisibility': { usePageVisibility: () => ({ available: () => true }) },
        '@/layouts/pm/GrowthLayout': { GrowthLayout: passthrough },
        '@/components/growth/WeekCalendar': { WeekCalendar: ({ title }) => h('h3', null, title) },
        '@/components/scenarios/useScenarioDeadline': { useScenarioClosed: () => false },
        '@/components/scenarios/useScenarioBookmark': { useScenarioBookmark: () => ({}) },
    };
    mod.require = id => stubs[id] ?? (id.startsWith('@/components/') || id === 'lucide-react'
        ? new Proxy({}, { get: () => empty }) : id.endsWith('.css') ? {} : require(id));
    mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    }}).outputText, filename);
    return mod.exports.default;
}
// The member overview is real too: it renders the admin's progress and featured labels.
const overviewPath = path.resolve(__dirname, '../../resources/js/components/scenarios/MemberChallengeOverview.tsx');
const overview = new Module(overviewPath, module);
overview.require = id => id === '@inertiajs/react' ? { Link: ({ href, children, ...props }) => h('a', { href, ...props }, children) }
    : id === '@/lib/application-url' ? { applicationUrl: url => url }
    : id === 'lucide-react' ? new Proxy({}, { get: () => () => null })
    : id === './useScenarioBookmark' ? { useScenarioBookmark: () => ({}) }
    : id === '@/components/growth/WeekCalendar' ? { WeekCalendar: empty, useDayRollover: () => {} }
    : id === '@/components/community/SaveContentAction' || id === './ScenarioImage' ? { SaveContentAction: empty, ScenarioImage: empty }
    : require(id);
overview._compile(ts.transpileModule(fs.readFileSync(overviewPath, 'utf8'), {compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
}}).outputText, overviewPath);
overviewModule = overview.exports;
const List = loadPage('Index'), Reader = loadPage('Show');
const scenario = { id: 77, title: 'Real published headline', summary: 'Real published summary', slug: 'real-story',
    topics: ['Schedule'], minutes: 13, published_at: '2026-12-20T15:00:00Z', status: 'published',
    situation: 'Real narrative.\n\nWhich task comes first?', known_facts: [] };
const content = structuredClone(defaults);
for (const [part, fields] of Object.entries(content))
    for (const key of Object.keys(fields)) fields[key] = part + '_' + key;
const listProps = { content, scenarios: { data: [], total: 0, current_page: 1, last_page: 1 },
    topics: [], levels: [], todaySlug: null, featured: scenario, week: [],
    progress: { completed: 7, average: 83, streak: 2 }, filters: {search: '', tab: 'library', sort: 'latest', time: 'all', status: 'all'} };
test('challenge list renders admin copy around real features and discriminates member-only sections', () => {
    member = false;
    const html = renderToStaticMarkup(h(List, listProps));
    for (const label of ['banner_title','featured_label','featured_startLabel','practice_title','response_joinLabel','week_title','library_title','filters_searchLabel','Real published headline','Real published summary','13 min'])
        assert.ok(html.includes(label), label);
    assert.ok(!html.includes('featured_emptyTitle') && !html.includes('progress_title'));
    // Signed-out visitors get the calendar without completions, and no completion filter.
    assert.ok(!html.includes('>Completed<') && !html.includes('filters_completeLabel'));
    assert.match(html, /href="\/scenarios\/real-story"/);
    member = true;
    assert.match(renderToStaticMarkup(h(List, listProps)), /progress_title/);
    member = false;
    const emptyHtml = renderToStaticMarkup(h(List, {...listProps, featured: null}));
    assert.match(emptyHtml, /featured_emptyTitle/);
    assert.doesNotMatch(emptyHtml, /Real published headline/);
});
test('challenge reader preserves published story and real prompt while rendering changed section labels', () => {
    member = false;
    const html = renderToStaticMarkup(h(Reader, {content, scenario, responses: {data: []}, ownAnswer: null, related: []}));
    for (const label of ['detail_situationTitle','response_guestText','response_loginLabel','discussion_title','detail_takeawayTitle','Which task comes first?','Real narrative.'])
        assert.ok(html.includes(label), label);
    assert.doesNotMatch(html, /detail_fallbackPrompt/);
});

test('uploaded featured decoration applies only when a real scenario cover is absent', () => {
    const cms = structuredClone(defaults);
    cms.featured.image = '/storage/homepage/qa-decorative.png';
    const html = (featured) => renderToStaticMarkup(h(List, {...listProps, content:cms, featured}));
    assert.match(html(scenario), /qa-decorative\.png/);
    assert.doesNotMatch(html({...scenario,cover_image_path:'scenario-covers/real-record.webp'}), /qa-decorative\.png/);
    assert.doesNotMatch(html(null), /qa-decorative\.png/);
});
