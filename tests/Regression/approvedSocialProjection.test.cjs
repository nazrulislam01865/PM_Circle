const {test}=require('node:test'), assert=require('node:assert/strict'), Module=require('node:module');
const fs=require('node:fs'), path=require('node:path'), React=require('react'), ts=require('typescript');
const html=require('react-dom/server').renderToStaticMarkup;
const dir=path.join(__dirname,'../../resources/js'), original=Module._load;
Module._load=function(id,parent,...rest){
  if(id==='@/lib/application-url') return {applicationUrl:s=>s};
  if(id==='@/hooks/use-application-page') return {useApplicationPage:()=>({props:{}})};
  if(id==='@/hooks/use-primary-navigation-link'||id==='@/components/pm/Brand'||id==='@/components/availability/pageVisibility') return {};
  if(id==='lucide-react') return new Proxy({}, {get:()=>()=>null});
  if(id.startsWith('@/')) id=path.join(dir,id.slice(2));
  return original.call(this,id,parent,...rest);
};
for(const ext of ['.ts','.tsx']) Module._extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const {FooterSocial,publishedSocialHref}=require(path.join(dir,'components/pm/FooterIdentity'));
const rootUrls=['https://www.facebook.com/','https://www.instagram.com/','https://www.youtube.com/','https://www.linkedin.com/'];
const users=['https://www.facebook.com/approved-qa','https://www.instagram.com/approved-qa','https://www.youtube.com/@approved-qa','https://www.linkedin.com/company/approved-qa'];
const links=url=>url.map(href=>({label:href,href,icon:'globe',image:''}));
const render=socials=>html(React.createElement(FooterSocial,{content:{socials}}));
test('Generic roots are not public account links',()=>{assert.equal(rootUrls.every(x=>!publishedSocialHref(x)),true);assert.equal(render(links(rootUrls)),'')});
test('Safe custom account links retain their exact order; unsafe and generic hrefs are absent',()=>{
 const markup=render(links([...rootUrls,...users,'javascript:alert(1)','https://user:secret@example.org']));
 for(let i=0;i<users.length;i++){assert.equal(publishedSocialHref(users[i]),true);assert.ok(markup.includes('href="'+users[i]+'"'));if(i)assert.ok(markup.indexOf(users[i-1])<markup.indexOf(users[i]));}
 for(const x of rootUrls)assert.ok(!markup.includes('href="'+x+'"'));
 assert.doesNotMatch(markup,/alert\(1\)|user:secret/);
});
