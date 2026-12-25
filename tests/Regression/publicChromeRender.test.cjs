// SSR route/flag checks for the actual React layout, header, footer, and visibility policy.
// Inertia supplies a fixture page; unrelated notification, reward and media UI is stubbed.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const render = require('react-dom/server').renderToStaticMarkup;
const root = path.resolve(__dirname, '../..');
const js = path.join(root, 'resources/js');
const h = React.createElement;
const identity = ({children}) => children;
let page;
const stubs = {
    '@inertiajs/react': {usePage: () => page, Link: ({href,children,as,method,...props}) => h(as || 'a', {href, ...props}, children)},
    '@/components/notifications/NotificationCenter': {NotificationCenterProvider: identity},
    '@/components/notifications/NotificationBell': {NotificationBell: () => null},
    '@/components/availability/PageAvailabilityBoundary': {PageAvailabilityBoundary: () => null},
    '@/components/home/v2/HomeHero': {HomeOfferBar: () => null},
    '@/components/rewards/RewardOfferDialog': {RewardOfferProvider: identity},
    '@/components/pm/PublicPageBanner': {PublicPageBannerContext: React.createContext(false), PublicPageBanner: () => null},
    './memberPublicLayoutLoader': {memberSiteHeader: () => () => h('nav',null,'member header'), memberPublicLayout: () => ({children}) => h('section',{'aria-label':'member workspace'},children)},
    './HomeSearch': {HomeSearch: () => null}, '@/components/pm/MemberFooter': {MemberFooter: () => null},
    'lucide-react': new Proxy({}, {get: () => () => h('svg')}),
};
const orig = Module._load;
Module._load = function(id,parent,...rest) {
    if (id in stubs) return stubs[id];
    if (id.endsWith('.css')) return {};
    if (id.startsWith('@/')) id = path.join(js,id.slice(2));
    return orig.call(this,id,parent,...rest);
};
for (const ext of ['.ts','.tsx']) Module._extensions[ext] = (mod,file) => {
    const source = fs.readFileSync(file,'utf8').replaceAll('import.meta.env','globalThis.__publicChromeViteFixture');
    const opts = {module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX, target:ts.ScriptTarget.ES2022, esModuleInterop:true};
    mod._compile(ts.transpileModule(source,{compilerOptions:opts}).outputText,file);
};
const {PublicLayout} = require(path.join(js,'layouts/pm/PublicLayout'));
const {GrowthLayout} = require(path.join(js,'layouts/pm/GrowthLayout'));
const {AuthPageFrame} = require(path.join(js,'layouts/pm/AuthPageFrame'));
const footer = {show_brand:true,show_legal:true,columns:[{title:'CMS', visible:true,links:[
    {label:'News from CMS',href:'/newsroom'},{label:'Community from CMS',href:'/community'},{label:'Terms from CMS',href:'/terms'},
]}, {title:'Unpublished column', visible:false, links:[{label:'Hidden from CMS',href:'/privacy'}]}],
    bottom_links:[], member_links:[], socials:[]};
function screen(prefix,url,component,layout,layoutProps={},props={}) {
    globalThis.__publicChromeViteFixture={VITE_PM_APPLICATION_PREFIX:prefix};
    page = {url:prefix+(url==='/' ? (prefix ? '' : '/') : url), component,
        props:{auth:{user:null}, pageVisibility:[], siteFooter:footer,...props}};
    return render(h(layout,layoutProps,h('strong',null,'ORIGINAL CONTENT')));
}
for (const prefix of ['', '/home']) {
    test('shared presentation, real current location and CMS controls at '+(prefix||'/'), () => {
        const home=screen(prefix,'/','public/Home',PublicLayout,{homePrototype:true});
        assert.match(home,/growth-nav/); assert.match(home,/aria-current="page">Home/);
        for (const [route,component,layout,active] of [
            ['/about','public/About',PublicLayout,null], ['/scenarios/alpha','scenarios/Show',GrowthLayout,'Daily Challenge'],
            ['/posts/123','community/PostShow',GrowthLayout,'Community'], ['/newsletter/story','newsletter/Show',GrowthLayout,'News &amp; Insights'],
        ]) {
            const markup=screen(prefix,route,component,layout);
            assert.match(markup,/class="pm-v2-header pmw-head growth-nav"/);
            assert.match(markup,/class="pm-v2-site-footer"/); assert.match(markup,/ORIGINAL CONTENT/);
            assert.equal((markup.match(/<footer\b/g)||[]).length,1);
            assert.ok(markup.includes('href="'+prefix+'/terms"')); assert.match(markup,/Terms from CMS/);
            assert.doesNotMatch(markup,/Hidden from CMS|aria-current="page">Home/);
            if(active) assert.ok(markup.includes('aria-current="location">'+active),route);
            const restricted=screen(prefix,route,component,layout,{},{
                growthNewsroomEnabled:false,pageVisibility:[{key:'community',paths:['/community'],title:'Community',reason:'Unavailable'}],
            });
            assert.doesNotMatch(restricted,/News from CMS|Community from CMS|>News &amp; Insights<|>Community</);
            assert.match(restricted,/Terms from CMS/);
        }
    });
    test('auth, authenticated Growth and dashboard layouts stay distinct at '+(prefix||'/'), () => {
        const auth = screen(prefix,'/login','auth/login',AuthPageFrame);
        // Guest sign-in shares the public header and footer used by the other public pages.
        assert.match(auth,/growth-auth-card/);assert.match(auth,/class="pm-v2-header pmw-head growth-nav[ "]/);assert.match(auth,/class="pm-v2-site-footer"/);
        assert.doesNotMatch(auth,/growth-expanded-nav/);assert.equal((auth.match(/<footer\b/g)||[]).length,1);
        for(const [path,user] of [['/membership',{id:1,name:'Member',onboarding_step:3}],['/community',{id:2,name:'Admin',is_admin:true}]]){
            const content=screen(prefix,path,'billing/GrowthMembership',GrowthLayout,{}, {auth:{user}});
            assert.doesNotMatch(content,/pm-growth-chrome-host|pm-v2-site-footer/);
            assert.match(content,user.is_admin ? /Administration/ : /Account menu/);
        }
        const privateContent=screen(prefix,'/learning','learning/Index',PublicLayout,{}, {auth:{user:{name:'Member',onboarding_step:3}},memberShell:{}});
        assert.match(privateContent,/member workspace/);assert.doesNotMatch(privateContent,/growth-nav|pm-v2-site-footer/);
    });
}
