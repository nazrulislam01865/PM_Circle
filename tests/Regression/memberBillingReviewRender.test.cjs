// Render actual billing/support components with synthetic server props and without a payment provider.
const {test}=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const fs=require('node:fs'),path=require('node:path'),React=require('react'),ts=require('typescript');
const render=require('react-dom/server').renderToStaticMarkup,h=React.createElement;
const dir=path.join(__dirname,'../../resources/js');
let page={url:'/',props:{auth:{user:null}}},prefix='';
const original=Module._load;
Module._load=function(id,parent,...rest){
  if(id==='lucide-react')return new Proxy({}, {get:()=>()=>null});
  if(id==='@inertiajs/react')return {Head:()=>null,usePage:()=>page,Link:({children,href,...p})=>h('a',{href,...p},children),
    useForm:data=>({data,errors:{},processing:false,progress:null,setData(){},post(){throw Error('No writes in rendering tests');}})};
  if(id==='@/layouts/pm/GrowthLayout')return {GrowthLayout:({children,mainClassName})=>h('main',{className:mainClassName},children)};
  if(id==='@/lib/application-url')return {applicationUrl: s=>prefix+s};
  if(id.endsWith('.css'))return {};
  if(id.startsWith('@/'))id=path.join(dir,id.slice(2));
  return original.call(this,id,parent,...rest);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const Billing=require(path.join(dir,'pages/billing/MemberBilling')).default;
const Membership=require(path.join(dir,'pages/billing/GrowthMembership')).default;
const {SupportQuestions}=require(path.join(dir,'components/billing/LaunchPanels'));
const uuid='a02b20e8-64c5-4066-b8ab-d5b0f6f9dc72';
const item={uuid,product_type:'membership',status:'pending',currency:'BDT',amount_minor:49900,created_at:'2026-12-21 11:30:00'};
test('review shows saved catalog term and honest disabled provider, never offers a simulated outcome',()=>{
 const html=render(h(Billing,{view:'checkout',selectedMonths:3,checkoutConfigured:false,selectedPlan:{name:'Plus',code:'plus',prices:[{months:1,amount_minor:49900,currency:'BDT'},{months:3,amount_minor:149700,currency:'BDT'}]}}));
 assert.match(html,/Plus checkout/);assert.match(html,/1,497/);assert.match(html,/Paid checkout is not configured/);assert.doesNotMatch(html,/Simulate checkout|name="card"|activate.*demo/i);
 assert.match(render(h(Billing,{view:'checkout',selectedPlan:null,selectedMonths:3,checkoutConfigured:false})),/No checkout found/);
});
test('status comes from the actual order and no grant/action is exposed',()=>{
 const base={view:'checkout-result',order:item};
 for(const [status,label] of [['pending','Pending'],['paid','Paid'],['refunded','Refunded'],['initiation_unknown','Awaiting confirmation']]){
   const html=render(h(Billing,{...base,order:{...item,status}}));
   assert.match(html,new RegExp('<strong>'+label+'</strong>'));assert.doesNotMatch(html,/activate|Simulate/i);
 }
 assert.match(render(h(Billing,{view:'checkout-result',order:null})),/No checkout found/);
});
test('billing links respect mounted app and pagination; empty status is truthful',()=>{
 prefix='/home';
 const props={view:'billing',currentPlan:{name:'Free',source:'none',ends_at:null,status:'free'},orders:[item],page:2,hasMore:true};
 const html=render(h(Billing,props));
 assert.match(html,new RegExp('href="/home/membership\\?view=checkout-result&amp;order='+uuid+'"'));assert.match(html,/Checkout history pages/);assert.match(html,/Next/);
 assert.match(render(h(Billing,{...props,orders:[],page:1,hasMore:false})),/No payment orders/);prefix='';
});
test('support question disclosures reference real member/guest destinations',()=>{
 const guest=render(h(SupportQuestions,{guest:true})); const member=render(h(SupportQuestions));
 assert.equal((guest.match(/<details/g)||[]).length,3);assert.match(guest,/href="\/login"/);assert.match(member,/href="\/membership\?view=billing"/);assert.doesNotMatch(guest,/SUP-|simulate/i);
});
test('membership shows real plan names, catalog prices and published comparison columns',()=>{
 const plans=[{code:'free',name:'Starter',prices:[],benefits:['Read published courses']},
   {code:'pro',name:'Professional',prices:[{months:1,amount_minor:69900,currency:'BDT'}],benefits:[]}];
 const content=require(path.join(dir,'data/compare-plans.json'));
 const guest=render(h(Membership,{plans,content,guest:true}));
 assert.match(guest,/Choose how you want to learn/);assert.match(guest,/role="region"/);assert.match(guest,/Starter/);assert.match(guest,/Professional/);
 assert.match(guest,/pricing\?view=checkout&amp;plan=pro/);assert.doesNotMatch(guest,/Premium|Preview Plus checkout|Try Pro in demo/);
 const member=render(h(Membership,{plans,content,currentPlanCode:'pro'}));
 assert.match(member,/Current plan/);assert.match(member,/membership\?view=checkout/);assert.match(member,/membership\?view=plans/);
 const price=render(h(Billing,{view:'checkout',guest:true,selectedPlan:plans[1],selectedMonths:1,checkoutConfigured:false}));
 assert.match(price,/href="\/pricing"/);assert.match(price,/Sign in to view billing/);assert.doesNotMatch(price,/membership\?view=billing|Simulate checkout/);
});

test('configured paid checkout requires member confirmation; guest and admin-assignment terms cannot initiate it',()=>{
 const plan={name:'Studio membership',code:'studio',benefits:[],prices:[{id:78,months:3,amount_minor:145600,currency:'BDT'}]};
 const props={view:'checkout',selectedPlan:plan,selectedMonths:3,checkoutConfigured:true,planChanges:{scheduled_start:'2027-01-02T18:00:00Z'}};
 const member=render(h(Billing,props));
 assert.match(member,/Studio membership · Review plan change/);
 assert.match(member,/1,456/);assert.match(member,/3 Jan 2027 \(after existing access\)/);
 assert.match(member,/type="checkbox"/);assert.match(member,/disabled="">Continue to secure payment/);
 const guest=render(h(Billing,{...props,guest:true}));
 const grant=render(h(Billing,{...props,selectedPlan:{...plan,prices:[{...plan.prices[0],amount_minor:0}]}}));
 for(const preview of [guest,grant])assert.doesNotMatch(preview,/Continue to secure payment|type="checkbox"/);
});
