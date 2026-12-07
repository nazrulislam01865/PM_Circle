// Optional QA-only browser comparison: use two local read-only servers with identical data.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const urls=[process.env.PHASE4_BASELINE_URL,process.env.PHASE4_OPTIMIZED_URL].map(value=>{
    const url=new URL(value); assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Local URLs only'); assert.equal(url.protocol,'http:'); return url.href;
});
assert.notEqual(...urls);
const {chromium,webkit}=await import(process.env.PHASE4_PLAYWRIGHT_ENTRY ? pathToFileURL(process.env.PHASE4_PLAYWRIGHT_ENTRY).href : 'playwright');
const evidence='phase4-browser-evidence'; mkdirSync(evidence,{recursive:true});
const report=[];
for(const [engine,launcher] of Object.entries({chromium,webkit})){
    const browser=await launcher.launch();
    try {
        for(const [name,width,height] of [['desktop',1440,900],['tablet',768,1024],['mobile',390,844]]){
            const snapshots=[];
            for(const [i,url] of urls.entries()){
                const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',recordHar:{path:`${evidence}/${engine}-${name}-${i}.har`}});
                try {
                    const page=await context.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
                    const response=await page.goto(url,{waitUntil:'load'}); assert.equal(response.status(),200);
                    await page.locator('.pm-home-v2').waitFor(); await page.evaluate(()=>document.fonts.ready);
                    assert.equal(await page.locator('meta[name="pm-homepage-full-css"]').count(),i);
                    const snapshot=await page.evaluate(()=>{
                        const selectors=['.pm-v2-header','.pm-v2-hero','.pm-v2-hero h1','.pm-v2-quick-links','.pm-v2-section-heading','.pm-learn-v3-catalog-card','.pm-v2-community-sidebar','footer'];
                        return {overflow:document.documentElement.scrollWidth-innerWidth, elements:selectors.map(selector=>{const e=document.querySelector(selector); if(!e)return null;const s=getComputedStyle(e),r=e.getBoundingClientRect();return {selector,width:Math.round(r.width),height:Math.round(r.height),x:Math.round(r.x),font:s.fontFamily,size:s.fontSize,color:s.color,background:s.backgroundColor,display:s.display}})};
                    });
                    assert.ok(snapshot.overflow<=1,`Horizontal overflow ${snapshot.overflow}`);
                    await page.screenshot({path:`${evidence}/${engine}-${name}-${i}.png`,fullPage:true,animations:'disabled'});
                    const search=page.locator('.pm-v2-search-toggle');
                    if(await search.isVisible()){await search.click(); await page.keyboard.press('Escape'); assert.equal(await search.getAttribute('aria-expanded'),'false');}
                    if(i===1){
                        const course=page.locator('.pm-home-v2 a[href="/learning"]:visible').first();
                        if(await course.count()){await course.click();await page.waitForURL(u=>u.pathname==='/learning');await page.waitForFunction(()=>!document.querySelector('meta[name="pm-homepage-full-css"]'));await page.goBack();await page.locator('.pm-home-v2').waitFor();}
                    }
                    assert.deepEqual(errors,[]); snapshots.push(snapshot);
                } finally { await context.close(); }
            }
            assert.deepEqual(snapshots[1],snapshots[0],`${engine} ${name} geometry/style mismatch`);
            report.push({engine,viewport:name,status:'PASS'}); console.log('BROWSER '+JSON.stringify(report.at(-1)));
        }
    } finally {await browser.close();}
}
writeFileSync(`${evidence}/results.json`,JSON.stringify(report,null,2));
