import { memo, useCallback, useId, useLayoutEffect, useRef, useState, useMemo, type ReactNode, type ComponentProps, type CSSProperties } from 'react';
import { FileText, Phone, Mail, House, Github, Linkedin, Minus, Plus, Maximize, Minimize, Download, FileDown, Palette, ArrowLeftRight, RectangleVertical, Pencil, Sparkles } from 'lucide-react';
import { privateResumeSections as resumeSections, type ResumeDocument, type ResumeEntry } from './resumeFieldSchema';
import { resumeDesignProperties, type ResumeBuilderTemplate } from './resumeBuilderTemplates';
import type { BuilderSection } from './resumeBuilderGroups';
import { NativeResumePreview } from './NativeResumePreview';
import { ResumeIconButton } from './ResumeIconButton';
import { cleanResumeContactValue } from './resumeContactValue';
import { ResumeLengthBar, type ResumeSectionLength } from './ResumeLengthBar';
import { ResumeArrangePanel } from './ResumeArrangePanel';
import { arrangeResume, defaultResumeLayout, fitSteps, pairsEntries, resumeLayoutProperties, type ResumeLayout } from './resumeLayout';
import type { ResumeLayoutControl } from './useResumeLayout';

export type ResumeFields = Record<'name' | 'email' | 'role' | 'company' | 'location' | 'summary' | 'period' | 'responsibilities' | 'skills' | 'degree' | 'institution' | 'certification', string>;
export type ResumeExtra = { primaryExperience?: { role: string; company: string } | null; primaryEducationYear?: string | null; experiences: { role: string; company: string; period: string; responsibilities: string | null }[]; educations: { degree: string; institution: string; year?: string | null }[]; certifications: string[] };
export const emptyExtra: ResumeExtra = { experiences: [], educations: [], certifications: [] };
// i18n-skip: sample résumé content stays in English.
export const sampleResume: ResumeFields = { name: 'Samira Rahman', email: 'samira.rahman@example.com', role: 'Project Coordinator', company: 'Meghna Digital Services', location: 'Dhaka, Bangladesh', summary: 'Project coordinator supporting project planning, reporting and stakeholder communication.', period: '2023-01 – Present', responsibilities: 'Maintain delivery schedules and issue logs. Prepare weekly project status updates and coordinate stakeholder meetings.', skills: 'Project coordination\nStakeholder communication\nReporting', degree: 'Bachelor of Business Administration', institution: 'Example University', certification: 'Project management fundamentals' };

/** Joins lines that were only wrapped by the source document: the next one carries on in lower case. */
const unwrapLines = (value: string) => value.replace(/([^.!?:\n])[ \t]*\r?\n[ \t]*(?=\p{Ll})/gu, '$1 ');
const inSidebar = (block: PaperBlock) => !!block.sidebar;

type PaperBlock = { content: ReactNode; keepNext?: boolean; section?: BuilderSection; heading?: string; sidebar?: boolean };
// i18n-skip: the résumé document itself stays in English.
function buildBlocks(data: ResumeFields, document: ResumeDocument, template?:ResumeBuilderTemplate, maxBlocks=Infinity, layout:ResumeLayout=defaultResumeLayout): PaperBlock[] {
    const contacts = [
        { Icon: Phone, value: cleanResumeContactValue('phone', document.phone) },
        { Icon: Mail, value: cleanResumeContactValue('email', data.email) },
        { Icon: House, value: cleanResumeContactValue('portfolio', document.portfolio) },
        { Icon: Github, value: cleanResumeContactValue('github', document.github) },
        { Icon: Linkedin, value: cleanResumeContactValue('linkedin', document.linkedin) },
    ].filter(contact => contact.value);
    let currentSection:BuilderSection='basic';
    const amber=template?.style==='amber-sidebar';
    const {order,side:narrow}=arrangeResume(layout,unwrapLines(data.summary),document,template?.sections??resumeSections.map(s=>s.id),amber);
    const location = data.location.trim();
    const headline = document.headline?.trim();
    const role = data.role.trim();
    const blocks: PaperBlock[] = [{
        section: currentSection,
        content: <header className="pm-resume-paper-header">
            <h2>{data.name || 'Your name'}</h2>
            {headline && headline !== location && <strong>{headline}</strong>}
            {role && role !== headline && role !== location && <span className="pm-cv-current-role">{role}</span>}
            {location && <p>{location}</p>}
            <div className="pm-cv-contact">{contacts.map(({ Icon, value }, i) => <span key={i}><Icon aria-hidden="true"/>{value}</span>)}</div>
        </header>,
    }];
    const heading=(title:string)=>blocks.push({section:currentSection,content:<h3>{title}</h3>,heading:title,keepNext:true});
    const lines=(value:string|null|undefined,label?:string,bullet=false)=>(value??'').split(/\n/).map(v=>v.trim()).filter(Boolean).map((line,i)=>bullet?<p className="pm-cv-bullet" key={`${label??''}${i}`}>{label&&<b>{label}: </b>}{line.replace(/^(?:[•◦▪●○‣·*]|[-–—]\s)\s*/u, '')}</p>:<p key={`${label??''}${i}`}>{label&&<b>{label}: </b>}{line}</p>);
    const text=(value:string|null|undefined,label?:string,bullet=false)=>{for(const content of lines(value,label,bullet)) if(blocks.length<maxBlocks) blocks.push({section:currentSection,content});};
    const entry=(row:ResumeEntry)=><div className="pm-resume-paper-entry"><div className="pm-resume-paper-entry-main"><strong>{row.title}</strong>{(row.subtitle||row.employment_type)&&<p>{[row.subtitle,row.employment_type].filter(Boolean).join(' · ')}</p>}</div>{(row.location||row.period)&&<div className="pm-resume-paper-entry-side">{row.location&&<em>{row.location}</em>}{row.period&&<em>{row.period}</em>}</div>}</div>;
    const details=(row:ResumeEntry)=>[[row.description,undefined],[row.courses,'Courses'],[row.technical,'Technical Skills'],[row.soft,'Soft Skills'],[row.team,'Team Members']] as const;
    for(const id of order){
        if(blocks.length>=maxBlocks)break;
        if(id==='summary'){
            if(data.summary.trim()){currentSection='summary';heading(amber?'Resume Objective':'Personal Profile');text(unwrapLines(data.summary));}
            continue;
        }
        const section=resumeSections.find(s=>s.id===id);
        if(!section)continue;
        const rows=(document[section.id] ?? []).filter(row=>Object.values(row).some(v=>v?.trim()));
        if(!rows.length)continue;
        currentSection=section.id;heading(section.title);
        // Short entries share a line, two across. The sidebar is too narrow for that.
        if(pairsEntries(section.id,rows)&&!narrow.has(section.id)){
            for(let i=0;i<rows.length&&blocks.length<maxBlocks;i+=2)blocks.push({section:currentSection,content:<div className="pm-cv-pair">{rows.slice(i,i+2).map((row,j)=><div key={j}>{entry(row)}{details(row).flatMap(([value,label])=>lines(value,label,true))}</div>)}</div>});
            continue;
        }
        for(const row of rows){
            if(blocks.length>=maxBlocks)break;
            if(['skills','interests','languages'].includes(section.id)){
                blocks.push({section:currentSection,content:<div className="pm-cv-label-row"><strong>{row.title}</strong><p>{row.description}</p></div>});continue;
            }
            if(section.id==='achievements'){
                blocks.push({section:currentSection,content:<div className="pm-cv-achievement"><span>{row.period}</span><p>{row.title}</p><span>{row.subtitle}</span></div>});continue;
            }
            const hasDetails=details(row).some(([value])=>value?.trim());
            blocks.push({section:currentSection,content:entry(row),keepNext:hasDetails});
            for(const [value,label] of details(row))text(value,label,true);
        }
    }
    return template?.style==='amber-sidebar'?blocks.map(block=>({...block,sidebar:block.section==='basic'||narrow.has(block.section??'')})):blocks;
}

/** Render the actual document blocks at thumbnail scale without measuring or paginating every gallery item. */
export const ResumeTemplateThumbnail = memo(function ResumeTemplateThumbnail({data,document,template}:{data:ResumeFields;document:ResumeDocument;template:ResumeBuilderTemplate}) {
    const amber=template.style==='amber-sidebar';
    const blocks=useMemo(()=>amber?buildBlocks(data,document,template):buildBlocks(data,document,template,14),[data,document,template,amber]);
    const render=(items:PaperBlock[])=>items.slice(0,14).map((block,i)=><div className="pm-cv-block" key={i}>{block.content}</div>);
    return <div className="pm-resume-template-thumbnail" aria-hidden="true"><div className={`pm-resume-paper-frame resume-${template.style}`} style={resumeDesignProperties(template)}><article className="pm-resume-paper"><div className="pm-cv-page-content">{amber?<><div className="pm-cv-sidebar">{render(blocks.filter(inSidebar))}</div><div className="pm-cv-main">{render(blocks.filter(block=>!inSidebar(block)))}</div></>:render(blocks)}</div></article></div></div>;
});

const PresetResumeDraftPreview = memo(function PresetResumeDraftPreview({ data, document, template, activeSection, suggesting=false, onFullscreen, onExport, onWordExport, onTemplate, exportDisabled=false, controlsDisabled=false, fullscreen=false, layout, onSection }: { data: ResumeFields; document: ResumeDocument; template?:ResumeBuilderTemplate; onTemplate?:()=>void; activeSection?:BuilderSection; suggesting?:boolean; onFullscreen?:()=>void; onExport?:()=>void; onWordExport?:()=>void; exportDisabled?:boolean; controlsDisabled?:boolean; fullscreen?:boolean; layout?:ResumeLayoutControl; onSection?:(id:string)=>void }) {
    const measure = useRef<HTMLDivElement>(null);
    const amber=template?.style==='amber-sidebar';
    const viewport=useRef<HTMLDivElement>(null);
    const titleId=useId();
    const [zoom,setZoom]=useState<number|'width'|'fit'>('width');
    const [fitSize,setFitSize]=useState<{width:number;page:number}|null>(null);
    useLayoutEffect(()=>{
        const node=viewport.current;if(!node||!onFullscreen)return;
        const resize=()=>{const style=getComputedStyle(node);const width=node.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);const height=node.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);const availableWidth=Math.max(1,Math.floor(fullscreen?Math.min(width,794):width));const pageWidth=Math.max(1,Math.floor(height>100?Math.min(width,height*210/297):width));setFitSize(old=>old?.width===availableWidth&&old.page===pageWidth?old:{width:availableWidth,page:pageWidth});};
        resize();const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;observer?.observe(node);return()=>observer?.disconnect();
    },[!!onFullscreen,fullscreen]);
    const [pages,setPages]=useState<number[][]>([]);
    const layoutValue=layout?.value??defaultResumeLayout;
    const {order:partOrder,columns:partColumns}=layoutValue;
    const blocks=useMemo(()=>buildBlocks(data,document,template,Infinity,{...defaultResumeLayout,order:partOrder,columns:partColumns}),[data,document,template,partOrder,partColumns]);
    // Only parts with something in them can be seen, so only those are listed for arranging.
    const arrangement=arrangeResume(layoutValue,unwrapLines(data.summary),document,template?.sections??resumeSections.map(s=>s.id),amber);
    const parts=arrangement.order.flatMap(id=>{
        const section=resumeSections.find(s=>s.id===id);
        const filled=id==='summary'?!!data.summary.trim():!!section&&(document[section.id]??[]).some(row=>Object.values(row).some(v=>v?.trim()));
        return filled?[{id,title:id==='summary'?(amber?'Resume Objective':'Personal Profile'):section!.title,column:arrangement.side.has(id)?'side' as const:'main' as const}]:[];
    });
    const layoutStyle=useMemo(()=>resumeLayoutProperties(layoutValue),[layoutValue]);
    const [longest,setLongest]=useState<ResumeSectionLength[]>([]);
    /** Splits the measured blocks over A4 pages, using the sizes that are on screen now. */
    const paginateNow=useCallback(()=>{
        const node=measure.current;if(!node)return null;
        const children=Array.from(node.querySelectorAll<HTMLElement>('[data-measure-index]'));
        const width=node.getBoundingClientRect().width;
        if(!width)return null;
        // A4 ratio minus top/bottom paper margins and footer space.
        const paper = node.closest('.pm-resume-paper') as HTMLElement | null;
        const paperWidth = paper?.getBoundingClientRect().width ?? width / .89;
        const style = paper ? getComputedStyle(paper) : null;
        const available=paperWidth*297/210-(parseFloat(style?.paddingTop??'0')+parseFloat(style?.paddingBottom??'0'))-paperWidth*(amber ? .115 : .035);
        const heights=new Map(children.map(child=>[Number(child.dataset.measureIndex),child.getBoundingClientRect().height]));
        const paginate=(indices:number[])=>{
            const result:number[][]=[[]];let used=0;
            indices.forEach((i,pos)=>{
                const height=heights.get(i)??0;
                let next=height;let j=pos;while(blocks[indices[j]]?.keepNext&&j+1<indices.length)next+=heights.get(indices[++j])??0;
                if(result[result.length-1].length&&used+next>available){result.push([]);used=0;}
                result[result.length-1].push(i);used+=height;
            });return result;
        };
        const indices=blocks.map((_,i)=>i);
        const left=amber?paginate(indices.filter(i=>inSidebar(blocks[i]))):paginate(indices);
        const right=amber?paginate(indices.filter(i=>!inSidebar(blocks[i]))):[];
        const sizes=new Map<BuilderSection,number>();
        blocks.forEach((block,i)=>{if(block.section&&block.section!=='basic')sizes.set(block.section,(sizes.get(block.section)??0)+(heights.get(i)??0)/available);});
        return {
            pages:Array.from({length:Math.max(left.length,right.length)},(_,i)=>[...(left[i]??[]),...(right[i]??[])]),
            longest:[...sizes].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([id,size])=>({id,title:id==='summary'?'Personal Profile':resumeSections.find(section=>section.id===id)?.title??id,pages:Math.max(.1,Math.round(size*10)/10)})),
        };
    },[blocks,amber]);
    useLayoutEffect(()=>{
        const node=measure.current;if(!node)return;
        const update=()=>{
            const result=paginateNow();if(!result)return;
            setPages(old=>JSON.stringify(old)===JSON.stringify(result.pages)?old:result.pages);
            setLongest(old=>JSON.stringify(old)===JSON.stringify(result.longest)?old:result.longest);
        };
        update();const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(update):null;observer?.observe(node);
        let active=true;window.document.fonts?.ready.then(()=>{if(active)update();});
        return()=>{active=false;observer?.disconnect();};
    },[paginateNow,layoutStyle]);
    /** Tries tighter layouts on the hidden copy and keeps the first one that reaches the goal. */
    const fitToGoal=()=>{
        const frame=measure.current?.closest<HTMLElement>('.pm-resume-paper-frame');
        const steps=fitSteps(layoutValue);
        if(!layout||!frame||!steps.length)return;
        const apply=(style:CSSProperties)=>Object.entries(style).forEach(([name,value])=>frame.style.setProperty(name,String(value)));
        const chosen=steps.find(step=>{apply(resumeLayoutProperties(step));return (paginateNow()?.pages.length??Infinity)<=layoutValue.pages;})??steps[steps.length-1];
        apply(layoutStyle);
        layout.change(chosen,true);
    };
    const visiblePages=pages.length&&pages.flat().length===blocks.length?pages:[blocks.map((_,i)=>i)];
    const adjustable=!!onFullscreen;
    const paperWidth=typeof zoom==='number'?794*zoom/100:fitSize?.[zoom==='width'?'width':'page'];
    const effectiveZoom=typeof zoom==='number'?zoom:Math.round((paperWidth??794)/794*100);
    // Leave the original Oxford heading clean; section decorations are editor-only.
    const isHighlighted=(index:number|undefined)=>adjustable&&activeSection!==undefined&&activeSection!=='basic'&&index!==undefined&&blocks[index]?.section===activeSection;
    const activePage=activeSection?visiblePages.findIndex(page=>page.some(i=>blocks[i]?.section===activeSection)):-1;
    const sectionLabel=activeSection==='summary'?'Personal Profile':resumeSections.find(section=>section.id===activeSection)?.title??'';
    // Scroll only the document viewport, after pagination has committed. Do not scroll the outer page or jump on each keystroke.
    useLayoutEffect(()=>{
        const node=viewport.current;
        if(!adjustable||!node||!activeSection||activePage<0)return;
        const target=node.querySelector<HTMLElement>(`.pm-cv-page-content [data-resume-section="${activeSection}"]`);
        if(target){const offset=target.getBoundingClientRect().top-node.getBoundingClientRect().top+node.scrollTop;node.scrollTo({top:Math.max(0,offset-16)});}
    },[adjustable,activeSection,activePage]);
    // Group contiguous blocks only within each page; continuation pages remain independent.
    const groupedPage=(page:number[])=>{
        const groups:number[][]=[];
        for(const i of page){const last=groups[groups.length-1];if(last&&blocks[last[0]]?.section===blocks[i]?.section)last.push(i);else groups.push([i]);}
        return groups;
    };
    const renderMeasured=(indices:number[])=>indices.map(i=><div className="pm-cv-block" data-measure-index={i} key={i}>{blocks[i].content}</div>);
    const allIndices=blocks.map((_,i)=>i);
    const renderGroups=(page:number[])=>groupedPage(page).map(group=>{const highlight=isHighlighted(group[0]);return <div key={group[0]} className={`pm-cv-section${highlight?' is-editing':''}${highlight&&suggesting?' is-suggesting':''}`} data-resume-section={blocks[group[0]]?.section} title={onSection&&adjustable?'Click to edit this section':undefined} onClick={onSection&&adjustable&&!controlsDisabled?()=>{const id=blocks[group[0]]?.section;if(id&&!window.getSelection()?.toString())onSection(id);}:undefined}>{group.map(i=><div className="pm-cv-block" key={i}>{highlight&&blocks[i]?.heading?<h3 className="pm-cv-editing-heading">{blocks[i].heading}<span className="pm-cv-editing-badge" role="status">{suggesting?<Sparkles aria-hidden="true"/>:<Pencil aria-hidden="true"/>}{suggesting?'Live Preview: AI Suggestions':`Editing: ${sectionLabel}`}</span></h3>:blocks[i]?.content}</div>)}</div>;});
    return <section className="pm-resume-builder-card pm-resume-preview-card" aria-labelledby={titleId}>
        <header className="pm-resume-builder-row"><h3 id={titleId}><FileText aria-hidden="true"/> {fullscreen?'Résumé preview':'Live A4 preview'}</h3><div className="pm-resume-preview-meta">{adjustable&&<span className="pm-resume-template-name" title={template?.name}>{template?.name??'Default template'}</span>}<span className="pm-resume-builder-meta">{visiblePages.length} {visiblePages.length===1?'page':'pages'}</span></div></header>
        {adjustable&&<div className="pm-resume-preview-controls">
            {layout&&<ResumeLengthBar control={layout} pages={visiblePages.length} longest={longest} disabled={controlsDisabled} onFit={fitToGoal} onSection={onSection}/>}
            {layout&&<ResumeArrangePanel control={layout} parts={parts} order={arrangement.order} twoColumns={amber} disabled={controlsDisabled}/>}
            <div className="pm-resume-zoom" role="group" aria-label="Document zoom">
                <ResumeIconButton label="Zoom out" disabled={effectiveZoom<=25} onClick={()=>setZoom(Math.max(25,effectiveZoom-25))}><Minus aria-hidden="true"/></ResumeIconButton>
                <button type="button" className="pm-button pm-button-outline pm-resume-zoom-value" aria-label={`Zoom ${effectiveZoom} percent; reset to 100 percent`} title="Reset zoom to 100%" onClick={()=>setZoom(100)}>{effectiveZoom}%</button>
                <ResumeIconButton label="Zoom in" disabled={effectiveZoom>=200} onClick={()=>setZoom(Math.min(200,effectiveZoom+25))}><Plus aria-hidden="true"/></ResumeIconButton>
            </div>
            <div className="pm-resume-view-tools" role="group" aria-label="Preview actions">
                {zoom==='width'?<ResumeIconButton label="Fit to Page" onClick={()=>setZoom('fit')}><RectangleVertical aria-hidden="true"/></ResumeIconButton>:<ResumeIconButton label="Fit width" onClick={()=>setZoom('width')}><ArrowLeftRight aria-hidden="true"/></ResumeIconButton>}
                {!fullscreen&&<ResumeIconButton label="Fullscreen preview" onClick={onFullscreen} disabled={controlsDisabled}><Maximize aria-hidden="true"/></ResumeIconButton>}
                {onTemplate&&<ResumeIconButton label={`Choose template: ${template?.name??'Default template'}`} onClick={onTemplate} disabled={controlsDisabled}><Palette aria-hidden="true"/></ResumeIconButton>}
                <ResumeIconButton label="Export PDF" onClick={onExport} disabled={exportDisabled}><Download aria-hidden="true"/></ResumeIconButton>
            </div>
            {fullscreen?<div className="pm-resume-fullscreen-actions">{onWordExport&&<button type="button" className="pm-button pm-button-outline" disabled={exportDisabled} onClick={onWordExport}><FileDown aria-hidden="true"/> Word résumé</button>}<button type="button" className="pm-button pm-button-outline" onClick={onFullscreen}><Minimize aria-hidden="true"/> Return to editor</button></div>:null}
        </div>}
        <div ref={viewport} className="pm-resume-paper-viewport" tabIndex={adjustable?0:undefined} aria-label="Résumé document pages"><div className={`pm-resume-paper-frame resume-${template?.style??'classic'}`} style={{...resumeDesignProperties(template), ...layoutStyle, width:adjustable?paperWidth:undefined}}><div className="pm-cv-measure pm-resume-paper" aria-hidden="true"><div ref={measure} className={amber?'pm-cv-page-content':undefined}>{amber?<><div className="pm-cv-sidebar">{renderMeasured(allIndices.filter(i=>inSidebar(blocks[i])))}</div><div className="pm-cv-main">{renderMeasured(allIndices.filter(i=>!inSidebar(blocks[i])))}</div></>:renderMeasured(allIndices)}</div></div>
        {visiblePages.map((page,index)=><article className="pm-resume-paper" key={index} aria-label={`Résumé page ${index+1}`}><div className="pm-cv-page-content">{amber?<><div className="pm-cv-sidebar">{renderGroups(page.filter(i=>inSidebar(blocks[i])))}</div><div className="pm-cv-main">{renderGroups(page.filter(i=>!inSidebar(blocks[i])))}</div></>:renderGroups(page)}</div><footer className="pm-cv-footer"><span>{new Intl.DateTimeFormat('en',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date()).toUpperCase()}</span><span>{index+1}</span></footer></article>)}
        </div></div>
    </section>;
});

/** Native templates must never be rendered through the built-in preset renderer. */
export function ResumeDraftPreview(props: ComponentProps<typeof PresetResumeDraftPreview>) {
    if (props.template?.style === 'native-word') return <NativeResumePreview key={props.template.id} {...props} template={props.template}/>;
    return <PresetResumeDraftPreview {...props}/>;
}
