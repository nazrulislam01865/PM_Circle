import { Head, usePage } from '@inertiajs/react';
import { BookOpen, Check, ClipboardCheck, Compass, Goal, MessageCircle, Newspaper, Pencil, ShieldCheck, Sparkles, TrendingUp, UserRound } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { applicationUrl } from '@/lib/application-url';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import type { ExploreContent } from '@/data/explore-ai';
import original from '@/data/explore-ai.json';
import copy from '@/components/ai-overview/editorial.json';
import '../../../css/pm-ai-overview.css';

const icons = { spark: Sparkles, challenge: ClipboardCheck, book: BookOpen, target: Goal, growth: TrendingUp, person: UserRound, edit: Pencil, news: Newspaper, community: MessageCircle, shield: ShieldCheck, check: Check };
const aliases: Record<string,string> = { learning:'courses', news:'trends' };
const supported: Record<string,string> = { challenge:'/daily-challenge', learning:'/learning', exam:'/exam-simulator/pmp', interview:'/interview-preparation', resume:'/ai-resume-assistant', news:'/newsroom', community:'/community' };
type PublishedItem = {title:string; summary:string; href:string};
function sectionValue(section:Record<string,string | null>, key:string):string { return section[key] ?? ''; }
function Icon({name,image}:{name:string;image?:string|null}) {if(image)return <img src={image} alt="" className="aip-upload-icon" width={22} height={22}/>;const Glyph = icons[name as keyof typeof icons] ?? Compass; return <Glyph className="ico" size={22} aria-hidden="true"/>;}
function Heading({title,children}:{title:string;children?:ReactNode}) {return <div className="aip-title"><h2>{title}</h2>{children && <p>{children}</p>}</div>;}
function focusSection(id:string, block:ScrollLogicalPosition='start', focus=id) { const el=document.getElementById(id); if(!el)return; el.scrollIntoView({block,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); document.getElementById(focus)?.focus({preventScroll:true}); }
function Tag({soon,labels}:{soon:boolean;labels:{soon:string;preview:string}}) {return <span className={'tag'+(soon?' ink':'')}>{soon?labels.soon:labels.preview}</span>;}

export default function ExploreAi({content,publishedItems={},newsroomEnabled=true}:{content:ExploreContent;publishedItems?:Record<string,PublishedItem>;newsroomEnabled?:boolean}) {
    const {banner,features,notes,cta} = content;
    const {auth} = usePage<{auth:{user:{is_admin?:boolean}|null}}>().props;
    const {available} = usePageVisibility();
    const [stage,setStage]=useState(2), [chosen,setChosen]=useState<string|null>(null), [sample,setSample]=useState<string|null>(null);
    const catalog=features.featureCards.filter(f=>available((auth?.user && f.memberHref) || f.href));
    const visible=features.enabled && catalog.length>0 ? copy.features.flatMap(f=>{
        const key=aliases[f.id]??f.id;
        const conf=catalog.find(c=>c.id===key), base=original.features.featureCards.find(c=>c.id===key);
        if((base && !conf) || (f.id==='news'&&!newsroomEnabled)) return [];
        const href=conf ? ((auth?.user&&!auth.user.is_admin && conf.memberHref) || conf.href) : supported[f.id];
        if(href && !available(href)) return [];
        return [{...f, what:sectionValue(content.capabilities,f.id+'Text'), iconImage:sectionValue(content.capabilities,f.id+'Icon'), href:href??'', conf, name:conf&&base?conf.label:(sectionValue(content.capabilities,f.id+'Name')||f.name),
            short:conf&&base?conf.title:(sectionValue(content.capabilities,f.id+'Summary')||f.short),
            benefit:conf&&base?conf.why:(sectionValue(content.capabilities,f.id+'Benefit')||f.benefit)}];
    }) : [];
    const pillars = [1,2,3].map(i=>[sectionValue(content.philosophy, `pillar${i}Title`), sectionValue(content.philosophy, `pillar${i}Text`), sectionValue(content.philosophy, `pillar${i}Icon`)]);
    const principles = [1,2,3,4].map(i=>[sectionValue(content.trust, `principle${i}Title`), sectionValue(content.trust, `principle${i}Text`), sectionValue(content.trust, `principle${i}Icon`)]);
    const selected=visible.find(f=>f.id===chosen);
    const liveChoices = ['challenge','learning','interview','resume','news'].map(id=>({
        id,title:sectionValue(content.experiences,id+'Title'),action:sectionValue(content.experiences,id+'Action'),itemLabel:sectionValue(content.experiences,id+'Label')||null,itemAction:sectionValue(content.experiences,id+'Open'),
    }));
    const experiences=liveChoices.flatMap(choice=>{
        const tool=visible.find(f=>f.id===choice.id && f.href);
        return tool?[{...choice,tool}]:[];
    });
    const current=experiences.find(x=>x.id===sample)??experiences[0];
    const record=current && publishedItems[current.id];
    const currentItem=record&&available(record.href)?record:undefined;
    const currentHref=currentItem?.href??current?.tool.href;
    const stages=copy.journey.map(w=>({...w,name:sectionValue(content.journey,w.id+'Label'),headline:sectionValue(content.journey,w.id+'Title'),description:sectionValue(content.journey,w.id+'Text'),image:sectionValue(content.journey,w.id+'Icon')}));
    const waypoint=stages[stage]; const canUse=(href:string)=>Boolean(href)&&available(href);
    const openDetail=(id:string,fromJourney=false)=>{setChosen(id); requestAnimationFrame(()=>fromJourney ? focusSection('aip-capabilities','start','aip-feature-detail') : focusSection('aip-feature-detail','nearest'));};
    function openSample(id:string,scroll=false){setSample(id);if(scroll)requestAnimationFrame(()=>focusSection('aip-demos'));}
    useEffect(()=>{function follow(){const key=location.hash.slice(4);if(location.hash.startsWith('#ai-')){const id=Object.keys(aliases).find(i=>aliases[i]===key)??key; if(copy.features.some(x=>x.id===id)){setChosen(id);requestAnimationFrame(()=>focusSection('aip-feature-detail'));}else if(catalog.some(x=>x.id===key)){const d=document.getElementById('ai-guide-'+key);if(d instanceof HTMLDetailsElement){const root=d.parentElement?.closest('details');if(root)root.open=true;d.open=true;requestAnimationFrame(()=>focusSection(d.id));}}}}follow();window.addEventListener('hashchange',follow);return()=>window.removeEventListener('hashchange',follow);},[]);
    const introLink=banner.primaryHref, introLabel=banner.primaryLabel;
    const closingHref=auth?.user?cta.memberPrimaryHref:cta.primaryHref;
    const closeSecondaryHref=cta.secondaryHref;
    return <PublicLayout active="/explore-ai" siteLayout homePrototype>
        <Head title={banner.metaTitle}><meta name="description" content={banner.description}/></Head>
        <div className="pmw-prototype pm-ai-overview aip-page" id="explore-ai-top">
            <section className="aip-section aip-hero" id="aip-hero" tabIndex={-1} aria-labelledby="ai-overview-heading">
                <div className="aip-hero-copy"><p className="aip-eyebrow">{banner.eyebrow}</p><h1 id="ai-overview-heading">{banner.title}<br/><span>{banner.accent}</span></h1>
                <p>{banner.description}</p>
                {canUse(introLink) && (introLink==='#aip-capabilities'?features.enabled&&<button className="btn" onClick={()=>focusSection('aip-capabilities')}>{introLabel}</button>:<a className="btn" href={applicationUrl(introLink)}>{introLabel}</a>)} {banner.showSecondary&&canUse(banner.secondaryHref)&&<a className="btn outline" href={applicationUrl(banner.secondaryHref)}>{banner.secondaryLabel}</a>}</div>
                {banner.image?<figure className="aip-approved-photo"><img src={banner.image || undefined} alt={banner.caption||'AI at PMwaypoint'}/>{banner.caption&&<figcaption>{banner.captionHref&&canUse(banner.captionHref)?<a href={applicationUrl(banner.captionHref)}>{banner.caption}</a>:banner.caption}</figcaption>}</figure>:<div className="aip-motif" aria-hidden="true"><div className="aip-motif-inner">{stages.map((w,i)=><div key={w.id} className={'aip-step aip-step-'+i}><span/><b>{w.name}</b></div>)}</div><div className="aip-motif-caption"><span>{content.journey.motifStart}</span><span>{content.journey.motifFinish}</span></div></div>}
            </section>
            <section className="aip-section aip-philosophy" id="aip-philosophy" tabIndex={-1}><Heading title={content.philosophy.title}>{content.philosophy.description}</Heading>
                <div className="aip-philosophy-grid"><div className="aip-pillars">{pillars.map(([title,body,image],i)=><article className="card" key={title}><span className="aip-icon"><Icon image={image} name={['target','spark','growth'][i]}/></span><div><h3>{title}</h3><p>{body}</p></div></article>)}</div>
                    <figure className="aip-approved-photo"><img src={content.philosophy.photoImage || "/images/ai-overview/ai-human-ambition.png"} width={1448} height={1086} alt={content.philosophy.imageAlt} loading="lazy" decoding="async"/></figure></div>
            </section>
            <section className="aip-section aip-journey" id="aip-journey" tabIndex={-1}><Heading title={content.journey.title}>{content.journey.description}</Heading>
                <div className="aip-timeline with-motion" aria-label={content.journey.stepsLabel}>{stages.map((w,i)=><button type="button" className="btn outline" aria-pressed={stage===i} key={w.id} onClick={()=>setStage(i)}>{w.name}</button>)}</div>
                <article className="card aip-waypoint"><div><p className="aip-eyebrow">{content.journey.waypointLabel} {String(stage+1).padStart(2,'0')} · {waypoint.name.toUpperCase()}</p><h3>{waypoint.headline}</h3><p>{waypoint.description}</p><div className="chiprow">{waypoint.modules.map(key=>{const f=visible.find(i=>i.id===key);return f&&<button key={key} className="btn outline" onClick={()=>openDetail(key,true)}>{f.name}</button>;})}</div></div><span className="aip-waypoint-icon"><Icon name={waypoint.icon} image={waypoint.image}/></span></article>
                <div className="aip-journey-controls"><button className="btn outline" onClick={()=>setStage((stage+4)%5)}>{content.journey.previous}</button><span role="status">{stage+1} of {copy.journey.length}</span><button className="btn outline" onClick={()=>setStage((stage+1)%5)}>{content.journey.next}</button></div>
            </section>
            {features.enabled && <section className="aip-section aip-capabilities" id="aip-capabilities" tabIndex={-1}><span id="explore-ai-features"/><Heading title={features.title}>{content.capabilities.description}</Heading>
                <div className="aip-mosaic">{visible.map(f=><article className={'card aip-feature'+(f.featured?' is-featured':'')} key={f.id}><div className="aip-card-top"><span className="aip-icon"><Icon name={f.icon} image={f.iconImage}/></span><Tag soon={!f.href} labels={content.capabilities}/></div>
                    <h3>{f.name}</h3><p>{f.short}</p><p className="aip-benefit">{f.benefit}</p><button className="btn outline" aria-expanded={chosen===f.id} aria-controls="aip-feature-detail" onClick={()=>openDetail(f.id)}>{content.capabilities.exploreLabel} {f.name}</button></article>)}</div>
                <article className="card aip-detail" id="aip-feature-detail" tabIndex={-1}>{selected?<><div className="aip-detail-top"><div><p className="aip-eyebrow">{content.capabilities.detailTitle}</p><h3>{selected.name}</h3></div><Tag soon={!selected.href} labels={content.capabilities}/></div>
                    <div className="aip-detail-grid">{[[content.capabilities.what,selected.what],[content.capabilities.benefit,selected.benefit],[content.capabilities.next,selected.conf?.next || content.capabilities.nextFallback]].map(([k,v])=><div key={k}><h4>{k}</h4><p>{v}</p></div>)}</div>
                    <div className="rb-actions">{selected.href?<a className="btn" href={applicationUrl(selected.href)}>{selected.conf?.action||selected.cta}</a>:<small>{content.capabilities.unavailable}</small>}{experiences.some(x=>x.id===selected.id)&&<button className="btn outline" onClick={()=>openSample(selected.id,true)}>{content.capabilities.experienceLabel}</button>}</div></>:<p className="aip-panel-hint">{content.capabilities.hint}</p>}</article></section>}
            {current && <section className="aip-section aip-demos" id="aip-demos" tabIndex={-1}><Heading title={content.experiences.title}>{content.experiences.description}</Heading>
                <div className="aip-demo-tabs" aria-label={content.experiences.chooseLabel}>{experiences.map(tool=><button type="button" key={tool.id} className="btn outline" aria-pressed={current.id===tool.id} onClick={()=>openSample(tool.id)}>{tool.title}</button>)}</div>
                <label className="aip-demo-select">{content.experiences.chooseLabel}<select value={current.id} onChange={e=>openSample(e.target.value)}>{experiences.map(tool=><option value={tool.id} key={tool.id}>{tool.title}</option>)}</select></label>
                <div className="aip-demo-grid">
                    <article className="card aip-demo-context"><div className="between"><h3>{current.title}</h3><span className="tag">{currentItem ? content.experiences.published : content.experiences.platform}</span></div>
                        <h4>{current.itemLabel??content.experiences.about}</h4>
                        {currentItem?<><strong>{currentItem.title}</strong><p>{currentItem.summary}</p></>:<p>{current.itemLabel?content.experiences.empty:current.tool.conf?.title || current.tool.short}</p>}
                        {current.tool.conf?.image && <figure className="aip-approved-photo aip-demo-photo"><img src={current.tool.conf.image} alt="" loading="lazy" decoding="async"/></figure>}
                    </article>
                    <article className="card aip-demo-result" aria-live="polite"><h3>{content.experiences.resultTitle}</h3><p>{current.tool.conf?.next || content.experiences.nextFallback}</p>
                        <div className="rb-actions">{currentHref && canUse(currentHref) && <a className="btn" href={applicationUrl(currentHref)}>{currentItem ? current.itemAction : current.action}</a>}</div>
                    </article>
                </div>
            </section>}
            <section className="aip-section aip-trust" id="aip-trust" tabIndex={-1}><Heading title={content.trust.title}>{notes.enabled?notes.description:undefined}</Heading>
                <div className="aip-trust-grid">{principles.map(([t,b,image],i)=><article className="card" key={t}><span className="aip-icon"><Icon image={image} name={['person','shield','news','check'][i]}/></span><h3>{t}</h3><p>{b}</p></article>)}</div>
                <div className="rb-actions"><a className="link" href={applicationUrl('/privacy')}>{content.trust.privacyLabel}</a><a className="link" href={applicationUrl('/terms')}>{content.trust.termsLabel}</a></div></section>
            {cta.enabled && <section className="aip-section aip-close" id="aip-closing" tabIndex={-1}><Heading title={cta.title}>{cta.description}</Heading>
                <div className="rb-actions">{canUse(closingHref)&&<a className="btn mintbtn" href={applicationUrl(closingHref)}>{cta.primaryLabel}</a>}{canUse(closeSecondaryHref)&&(closeSecondaryHref!=='#aip-capabilities'||features.enabled)&&(closeSecondaryHref==='#aip-capabilities'?<button className="btn outline" type="button" onClick={()=>focusSection('aip-capabilities')}>{cta.secondaryLabel}</button>:<a className="btn outline" href={applicationUrl(closeSecondaryHref)}>{cta.secondaryLabel}</a>)}</div></section>}
        </div>
    </PublicLayout>;
}
