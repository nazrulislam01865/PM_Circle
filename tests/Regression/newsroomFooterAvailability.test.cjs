const {test} = require('node:test'), assert = require('node:assert/strict'), Module = require('node:module');
const fs = require('node:fs'), path = require('node:path'), React = require('react'), ts = require('typescript');
const html = require('react-dom/server').renderToStaticMarkup;
const dir = path.resolve(__dirname, '../../resources/js'), original = Module._load;
let gate;
Module._load = function(id,parent,...rest) {
    if(id==='@/lib/application-url') return {applicationUrl:s=>s,canonicalPath:s=>s.replace(/^\/home(?=\/|$)/,'')};
    if(id==='@/hooks/use-application-page') return {useApplicationPage:()=>({props:{growthNewsroomEnabled:gate}})};
    if(id==='@/hooks/use-primary-navigation-link') return {usePrimaryNavigationLink:()=> 'a'};
    if(id==='@/components/availability/pageVisibility') return {usePageVisibility:()=>({available:()=>true})};
    if(id==='@/components/pm/Brand') return {};
    if(id==='lucide-react') return new Proxy({}, {get:()=>()=>null});
    if(id.startsWith('@/')) id=path.join(dir,id.slice(2));
    return original.call(this,id,parent,...rest);
};
for(const ext of ['.ts','.tsx']) Module._extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const {FooterAnchor}=require(path.join(dir,'components/pm/FooterIdentity'));
const render=(href)=>html(React.createElement(FooterAnchor,{href},'label'));
test('disabled newsletter hides canonical and mounted legacy Newsroom routes and keeps unrelated/external links',()=>{
    gate=false;
    for(const href of ['/newsroom','/home/newsroom/a?x=1','/newsletter/abc#top']) assert.equal(render(href),'',href);
    for(const href of ['/newsroom-other','/learning','https://example.org/newsroom']) assert.ok(render(href).includes('href='),href);
});
test('enabled or missing newsletter gate preserves configured Newsroom links',()=>{
    for(const value of [true,undefined]){
        gate=value;
        for(const href of ['/newsroom','/home/newsroom/a?x=1','/newsletter/abc#top']) assert.ok(render(href).includes('href='),href);
    }
});
