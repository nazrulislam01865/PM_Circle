// Render the real React comparison component against synthetic server props.
const {test}=require('node:test'), assert=require('node:assert/strict'), Module=require('node:module');
const fs=require('node:fs'), path=require('node:path'), React=require('react'), ts=require('typescript');
const html=require('react-dom/server').renderToStaticMarkup, h=React.createElement;
const dir=path.join(__dirname,'../../resources/js'), original=Module._load;
Module._load=function(id,parent,...rest){
  if(id==='@/lib/application-url') return {applicationUrl:s=>s};
  if(id==='lucide-react') return new Proxy({}, {get:()=>()=>null});
  if(id==='@inertiajs/react') return {usePage:()=>({props:{},url:'/pricing'})};
  if(id.startsWith('@/')) id=path.join(dir,id.slice(2));
  if(id.endsWith('.css')) return {};
  return original.call(this,id,parent,...rest);
};
for(const ext of ['.ts','.tsx']) Module._extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const {PricingComparisonContent}=require(path.join(dir,'components/billing/PricingComparisonContent'));
const render=(plans, memberView, actions=[])=>html(h(PricingComparisonContent,{plans,memberView,renderAction:code=>{actions.push(code);return h('span',{},code);}}));
for(const memberView of [false,true]){
  test((memberView?'Member':'Guest')+' Free catalog uses real Free name with no paid actions, prices or fallback columns',()=>{
    const actions=[],view=render([{name:'Community Free',code:'free',benefits:[],prices:[{months:1,amount_minor:0,currency:'BDT'}]}],memberView,actions);
    assert.match(view,/Community Free/);assert.doesNotMatch(view,/Plus|Proposed pricing|month|payment|checkout|BDT/i);assert.deepEqual(actions,['free']);
  });
}
test('No visible plan means no fabricated plans, prices or calls to action',()=>{
  const actions=[];assert.match(render([],false,actions),/not currently available/);assert.deepEqual(actions,[]);
});
