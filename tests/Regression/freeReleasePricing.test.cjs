// Render the real React comparison component against synthetic server props.
const {test}=require('node:test'), assert=require('node:assert/strict'), Module=require('node:module');
const fs=require('node:fs'), path=require('node:path'), React=require('react'), ts=require('typescript');
const html=require('react-dom/server').renderToStaticMarkup, h=React.createElement;
const dir=path.join(__dirname,'../../resources/js'), original=Module._load;
Module._load=function(id,parent,...rest){
  if(id==='@/lib/application-url') return {applicationUrl:s=>s};
  if(id==='lucide-react') return new Proxy({}, {get:()=>()=>null});
  if(id==='@inertiajs/react') return {Head:()=>null,Link:({href,children})=>h('a',{href},children),usePage:()=>({props:{auth:{user:null}},url:'/pricing'}),useForm:data=>({data,errors:{},processing:false})};
  if(id==='@/layouts/pm/OnboardingLayout') return {OnboardingLayout:({children})=>h('main',{},children)};
  if(id==='@/layouts/pm/PublicLayout') return {PublicLayout:({children})=>h('main',{},children)};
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
    assert.match(view,/Community Free/);assert.match(view,/<table[^>]+data-plan-count="1"/);assert.match(view,/Professional profile &amp; photo/);
    assert.match(view,/<th colSpan="2" scope="rowgroup">/);
    assert.doesNotMatch(view,/<strong>(?:Plus|Pro)<|pm-compare-recommended|pm-compare-duration|Proposed pricing|BDT|[?&]view=checkout/i);assert.deepEqual(actions,['free']);
  });
}
test('No visible plan means no fabricated plans, prices or calls to action',()=>{
  const actions=[];assert.match(render([],false,actions),/not currently available/);assert.deepEqual(actions,[]);
});

test('partial commercial catalog creates only available columns and actions',()=>{
  const actions=[],view=render([{name:'Community',code:'free',benefits:[],prices:[]},{name:'Professional',code:'pro',benefits:[],prices:[{months:1,amount_minor:12500,currency:'BDT'}]}],false,actions);
  assert.match(view,/data-plan-count="2"/);assert.match(view,/Professional<\/strong>/);assert.match(view,/BDT 125/);assert.match(view,/colSpan="3" scope="rowgroup"/);
  assert.doesNotMatch(view,/pm-compare-recommended|Get Plus/);assert.deepEqual(actions,['free','pro']);
});
test('guest public Pricing entry actually renders an editable feature matrix, registration and no checkout',()=>{
  const Pricing=require(path.join(dir,'pages/public/Pricing')).default;
  const copy=JSON.parse(JSON.stringify(require(path.join(dir,'data/compare-plans.json'))));
  copy.community.rows=[{label:'Approved community feature',description:'',icon:'FileText',free:'Approved access',plus:'NOT-PUBLISHED',pro:'NOT-PUBLISHED'}];
  copy.learning.enabled=false;
  const view=html(h(Pricing,{plans:[{code:'free',name:'Free',benefits:[],prices:[]}],content:copy}));
  assert.match(view,/Approved community feature/);assert.match(view,/Approved access/);assert.doesNotMatch(view,/NOT-PUBLISHED|Courses &amp; learning|href="[^"]*checkout/);assert.match(view,/href="\/register"/);
});

const previewPlans=[{code:'plus',name:'Plus membership',benefits:['Planned Plus access']},{code:'pro',name:'Pro membership',benefits:['Planned Pro access']}];
const freePlan={code:'free',name:'Free',benefits:['Community'],prices:[{months:1,amount_minor:0,currency:'BDT'}]};
test('published previews show names and feature comparison but never activation, pricing or checkout',()=>{
  const actions=[];
  const view=html(h(PricingComparisonContent,{plans:[freePlan],previewPlans,renderAction:code=>{actions.push(code);return h('span',{},code)}}));
  assert.match(view,/data-plan-count="3"/);assert.match(view,/Plus membership/);assert.match(view,/Pro membership/);
  assert.equal((view.match(/Coming soon/g)||[]).length,2);assert.equal((view.match(/Not available yet/g)||[]).length,2);
  assert.doesNotMatch(view,/pm-compare-duration|BDT|Proposed pricing|href="[^"]*checkout/);assert.deepEqual(actions,['free']);
});
test('signup previews are displayed as disabled radios with no amount or activation while Free is selected',()=>{
  const Signup=require(path.join(dir,'pages/auth/RegisterStep3')).default;
  const markup=html(h(Signup,{plans:[freePlan],previewPlans,temporaryAccessEnabled:false}));
  assert.match(markup,/Plus membership/);assert.match(markup,/Pro membership/);assert.match(markup,/Start with Free/);
  const radios=markup.match(/<input[^>]*type="radio"[^>]*>/g);
  assert.equal(radios.length,3);
  assert.match(radios.find(r=>r.includes('value="free"')),/checked/);
  for(const code of ['plus','pro']){const radio=radios.find(r=>r.includes('value="'+code+'"'));assert.match(radio,/disabled/);assert.doesNotMatch(radio,/checked/)}
  assert.doesNotMatch(markup,/Activate membership|Continue to payment|Monthly rate|Billed amount/);
});
