import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const file=(path)=>readFileSync(new URL('../../resources/js/'+path,import.meta.url),'utf8');
test('community feed, reader, and create/edit forms reuse the support dropdown',()=>{
    for (const [path,count] of [['pages/community/Feed.tsx',3],['pages/community/PostShow.tsx',1],['components/community/growth/GrowthCompose.tsx',4]]){
        const source=file(path);
        assert.match(source,/from '@\/components\/pm\/PMDropdown'/);
        assert.equal([...source.matchAll(/<PMDropdown /g)].length,count);
        assert.doesNotMatch(source,/<select[\s>]/);
    }
});
test('community dropdowns keep query parameters and unmodified taxonomy values',()=>{
    const feed=file('pages/community/Feed.tsx');
    assert.match(feed,/navigate\(\{topic\}\)/);
    assert.match(feed,/chooseTopic\(value==='all'\?'':value\.slice\(6\)\)/);
    assert.match(feed,/navigate\(\{sort\}\)/);
    const show=file('pages/community/PostShow.tsx');
    assert.match(show,/router\.get\(url\('\/posts\/'\+post\.id\),\{sort\},\{preserveScroll:true\}\)/);
    const compose=file('components/community/growth/GrowthCompose.tsx');
    assert.match(compose,/form\.set\('topic',format\);form\.set\('growth_topic',topic\)/);
    assert.match(compose,/if\(post\.topic!=='Poll'\)payload\.set\('topic',format\);else payload\.delete\('topic'\);payload\.set\('growth_topic',topic\)/);
    assert.match(compose,/required=\{topics\.length>0\}/);
});
