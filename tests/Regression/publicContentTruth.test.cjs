const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {renderToStaticMarkup} = require('react-dom/server');
const React = require('react');
const ts = require('typescript');
const h = React.createElement;
const Module = require('node:module');
const path = require('node:path');
const load = (rel) => {
    const file = path.resolve(__dirname,'../../resources/js',rel);
    const m = new Module(file,module);
    m.require = id => {
        if (id === '@inertiajs/react') return {Link: ({children})=>h('a',null,children)};
        if (id === 'lucide-react') return new Proxy({}, {get:()=>()=>null});
        if (id === '@/lib/application-url') return {applicationUrl:x=>x};
        if (id.startsWith('@/') || id.startsWith('./')) return new Proxy({}, {get:()=>p=>h('section',p,p.children)});
        return require(id);
    };
    m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS}}).outputText,file);
    return m.exports;
};
test('PMP testimonial component hides only placeholder cards while real configured content renders',()=>{
    const {PmpPublicTestimonials}=load('components/exam/PmpPublicSections.tsx');
    const sample={name:'Learner name',role:'Project Manager',quote:'Add an approved learner quote about PMwaypoint or the exam simulator.',image:'/images/exam/public/learner-avatar-sample.webp'};
    const configured={name:'Approved synthetic reviewer',role:'Reviewer',quote:'Approved synthetic quote',image:''};
    const empty=renderToStaticMarkup(h(PmpPublicTestimonials,{content:{heading:'Learner reviews',items:[sample]}}));
    assert.match(empty,/No published testimonials yet/);
    assert.doesNotMatch(empty,/Learner name|Add an approved learner quote/);
    const filled=renderToStaticMarkup(h(PmpPublicTestimonials,{content:{heading:'Learner reviews',items:[sample,configured]}}));
    assert.match(filled,/Approved synthetic reviewer/);
    assert.match(filled,/Approved synthetic quote/);
    assert.doesNotMatch(filled,/Learner name|Add an approved learner quote/);
});
test('public simulator catalog excludes explicitly named sample learner entries; shipped image file exists',()=>{
    const read=rel=>fs.readFileSync(path.resolve(__dirname,'../..',rel),'utf8');
    const source=read('resources/js/components/exam/SimulatorCatalog.tsx');
    const catalog=JSON.parse(read('resources/js/data/simulator-catalog.json'));
    const filter=source.match(/\.filter\((review =>[^;]+)\);/)[1];
    const rows=[1,2,3,4,5].map(i=>catalog['review-'+i]);
    const predicate=eval(filter); // Evaluate only the shipped pure predicate; input is local test data.
    assert.equal(rows.filter(predicate).length,0);
    assert.equal([...rows,{name:'Approved synthetic reviewer',quote:'Review'}].filter(predicate).length,1);
    assert.ok(fs.statSync(path.resolve(__dirname,'../../public/images/home/growth/delivery-tradeoff.webp')).size>0);
});
