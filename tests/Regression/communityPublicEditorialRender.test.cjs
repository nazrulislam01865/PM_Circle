const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const defaults = require('../../resources/js/data/community-public.json');
const h = React.createElement;
const empty = () => null;
const stubs = {
    '@inertiajs/react': { Head: empty, Link: ({href, children, ...props}) => h('a', {href, ...props}, children), usePage: () => ({props:{auth:{user:null}}}) },
    '@/lib/application-url': {applicationUrl: url => url},
    '@/layouts/pm/GrowthLayout': {GrowthLayout: ({children}) => children},
    '@/components/availability/pageVisibility': {usePageVisibility: () => ({available: () => true})},
    '@/components/community/PostAuthorLinks': {postAuthorHref: () => null},
    '../PostAuthorLinks': {postAuthorHref: () => null},
    '../postAppearance': {communityPostByline: () => '', formatName: value => value},
    '@/hooks/community/usePostCheckFeed': {usePostCheckFeed: postChecks => ({postChecks})},
    '@/hooks/community/useFeedScopeCounts': {useFeedScopeCounts: counts => ({counts})},
    '@/hooks/community/useSlidingFeed': {useSlidingFeed: page => ({items:page.data})},
};
function load(rel) {
    const file = path.resolve(__dirname, '../../resources/js', rel);
    const mod = new Module(file, module);
    mod.require = id => stubs[id] ?? (id === '@/components/community/growth/GrowthAside'
        ? load('components/community/growth/GrowthAside.tsx')
        : id === '@/components/community/growth/CommunityDiscussionSection'
            ? load('components/community/growth/CommunityDiscussionSection.tsx')
        : id === './DiscussionRow'
            ? load('components/community/growth/DiscussionRow.tsx')
        : id === '@/components/community/FeedFilters'
            ? load('components/community/FeedFilters.tsx')
        : id.startsWith('@/components/') || id.startsWith('./Growth') || id === 'lucide-react'
            ? new Proxy({}, { get: () => empty }) : id.endsWith('.css') ? {} : require(id));
    mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{
        jsx:ts.JsxEmit.ReactJSX, module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022,
    }}).outputText, file);
    return mod.exports;
}
const Feed = load('pages/community/Feed.tsx').default;
const Reader = load('pages/community/PostShow.tsx').default;
const scenario = {slug:'current-challenge',title:'Real current challenge'};
const story = {slug:'published-report',title:'Real published report'};
const feedProps = {posts:{data:[]},todayScenario:scenario,growthNews:story,activeTopic:'All',growthFilters:{tag:'',sort:'newest'},growthTopics:['Project planning'],growthFormats:[],feedTab:'all',feedScopeCounts:{}};
const post = {id:77,title:'Real member post',body:'Post body',is_anonymous:true,author:{name:'Must not render private author panel'},comments_count:0};
test('default guest photo and search labels stay unchanged; uploaded hero and edited chrome render without replacing related content', () => {
    const baseline = renderToStaticMarkup(h(Feed,{...feedProps, content: defaults}));
    assert.match(baseline, /\/images\/growth\/community\/community-team.webp/);
    assert.match(baseline, /aria-label="Search posts"/);
    assert.match(baseline, />Community</);

    const content = structuredClone(defaults);
    Object.assign(content.banner, {title:'New hero heading', image:'/storage/homepage/community-banner.webp', imageAlt:'New hero alt'});
    content.filters.searchLabel = 'Search the Community';
    content.feed.startLabel = 'Begin a discussion';
    const html = renderToStaticMarkup(h(Feed,{...feedProps, content}));
    for (const marker of ['New hero heading', '/storage/homepage/community-banner.webp', 'alt="New hero alt"', 'aria-label="Search the Community"', 'Begin a discussion']) assert.ok(html.includes(marker), marker);
    assert.doesNotMatch(html, /community-team\.webp/);
});
test('reader chrome and guidelines use admin copy but omit the anonymous author panel', () => {
    const content=structuredClone(defaults);
    content.reader.discussionTitle='Updated conversation';
    content.guidelines.title='Updated guidelines';
    content.guidelines.description='<img src=x>'; // Pass as text even if a CMS value contains markup.
    const html = renderToStaticMarkup(h(Reader,{content,post,comments:{data:[]},todayScenario:scenario,growthNews:story}));
    for (const marker of ['Updated conversation', 'Updated guidelines', '&lt;img src=x&gt;', 'Real current challenge','Real published report']) assert.ok(html.includes(marker), marker);
    assert.doesNotMatch(html, /<img src=x>|Must not render private author panel/);
});
