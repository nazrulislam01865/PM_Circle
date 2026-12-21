const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const defaults = require('../../resources/js/data/member-directory.json');
const h = React.createElement;
const empty = () => null;
const passthrough = ({children}) => children;
const component = rel => {
    const file = path.join(__dirname, '../../resources/js/pages/members', rel+'.tsx');
    const mod = new Module(file, module);
    mod.require = id => ({
        '@inertiajs/react': {Head: empty, Link: ({href, children}) => h('a',{href},children), usePage: () => ({props:{}})},
        '@/lib/application-url': {applicationUrl: url => url},
        '@/layouts/pm/PublicLayout': {PublicLayout: passthrough}, '@/layouts/pm/GrowthLayout': {GrowthLayout: passthrough},
        '@/components/pm/PublicPageBanner': {LegacyPageHeading: passthrough},
        '@/components/pm/PMDropdown': {PMDropdown: ({placeholder}) => h('span', null, placeholder)},
    }[id] ?? (id.startsWith('@/components/') || id === 'lucide-react' ? new Proxy({}, { get: () => empty }) : require(id)));
    mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
    return mod.exports.default;
};
const Directory = component('Directory'), Unavailable = component('Unavailable');
test('directory retains the original default search, heading, and safe private profile notices; custom labels and real directory members render', () => {
    const filterOptions = {roles:[],industries:[],locations:[]};
    const filters = {role:'',industry:'',location:'',tab:'all',sort:'recent'};
    const props = {content:defaults,members:{data:[],links:[]},search:'',filters,filterOptions};
    assert.match(renderToStaticMarkup(h(Directory,props)), />Members<.*Search by name or role.*No members found/);
    assert.match(renderToStaticMarkup(h(Unavailable,{content:defaults})), /public profile is not available/);
    const content = structuredClone(defaults);
    content.banner.title = 'Our people';
    content.filters.searchLabel = 'Find a project specialist';
    content.unavailable.guestText = 'This page is unavailable';
    const member = {id:19,name:'Visible Member',profile:{role:'Delivery lead'},plan:'free',followers_count:15,contributions_count:1};
    const html = renderToStaticMarkup(h(Directory,{...props,content,members:{data:[member],links:[]}}));
    for (const marker of ['Our people','aria-label="Find a project specialist"','Visible Member','Delivery lead','/members/19','15 followers']) assert.ok(html.includes(marker),marker);
    assert.match(renderToStaticMarkup(h(Unavailable,{content})), /This page is unavailable/);
});
