// Public AI capabilities and real wallet view (production integration; not demo metering).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)), read=p=>readFileSync(root+p,'utf8');
const require=createRequire(import.meta.url), Module=require('node:module'), ts=require('typescript'), React=require('react');
const render=require('react-dom/server').renderToStaticMarkup, h=React.createElement, passthrough=({children})=>children;
const cms=JSON.parse(read('resources/js/data/explore-ai.json'));
let page={props:{auth:{user:null}}},blocked=[];
const original=Module._load;
const mocks={
 'lucide-react':new Proxy({},{get:()=>()=>h('svg',{'aria-hidden':true})}),
 '@inertiajs/react':{Head:()=>null,usePage:()=>page,Link:({children,href,...props})=>h('a',{href,...props},children),router:{reload(){}}},
 '@/layouts/pm/GrowthLayout': {GrowthLayout:({mainClassName,children})=>h('main',{className:mainClassName},children)},
 '@/layouts/pm/PublicLayout': {PublicLayout:passthrough}, '@/lib/application-url':{applicationUrl:x=>x},
 '@/components/availability/pageVisibility':{usePageVisibility:()=>({available:href=>!blocked.includes(href)})},
 '@/components/account/AccountPage':{AccountPage:({title,description,children})=>h('main',null,h('h1',null,title),h('p',null,description),children)},
 '@/components/exam/PmpAiRefillPanel':{PmpAiRefillPanel:()=>null},
};
Module._load=function(id,parent,...args){
 if(Object.hasOwn(mocks,id))return mocks[id];if(id.endsWith('.css'))return {};
 if(id.startsWith('@/'))id=root+'resources/js/'+id.slice(2);return original.call(this,id,parent,...args);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,path)=>m._compile(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,path);
const Landing=require(root+'resources/js/pages/public/ExploreAi.tsx').default;
const Usage=require(root+'resources/js/pages/billing/PlanUsage.tsx').default;
function published(content=cms,publishedItems={}){return render(h(Landing,{content,publishedItems}));}
test('public route keeps real Laravel CMS contract and uses the target seven-section design',()=>{
 const html=published(); assert.match(read('routes/application.php'),/Route::get\('\/explore-ai'/);
 assert.match(read('app/Http/Controllers/PublicSite/ContentPagesController.php'),/PublicPageContent::load\('explore-ai'\)/);
 for(const s of ['Your potential.','AI by your side.','Human ambition. AI assistance.','Every step. A little better.','Intelligence where it matters.','Don’t just read about AI. See how it helps.','Built to assist. Not replace.','Get better. Every day.'])assert.ok(html.includes(s),s);
 assert.equal((html.match(/<h1 /g)||[]).length,1);assert.match(html,/3 of 5|3<!-- --> of <!-- -->5/);
 assert.doesNotMatch(html,/Real PMwaypoint content and tools/);
 assert.match(html,/No published item is currently available/);
 assert.doesNotMatch(html,/Reset walkthrough|What would you do next|Show coaching feedback|aip-scores/);
 for(const p of ['ai-human-ambition.png']) assert.ok(existsSync(root+'public/images/ai-overview/'+p));
 assert.doesNotMatch(read('resources/js/pages/public/ExploreAi.tsx'),/dangerouslySetInnerHTML|fetch\(|localStorage|sessionStorage/);
});
test('disabled content, hidden destinations, and privately captured custom CMS values honored',()=>{
 const d=structuredClone(cms);d.banner.title='Member-owned title';d.banner.accent='custom';d.cta.enabled=false;d.stats.enabled=false;d.features.featureCards=d.features.featureCards.filter(f=>f.id!=='resume');
 blocked=['/daily-challenge'];let html;
 try {html=published(d)} finally {blocked=[]}
 assert.match(html,/Member-owned title/);assert.doesNotMatch(html,/Explore Resume Assistant|Explore Daily Challenge|Get better. Every day.|The numbers behind what you can do here/);
 const q=structuredClone(d);q.features.enabled=false;const off=published(q);
 assert.doesNotMatch(off,/aip-mosaic|aip-demo-tabs|Show coaching feedback/);
});
test('the live AI panel uses public record titles and native URLs, never a prepared score',()=>{
 const challenge={title:'Published warehouse handover',summary:'Review the verified handover facts.',href:'/scenarios/warehouse-handover'};
 const html=published(cms,{challenge});assert.match(html,/Published warehouse handover/);assert.match(html,/href="\/scenarios\/warehouse-handover"/);assert.doesNotMatch(html,/aip-scores|Reset walkthrough/);
 blocked=[challenge.href];
 try {assert.doesNotMatch(published(cms,{challenge}),/Published warehouse handover/)} finally {blocked=[];}
});
test('the private usage screen renders owner-supplied credits, completed-request and provider-token aggregates without fabricated meters',()=>{
 const plan={name:'Staging account',code:'free',source:'none',status:'active'};
 const usage=[{feature_code:'resume_rewrite',tokens:420,credits:4,requests:2},{feature_code:'ask_ai',tokens:80,credits:3,requests:1}];
 const props={plan,access:{examSimulator:false,resume:false},creditUsage:{allocated:20,used:7,reserved:1,remaining:12},usage,periodStart:'2026-11-30T18:00:00Z',periodEnd:'2026-12-31T18:00:00Z',credits:{reserved:1,available:12},examAttempts:0,interviewSessions:0,interviewEnabled:false};
 const html=render(h(Usage,props));assert.match(html,/Plan &amp; usage/);assert.match(html,/>500<\/p>/);assert.match(html,/>7<\/p>/);assert.match(html,/12 credits available/);
 assert.match(html,/Resume Builder · 4 credits/);assert.match(html,/Interview Prep · 0 credits/);assert.match(html,/Daily Challenge · 0 credits/);assert.match(html,/Other AI features · 3 credits/);
 assert.match(html,/Shared AI credits/);assert.match(html,/AI response &amp; token limits/);assert.match(html,/No recurring response or output-token limit is assigned/);
 assert.match(html,/Back to My Growth/);assert.match(html,/Credit details, refills &amp; account history/);assert.doesNotMatch(html,/simulated audio|demo plan|Switch demo plan/i);
 assert.match(render(h(Usage,{...props,usage:[]})),/No metered actions this month/);
 const limits=render(h(Usage,{...props,allowances:[{feature:'group:pmp',period:'day',resets_at:'2026-12-21T18:00:00Z',personal:true,responses:4,used_responses:3,output_tokens:1000,used_output_tokens:700}]}));
 assert.match(limits,/Exam Simulator/);assert.match(limits,/1 of 4 responses left/);assert.match(limits,/300 of 1,000 output tokens left/);assert.match(limits,/Personal limit.*Per day/);

 assert.match(render(h(Usage,{...props,periodStart:'2026-12-01',periodEnd:'2027-01-01'})),/1 Dec 2026 to 1 Jan 2027/);
});
test('current editorial copy and media reach the rendered active stages, without changing module routes',()=>{
 const d=structuredClone(cms);
 Object.assign(d.philosophy,{title:'Custom philosophy',pillar1Text:'A purposeful approach',photoImage:'/storage/homepage/cover.webp',imageAlt:'Reviewed artwork',pillar1Icon:'/storage/homepage/compass.png'});
 Object.assign(d.journey,{practiceTitle:'Custom practice',practiceIcon:'/storage/homepage/journey.png'});
 Object.assign(d.capabilities,{description:'Featured tools from the editor',challengeIcon:'/storage/homepage/capability.png'});
 Object.assign(d.experiences,{challengeTitle:'Custom live tab'});
 Object.assign(d.trust,{title:'A shared commitment',principle1Icon:'/storage/homepage/principle.png'});
 const html=published(d);
 for(const edited of ['Custom philosophy','A purposeful approach','Reviewed artwork','cover.webp','compass.png','Custom practice','journey.png','Featured tools from the editor','capability.png','Custom live tab','A shared commitment','principle.png']) assert.ok(html.includes(edited),edited);
 assert.match(html,/href="\/daily-challenge"/);
 assert.doesNotMatch(html,/Reset walkthrough/);
});
