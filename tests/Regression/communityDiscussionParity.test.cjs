// Shared presentation is source-tested at all three entry points and rendered with
// actual React (no database, live users, credentials or provider requests).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '../..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const sources = {
    post: read('resources/js/pages/community/PostShow.tsx'),
    news: read('resources/js/components/newsroom/GrowthNewsDiscussion.tsx'),
    challenge: read('resources/js/pages/scenarios/Show.tsx'),
    postComment: read('resources/js/components/community/GrowthCommunityComment.tsx'),
};
const file = 'resources/js/components/community/growth/CommunityDiscussionSection.tsx';
const m = new Module(path.join(root, file), module);
m.require = id => id.endsWith('.css') ? {} : require(id);
m._compile(ts.transpileModule(read(file), {compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS,
}}).outputText, path.join(root, file));
const shell = m.exports.CommunityDiscussionSection;
test('post, newsroom and challenge use the same section and row instead of local card copies', () => {
    for (const key of ['post', 'news', 'challenge']) assert.match(sources[key], /<CommunityDiscussionSection /);
    assert.match(sources.postComment, /growthControls\s*\?\s*GrowthCommentFrame/);
    for (const key of ['news', 'challenge']) assert.match(sources[key], /<GrowthCommentFrame/);
    assert.match(sources.challenge, /GrowthCommentComposer as CommentComposer/);
    assert.match(sources.news, /<GrowthCommentComposer/);
});
test('real shared section renders optional controls, labeled count and composer, without hiding zero', () => {
    const { createElement:h } = React;
    const markup = renderToStaticMarkup(h(shell, {
        id:'test-thread', title:'Discussion', count:0,
        controls:h('button', null, 'Sort'), composer:h('button', null, 'Write a comment'),
    }, h('p', null, 'A persisted entry')));
    assert.match(markup, /class="card gc-comments"/);
    assert.match(markup, /aria-labelledby="test-thread-heading"/);
    assert.match(markup, /<h2 id="test-thread-heading">Discussion <small>\(0\)<\/small>/);
    assert.match(markup, /gc-comment-box/); assert.match(markup, /A persisted entry/);
    const limited = renderToStaticMarkup(h(shell, {id:'locked', title:'Perspectives'}, 'Submit an answer to read'));
    assert.doesNotMatch(limited, /gc-comment-box|<small>/);
    assert.match(limited, /Submit an answer to read/);
});
test('each adapter keeps its actual domain actions, limits and privacy state', () => {
    assert.match(sources.news, /endpoint = href \+ '\/comments'/);
    assert.match(sources.news, /parent_id: root/);
    assert.match(sources.news, /c\.anonymous \? null : c\.author\.avatar_path/);
    assert.match(sources.news, /task\.comment\.mine/);
    // Legacy .pm-thread-menu explicitly hides inert dots; a working action must share the real menu button.
    assert.match(sources.news, /className="pm-post-menu-trigger"\s+aria-label="Comment options"/);
    // Private follow-ups survive reload for the writer; no guest or other member can see them.
    const projection = read('app/Http/Controllers/Scenario/ScenarioController.php');
    assert.match(projection, /when\(\$ownAnswer,[\s\S]*?orWhereIn\('visibility', \['public', 'anonymous'\]\)/);
    assert.match(projection, /\$ownPrivate->where\('visibility', 'private'\)\s*->where\('user_id', \$viewerId\)->where\('id', '!=', \$ownAnswer->id\)/);
    assert.match(sources.challenge, /item\.visibility === 'private' \? <small>Only me<\/small>/);
    assert.match(sources.challenge, /avatarSrc=\{anon \? null/);
    assert.match(sources.challenge, /parent_id: item.id, reply_to_id: target.id/);
    assert.match(sources.challenge, /canRespond = member && !expired/);
});
