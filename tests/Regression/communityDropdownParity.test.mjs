import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const file=(path)=>readFileSync(new URL('../../resources/js/'+path,import.meta.url),'utf8');
test('community feed, reader, and create/edit forms reuse the support dropdown',()=>{
    for (const [path,count] of [['components/community/FeedFilters.tsx',3],['pages/community/PostShow.tsx',1],['components/community/PostComposerDialog.tsx',4]]){
        const source=file(path);
        assert.match(source,/from '@\/components\/pm\/PMDropdown'/);
        assert.equal([...source.matchAll(/<PMDropdown /g)].length,count);
        assert.doesNotMatch(source,/<select[\s>]/);
    }
});
test('Home and Community share one filter bar and one post form',()=>{
    const feed=file('pages/community/Feed.tsx'), home=file('components/dashboard/DashboardFeed.tsx'), homeComposer=file('components/dashboard/DashboardComposer.tsx');
    for(const source of [feed,home]) assert.match(source,/<FeedFilters /);
    for(const source of [feed,homeComposer]) assert.match(source,/<PostComposerDialog /);
    assert.match(feed,/initialType="Discussion"/);
    assert.match(feed,/topic: next\.topic, tag: next\.tag, search: next\.search/);
    const compose=file('components/community/PostComposerDialog.tsx');
    // Topic and title belong to discussions, and to older posts that already have them.
    assert.match(compose,/const showDetails = topic === DISCUSSION \|\| Boolean\(stored\?\.title \|\| stored\?\.tags\?\.length\)/);
    assert.match(compose,/if \(showDetails && subject\) payload\.append\('growth_topic', subject\)/);
    assert.match(compose,/if \(editPost\.topic !== POLL\) payload\.append\('topic', topic\)/);
    const show=file('pages/community/PostShow.tsx');
    assert.match(show,/router\.get\(url\('\/posts\/'\+post\.id\),\{sort\},\{preserveScroll:true\}\)/);
});
