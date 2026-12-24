// Verify first-render adapter states and the bounded preview scheduler. Leaf
// controls are stubbed; actual writes, permissions and browser interactions
// remain covered by the existing domain/browser tests.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const base = path.resolve(__dirname, '../../resources/js');
const h = React.createElement;
const noOp = () => {};
const empty = () => null;
const body = ({children}) => children;
const composer = props => h('form', {'data-open-composer': true, 'data-can-interact': props.canInteract, 'data-allow-media': props.allowMedia}, h('textarea', {'aria-label':'Add a comment'}));
const member = {id:11, name:'Synthetic learner', onboarding_step:3, email_verified_at:'2026-01-01', is_admin:false};
let user = member;
const modules = new Map();
function load(rel) {
    if (modules.has(rel)) return modules.get(rel);
    const file = path.join(base, rel);
    const m = new Module(file, module);
    m.require = id => {
        if (id.endsWith('.css')) return {};
        if (id === 'lucide-react') return new Proxy({}, {get:()=>empty});
        if (id.startsWith('.')) {
            const p = path.relative(base, path.resolve(path.dirname(file), id + '.tsx'));
            if (id === './CommentComposer') return {CommentComposer:composer};
            if (id === './CommentSortMenu') return {CommentSortMenu:empty};
            if (id === './PostReactions') return {PostReactionSummary:empty};
            if (id === './InlinePostComments' || id === './EngagementActionBar') return load(p);
            return new Proxy({}, {get:()=>empty});
        }
        if (id === '@inertiajs/react') return {Head:empty, Link:({href,children})=>h('a',{href},children), usePage:()=>({props:{auth:{user},emailVerificationRequired:true}}), router:{}};
        if (id === '@/lib/application-url') return {applicationUrl:x=>x};
        if (id === '@/lib/request-key') return {requestKey:()=> 'synthetic-key'};
        if (id === '@/layouts/pm/GrowthLayout') return {GrowthLayout:body};
        if (id === '@/components/community/growth/CommunityDiscussionSection') return load('components/community/growth/CommunityDiscussionSection.tsx');
        if (id === '@/components/loading/DeferredInteraction') return load('components/loading/DeferredInteraction.tsx');
        if (id === '@/components/community/GrowthCommentComposer') return {GrowthCommentComposer:composer};
        if (id === '@/components/community/PostAuthorLinks') return {postAuthorHref:()=>null};
        if (id.startsWith('@/components/')) return new Proxy({}, {get:()=>empty});
        return require(id);
    };
    const source = fs.readFileSync(file,'utf8') + (rel.endsWith('InlinePostComments.tsx') ? '\nexport { readPreview };' : '');
    m._compile(ts.transpileModule(source, {compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, file);
    modules.set(rel,m.exports);
    return m.exports;
}
const action = load('components/community/PostEngagementActions.tsx').PostEngagementActions;
const detail = load('pages/community/PostShow.tsx').default;
const news = load('components/newsroom/GrowthNewsDiscussion.tsx').GrowthNewsDiscussion;
const {readPreview} = load('components/community/InlinePostComments.tsx');
const secondary = {saved:false,saveBusy:false,share:noOp,toggleSave:noOp};
const post = {id:71,title:'Synthetic post',body:'Contents',author:{name:'Author'},comments_count:0};
const content = require('../../resources/js/data/community-public.json');
test('new inline preview immediately renders open composer at zero and positive counts, guests and closed posts do not', ()=>{
    user=member;
    for (const comments of [0,7]) {
        const html=renderToStaticMarkup(h(action,{postId:10,total:0,comments,canInteract:true,onJoin:noOp,secondary}));
        assert.match(html,/aria-expanded="true"/);
        assert.match(html,/id="inline-comments-10"/);
        assert.match(html,/data-open-composer="true"/);
        assert.match(html,comments===0?/No comments yet/:/Loading comments/);
    }
    const closed=renderToStaticMarkup(h(action,{postId:11,total:0,comments:2,canInteract:true,onJoin:noOp,secondary,inlineComments:false}));
    assert.doesNotMatch(closed,/data-open-composer/);
    user=null;
    const guest=renderToStaticMarkup(h(action,{postId:12,total:0,comments:2,canInteract:false,onJoin:noOp,secondary}));
    assert.match(guest,/aria-expanded="false"/);
    assert.doesNotMatch(guest,/data-open-composer/);
});
test('post and Newsroom detail mount writable composer immediately only for eligible member', ()=>{
    const renderPost = (p=post) => renderToStaticMarkup(h(detail,{content,post:p,comments:{data:[]}}));
    const renderNews=()=>renderToStaticMarkup(h(news,{title:'Comments',empty:'No comments',href:'/newsroom/synthetic',initial:{data:[],count:0,more:false},onCount:noOp}));
    user=member;
    assert.match(renderPost(),/data-open-composer="true"/);
    assert.doesNotMatch(renderPost({...post,comments_closed:true}),/data-open-composer/);
    assert.match(renderNews(),/data-open-composer="true"/);
    assert.match(renderNews(),/data-allow-media="false"/);
    user=null;
    assert.doesNotMatch(renderPost(),/data-open-composer/);
    assert.match(renderNews(),/Sign in to comment/);
    user={...member,is_admin:true};
    assert.doesNotMatch(renderPost(),/data-open-composer/);
    assert.match(renderNews(),/Use a member account to comment/);
});
test('preview read scheduler caps in-flight reads at three and never starts cancelled queued reads', async ()=>{
    const controllers = Array.from({length:5},()=>new AbortController());
    const started = [];
    const release = new Map();
    const tasks=controllers.map((controller,index)=>readPreview(controller.signal,()=>new Promise(resolve=>{
        started.push(index); release.set(index,()=>resolve({data:[],has_more:false}));
    })));
    assert.deepEqual(started,[0,1,2]);
    controllers[3].abort();
    assert.equal(await tasks[3],undefined);
    release.get(0)();
    await tasks[0];
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(started,[0,1,2,4]);
    for(const index of [1,2,4]) release.get(index)();
    await Promise.all(tasks);
});
