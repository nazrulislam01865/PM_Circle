import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectGuestCss,guestInventory} from '../../scripts/phase4/homepage-css.mjs';
const read=name=>readFileSync(new URL('../../'+name,import.meta.url),'utf8');
test('CSS projection preserves cascade, unknown classes, negative selectors and shared alternatives',()=>{
    const css='@layer base, components;@layer components{.pm-admin{color:red}.pm-home,.pm-admin{color:blue}.pm-home:not(.pm-admin){display:block}:is(.pm-home,.pm-admin){color:black}:where(.pm-admin,.pm-only){color:white}.pm-unknown{color:green}.pm-sk-dynamic{display:block}[class="pm-admin"]{display:block}}@keyframes wave{from{opacity:0}to{opacity:1}}';
    const result=projectGuestCss(css,{all:new Set(['pm-admin','pm-only','pm-home','pm-sk-dynamic']),used:new Set(['pm-home']),prefixes:['pm-sk-']});
    assert.equal(result.removedRules,2);
    assert.match(result.css,/\.pm-home\{color:blue\}/);
    for(const token of ['@layer base, components','@keyframes wave','.pm-home:not(.pm-admin)',':is(.pm-home,.pm-admin)','.pm-unknown','.pm-sk-dynamic','[class="pm-admin"]']) assert.ok(result.css.includes(token),token);
});
test('guest inventory retains shared tiles, dialog classes and initial loading but not the member layout',()=>{
    const inventory=guestInventory();
    const files=inventory.files.join('\n');
    for(const name of ['BrowseCourseCard.tsx','PostReactionDialog.tsx','initial-loading.blade.php']) assert.ok(files.includes(name),name);
    for (const name of ['pm-browse-course-card', 'pm-browse-course-cover', 'pm-browse-course-metrics', 'pm-browse-course-footer', 'pm-browse-course-details']) assert.ok(inventory.used.has(name), name);
    assert.doesNotMatch(files,/MemberDashboardLayout\.tsx/);
});
test('guest entry retains original routes and click-only interaction requests',()=>{
    const reactions = read('resources/js/components/community/PostReactions.tsx');
    // No generic fallback dialog may appear before the real reaction dialog on a cold click.
    assert.match(reactions,/import \{ PostReactionDialog \} from '\.\/PostReactionDialog'/);
    assert.match(reactions,/\{open && <PostReactionDialog key=\{postId\}/);
    assert.doesNotMatch(reactions,/DeferredInteraction|lazy\(|fetch\(/);
    const dialog=read('resources/js/components/community/PostReactionDialog.tsx');
    assert.match(dialog,/useEffect\(\(\) => \{\s*void load\(tab\)/);
    assert.match(dialog,/signal: request.signal/);
    assert.match(dialog,/request.signal.aborted \|\| controller.current !== request/);
    assert.match(dialog,/const selectTab = [\s\S]*?controller.current\?\.abort\(\);[\s\S]*?setNextCursor\(null\);[\s\S]*?setLoading\(true\);[\s\S]*?setTab\(filter\);/);
    assert.match(read('resources/js/components/community/PostPreviewMobileMenu.tsx'),/secondary\.toggleSave\(\)/);
    assert.match(read('resources/js/components/community/PostPreviewMobileMenu.tsx'),/secondary\.share\(\)/);
    assert.match(read('resources/js/components/community/PostPreviewMobileMenu.tsx'),/router\.visit\(applicationUrl\(readHref\)\)/);
    assert.match(read('resources/views/app.blade.php'),/!auth\(\)->check\(\)/);
    assert.match(read('config/homepage-frontend.php'),/PMC_HOMEPAGE_OPTIMIZED_CSS', false/);
});
test('stylesheet switch deduplicates, keeps guest CSS on error, retries and preserves cascade order',async()=>{
    const make=(props={})=>({...props,events:new Map(),addEventListener(name,fn){this.events.set(name,fn)},removeEventListener(name){this.events.delete(name)},remove(){this.removed=true}});
    const marker=make({content:'/full.css',dataset:{guestCss:'/guest.css'}});
    const guest=make({href:'http://local/guest.css'});
    const inserted=[];
    globalThis.document={baseURI:'http://local/',querySelector:()=>marker.removed?null:marker,querySelectorAll:()=>[guest],createElement:()=>make(),head:{insertBefore(link,before){assert.equal(before,guest);inserted.push(link)}}};
    try {
        const {ensureFullPageStyles}=await import('../../resources/js/lib/homepageStyles.ts');
        const first=ensureFullPageStyles(); assert.equal(first,ensureFullPageStyles());
        inserted[0].events.get('error')(); await assert.rejects(first,/Unable to load/);
        assert.equal(guest.removed,undefined); assert.equal(marker.removed,undefined);
        const retry=ensureFullPageStyles(); inserted[1].events.get('load')(); await retry;
        assert.equal(guest.removed,true); assert.equal(marker.removed,true);
        await ensureFullPageStyles(); assert.equal(inserted.length,2);
    } finally { delete globalThis.document; }
});
