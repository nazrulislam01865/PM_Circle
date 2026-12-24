import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const read = f => readFileSync(new URL('../../'+f, import.meta.url), 'utf8');
const src=f=>read('resources/js/'+f);

test('member dashboard and community feed render the same card, while signed-in inline comments remain available',()=>{
 for(const f of ['components/dashboard/DashboardFeed.tsx','pages/community/Feed.tsx']) assert.match(src(f),/<GrowthPost post=/);
 assert.match(src('components/community/growth/GrowthPost.tsx'),/PostEngagementActions[\s\S]+inlineComments=\{!closed\}/);
 const query=read('app/Domain/Community/Queries/FeedQuery.php'),adapter=src('components/dashboard/DashboardFeed.tsx');
 for(const key of ['tags','aiGenerated','commentsClosed','viewerFollows']){assert.ok(query.includes("'"+key+"'"));assert.ok(adapter.includes('post.'+key));}
});

test('all supplied footer presentations access the existing admin-managed social renderer',()=>{
 for(const f of ['components/home/v2/HomeFooter.tsx','components/pm/MemberFooter.tsx','layouts/pm/GrowthLayout.tsx']) assert.match(src(f),/<FooterSocial content=/);
 assert.match(src('components/pm/MemberFooter.tsx'),/content.show_social && content.socials.some/);
 assert.match(src('components/pm/FooterIdentity.tsx'),/active.map/);
});
test('signed-in pages do not mount the scroll/progress listener or expose a paid plan tag',()=>{
 assert.match(src('pages/newsletter/Show.tsx'),/!signedIn && <PublicReadingProgress/);
 assert.doesNotMatch(src('pages/newsletter/Index.tsx'),/progressline|PublicReadingProgress/);
 assert.doesNotMatch(src('components/dashboard/DashboardHeader.tsx'),/is-paid|planLabel/);
});
test('help form keeps real topic, request route, and common single-image upload',()=>{
 const help=src('pages/support/ContactSupport.tsx');
 assert.match(help,/<PMDropdown id="topic"/);
 assert.match(help,/<ImageUploadField id="screenshot"/);
 assert.match(help,/onChange=\{file => form.setData\('screenshot', file\)\}/);
 assert.match(help,/form.post\(applicationUrl\('\/help-center\/requests'\)/);
 assert.match(help,/forceFormData:true/);
});
