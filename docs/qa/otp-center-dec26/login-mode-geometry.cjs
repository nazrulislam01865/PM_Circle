// Optional Chromium QA (run from the Laravel project root against a local app only).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('fs');
const assert = require('node:assert/strict');
const path=require('node:path');
const allowed = process.env.QA_LOGIN_URL || 'http://127.0.0.1:8978';
assert(['127.0.0.1','localhost'].includes(new URL(allowed).hostname),'Only run against an isolated local app.');
const resultDir=path.resolve(process.env.QA_RESULTS_DIR || process.cwd());fs.mkdirSync(resultDir,{recursive:true});
const google = process.argv.includes('--google');
const results=[];
const crypto = require('node:crypto');
const near=(actual,expected,label,tol=.06)=>assert(Math.abs(actual-expected)<=tol,label+': '+actual+' vs '+expected);
const nearRect=(actual,expected,label,tol=.06)=>actual.forEach((v,i)=>near(v,expected[i],label+'['+i+']',tol));
const mid=rect=>rect[1]+rect[3]/2;
const collect = async page => await page.evaluate(() => {
 const rect = selector => {const el = document.querySelector(selector); if (!el) throw new Error('missing '+selector);const {x,y,width,height}=el.getBoundingClientRect();return [x+window.scrollX,selector==='header'?y:y+window.scrollY,width,height].map(n=>Math.round(n*100)/100)};
 const rail=document.querySelector('.growth-auth-login-rail'); const style=getComputedStyle(rail);
 return {rail:rect('.growth-auth-login-rail'),padding:[parseFloat(style.paddingTop),parseFloat(style.paddingBottom)],scroll:[window.scrollX,window.scrollY],doc:[document.documentElement.clientWidth,document.documentElement.scrollWidth,document.documentElement.scrollHeight], header:rect('header'), intro:rect('.growth-auth-intro'), main:rect('main'), card:rect('.growth-auth-card'), footer:rect('footer'), password:document.getElementById('password')?.getBoundingClientRect().height || 0, mode:document.querySelector('.signup-login-switch button[aria-pressed=true]')?.textContent};
});
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,headless:true});
 try {
 for(const [width,height] of [[320,650],[375,812],[520,844],[800,840],[820,900],[1024,768],[1440,900],[1440,560],[1920,1080]]) {
  const page=await browser.newPage({viewport:{width,height}}); const errors=[]; page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',request=>new URL(request.request().url()).origin===allowed?request.continue():request.abort());
  await page.goto(allowed+'/login',{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Login with OTP'}).waitFor();
  await page.locator('.growth-auth-login-rail').waitFor();
  assert.equal(await page.getByRole('button',{name:'Sign in with Google',exact:true}).count(),google?1:0);
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('#email').fill('synthetic@example.invalid'); await page.locator('#password').fill('synthetic-unused-secret'); await page.getByLabel('Remember me').check();
  const otp=page.getByRole('button',{name:'Login with OTP'});
  const password=page.getByRole('button',{name:'Password',exact:true});
  // Filling the form/remember checkbox can scroll on small screens. Position
  // the switch first, separately from the act of changing login modes.
  await otp.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const clickVisible=async loc=>{
    const box=await loc.boundingBox(); assert(box); const x=box.x+box.width/2,y=box.y+box.height/2;
    assert(y>0&&y<height && x>0&&x<width, 'mode switch must already be visible');
    assert(await loc.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}), 'switch must receive pointer, not sticky header');
    await page.mouse.click(x,y);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  };
  const before=await collect(page);
  if (width===1440 && height===900) await page.screenshot({path:resultDir+'/centered-'+(google?'google':'plain')+'-password.png'});
  await clickVisible(otp); const after=await collect(page); assert.equal(await page.locator('#email').inputValue(),'synthetic@example.invalid'); assert.equal(await page.locator('#password').inputValue(),''); assert(await page.getByLabel('Remember me').isChecked()); assert(await page.getByRole('button',{name:'Send login code'}).isVisible());
  assert.equal(after.password,0); assert.equal(await page.getByRole('button',{name:'Sign in with Google',exact:true}).count(),google?1:0);
  assert(await page.getByRole('link',{name:'Forgot password?'}).isVisible());
  if (width===1440 && height===900) await page.screenshot({path:resultDir+'/centered-'+(google?'google':'plain')+'-otp.png'});
  await clickVisible(password); const restored=await collect(page);
  console.log(JSON.stringify({width,height,before,after,restored,errors}));
  for(const key of ['scroll','header','intro','main','footer','rail']) nearRect(before[key],after[key],key);
  nearRect(before.doc,after.doc,'document',1);
  nearRect(before.card,restored.card,'restored card'); nearRect(before.rail,restored.rail,'restored rail');
  nearRect(before.scroll,restored.scroll,'scroll restored');
  for(const key of ['header','intro','main','footer','doc']) nearRect(before[key],restored[key],'restored '+key,key==='doc'?1:.06);
  near(before.card[0],after.card[0],'card x');near(before.card[2],after.card[2],'card width');
  assert(after.card[3]<before.card[3],'OTP card genuinely shorter');
  near(mid(before.card),mid(after.card),'same card midpoint');
  near(mid(after.rail),mid(after.card),'OTP rail centered');
  near(after.padding[0],after.padding[1],'equal top/bottom padding');
  near(after.padding[0]+after.padding[1],before.card[3]-after.card[3],'preserved omitted field height');
  if(width>=820){
     near(mid(before.intro),mid(before.card),'password intro/card centers');
     near(mid(after.intro),mid(after.card),'OTP intro/card centers');
  }
  assert.equal(after.doc[0],after.doc[1]);assert.equal(restored.password,before.password);
  assert(!errors.length,errors.join('; '));
  results.push({width,height,google,before,after,restored,passed:true});
  await page.close();
 }
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.route('**/*',request=>new URL(request.request().url()).origin===allowed?request.continue():request.abort());
 for(const path of ['/forgot-password','/register']){const r=await page.goto(allowed+path);assert.equal(r.status(),200);assert.equal(await page.locator('.growth-auth-login-rail').count(),0,'unrelated rail: '+path);results.push({path,passed:true,google})}
 await page.close();
 }finally{await browser.close();fs.writeFileSync(resultDir+'/centered-'+(google?'google':'plain')+'-results.json',JSON.stringify({manifest_sha256:crypto.createHash('sha256').update(fs.readFileSync(path.resolve(process.cwd(),'public/build/manifest.json'))).digest('hex'),results},null,2))}
})().catch(err=>{console.error(err);process.exit(1)})
