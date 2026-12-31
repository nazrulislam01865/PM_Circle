import { applicationUrl } from '@/lib/application-url';
import { tr } from '@/lib/i18n';
import { linkFromClasses, parseRichImage, paragraphStyle } from './readingFormattingRanges';
import { LessonFigure } from './LessonFigure';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { FileText, Highlighter, Sparkles } from 'lucide-react';
import { readingFormattingRanges, readingParagraphRanges, contentBoxRanges, contentBoxStyle, plainFormattedText, decorationFromClasses, decorationStyle } from './readingFormattingRanges';
import { readingRangeText, workedExampleRanges } from './lessonReadingRanges';
import { inline, LessonFormattedText } from './LessonFormattedText';
import { CourseWorkspacePanel } from './CourseWorkspace';
import type { Annotation } from './LessonWorkspaceTypes';
import type { CourseLesson } from '@/types/learning';
import type { LessonAiInvitation } from './LessonAiAssistant';

export function LessonReading({lesson,badges,annotations,busy,onAnnotation,error,activeAnnotationId,onAskAi,media,onContinue}: {lesson:CourseLesson;badges?:{newSections:string[];updatedSections:string[]}|null;annotations:Annotation[];busy:boolean;onAnnotation?:(data:Record<string,unknown>,success:()=>void)=>void;error?:string;activeAnnotationId:number|null;onAskAi?:(invitation:LessonAiInvitation)=>void;media?:ReactNode;onContinue?:()=>void}) {
    const bodyRef=useRef<HTMLDivElement>(null);
    const mediaRef=useRef<HTMLDivElement>(null);
    const toolbarRef=useRef<HTMLDivElement>(null);
    const rangeRef=useRef<Range|null>(null);
    const [selection,setSelection]=useState<{start:number;quote:string}|null>(null);
    const [attempted,setAttempted]=useState(false);
    const [adding,setAdding]=useState(false);
    const [note,setNote]=useState('');
    const sections=useMemo(()=>{
        const chars=Array.from(lesson.body);
        const ranges=annotations.filter(a=>a.start!==null&&a.kind!=='discussion'&&chars.slice(a.start,a.start+Array.from(a.quote).length).join('')===a.quote);
        let offset=0;
        const headings=(lesson.reading_sections ?? []).map((part,index)=>{const start=offset;const end=start+Array.from(part.heading).length;offset=end+1+Array.from(part.body).length+2;return {start,end,index:index+1};});
        const examples=workedExampleRanges(lesson.body,lesson.reading_sections,lesson.reading_formatted?plainFormattedText:undefined);
        const formats=lesson.reading_formatted?readingFormattingRanges(lesson.body):[];
        const paragraphs=lesson.reading_formatted?readingParagraphRanges(lesson.body):[];
        const images=formats.filter(item=>item.className==='pm-reading-inline-image'||item.className==='pm-reading-figure');
        const safeRanges=ranges.filter(a=>!images.some(image=>a.start!<image.end&&a.start!+Array.from(a.quote).length>image.start));
        const boxes=lesson.reading_formatted?contentBoxRanges(lesson.body):[];
        const points=[...new Set([0,chars.length,...boxes.flatMap(box=>[box.start,box.end]),...headings.flatMap(item=>[item.start,item.end]),...formats.flatMap(item=>[item.start,item.end]),...examples.flatMap(item=>[item.start,item.end,...(item.headingEnd!==undefined?[item.headingEnd]:[])]),...paragraphs.flatMap(item=>[item.start,item.end]),...safeRanges.flatMap(a=>[a.start!,a.start!+Array.from(a.quote).length])])].filter(point=>point>=0&&point<=chars.length).sort((a,b)=>a-b);
        const parts=points.slice(0,-1).map((start,i)=>({start,format:formats.filter(item=>item.start<=start&&start<item.end).map(item=>item.className).join(' '),heading:headings.find(item=>item.start<=start&&start<item.end),legacyHeading:examples.some(item=>item.headingEnd!==undefined&&item.start<=start&&start<item.headingEnd),example:examples.find(item=>item.start<=start&&start<item.end)?.start,text:chars.slice(start,points[i+1]).join(''),paragraph:paragraphs.find(item=>item.start<=start&&start<item.end),marks:safeRanges.filter(a=>a.start!<=start&&a.start!+Array.from(a.quote).length>start)}));
        const headingAnchors=new Map<number,number>();
        for(const part of parts){if(part.heading&&!part.format.split(' ').includes('pm-reading-markup')&&!headingAnchors.has(part.heading.index))headingAnchors.set(part.heading.index,part.start);}
        const groups:{example:number|undefined;box:typeof boxes[number]|undefined;parts:typeof parts;headingAnchors:Map<number,number>}[]=[];
        for(const part of parts){const box=boxes.find(item=>item.start<=part.start&&part.start<item.end);const last=groups.at(-1);if(last&&last.box===box&&(box||last.example===part.example)){last.parts.push(part);last.example??=part.example;}else groups.push({example:part.example,box,parts:[part],headingAnchors});}
        return groups;
    },[lesson.body,lesson.reading_sections,lesson.reading_formatted,annotations]);
    // Drawn by CSS from an attribute: extra text inside the reading would shift every saved highlight.
    const sectionBadge=(index:number)=>{const heading=lesson.reading_sections?.[index-1]?.heading.trim()??'';return badges?.newSections.includes(heading)?tr('New'):badges?.updatedSections.includes(heading)?tr('Updated'):undefined;};
    const hasReading=!!lesson.body.trim();
    const exampleIndex=sections.findIndex(group=>group.example!==undefined);
    const mediaContent=media?<div ref={mediaRef} className="pm-lesson-reading-media">{media}</div>:null;
    const dismiss=()=>{
        rangeRef.current=null;setSelection(null);setAdding(false);setNote('');setAttempted(false);
        window.getSelection()?.removeAllRanges();
    };
    useEffect(()=>{
        // Without a place to save it, a selection is only a selection.
        if(adding||busy||!onAnnotation)return;
        let frame=0;
        const readSelection=()=>{
            const current=window.getSelection();const root=bodyRef.current;
            if(!current||!root||current.isCollapsed||!current.rangeCount){
                if(!toolbarRef.current?.contains(document.activeElement)){rangeRef.current=null;setSelection(null);}
                return;
            }
            const range=current.getRangeAt(0);
            if(!root.contains(range.startContainer)||!root.contains(range.endContainer)||mediaRef.current?.contains(range.startContainer)||mediaRef.current?.contains(range.endContainer)){
                rangeRef.current=null;setSelection(null);return;
            }
            if(Array.from(root.querySelectorAll('.pm-reading-inline-image,.pm-reading-figure')).some(node=>range.intersectsNode(node))){rangeRef.current=null;setSelection(null);return;}
            const quote=readingRangeText(range,mediaRef.current);
            if(!quote.trim()){rangeRef.current=null;setSelection(null);return;}
            const prefix=range.cloneRange();prefix.selectNodeContents(root);prefix.setEnd(range.startContainer,range.startOffset);
            const start=Array.from(readingRangeText(prefix,mediaRef.current)).length;
            // Match the existing server validation and Unicode character offsets.
            if(start>20000||Array.from(quote).length>20000){rangeRef.current=null;setSelection(null);return;}
            const previous=rangeRef.current;
            if(!previous||previous.startContainer!==range.startContainer||previous.startOffset!==range.startOffset||previous.endContainer!==range.endContainer||previous.endOffset!==range.endOffset)setAttempted(false);
            rangeRef.current=range.cloneRange();
            setSelection(old=>old?.start===start&&old.quote===quote?old:{start,quote});
        };
        const handle=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(readSelection);};
        const outside=(event:PointerEvent)=>{
            if(event.target instanceof Node&&!bodyRef.current?.contains(event.target)&&!toolbarRef.current?.contains(event.target)){
                rangeRef.current=null;setSelection(null);setAttempted(false);
            }
        };
        const key=(event:KeyboardEvent)=>{
            if(!rangeRef.current||!toolbarRef.current)return;
            if(event.key==='Escape'){rangeRef.current=null;setSelection(null);window.getSelection()?.removeAllRanges();}
            if(event.key==='Tab'&&!event.shiftKey&&(document.activeElement===document.body||bodyRef.current?.contains(document.activeElement))){
                event.preventDefault();toolbarRef.current.querySelector('button')?.focus();
            }
        };
        document.addEventListener('selectionchange',handle);
        document.addEventListener('pointerdown',outside);
        document.addEventListener('keydown',key);
        return()=>{cancelAnimationFrame(frame);document.removeEventListener('selectionchange',handle);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
    },[adding,busy,!onAnnotation]);
    useLayoutEffect(()=>{
        if(!selection||adding)return;
        const toolbar=toolbarRef.current;
        if(!toolbar)return;
        let frame=0;
        const position=()=>{
            const range=rangeRef.current;
            if(!range||!bodyRef.current?.contains(range.startContainer)){toolbar.style.visibility='hidden';return;}
            const rects=Array.from(range.getClientRects()).filter(rect=>rect.width>0&&rect.height>0);
            const viewport=window.visualViewport;
            const left=viewport?.offsetLeft??0,top=viewport?.offsetTop??0;
            const right=left+(viewport?.width??window.innerWidth),bottom=top+(viewport?.height??window.innerHeight);
            const rect=rects.find(item=>item.bottom>top&&item.top<bottom&&item.right>left&&item.left<right);
            if(!rect){toolbar.style.visibility='hidden';return;}
            const gap=parseFloat(getComputedStyle(toolbar).paddingTop)||4;
            const above=rect.top-toolbar.offsetHeight-gap;
            const below=rect.bottom+gap;
            toolbar.style.left=`${Math.max(left+gap,Math.min(rect.left,right-toolbar.offsetWidth-gap))}px`;
            toolbar.style.top=`${Math.max(top+gap,Math.min(above>=top+gap?above:below,bottom-toolbar.offsetHeight-gap))}px`;
            toolbar.style.visibility='visible';
        };
        const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(position);};
        position();
        window.addEventListener('scroll',schedule,true);window.addEventListener('resize',schedule);
        window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);
        return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule,true);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);};
    },[selection,adding]);
    const save=(kind:'highlight'|'note')=>{
        if(!selection||busy||(kind==='note'&&!note.trim()))return;
        setAttempted(true);
        onAnnotation?.({kind,...selection,body:kind==='note'?note.trim():null},dismiss);
    };
    const openNote=()=>{setNote('');setAttempted(false);setAdding(true);window.getSelection()?.removeAllRanges();};
    return <CourseWorkspacePanel className="pm-lesson-section pm-lesson-reading-panel co-reading"><section id="lesson-reading" tabIndex={-1} aria-labelledby="lesson-reading-title" className="pm-course-lesson-reading">
        {!hasReading&&mediaContent}
        {lesson.learning_outcome&&<div className="pm-lesson-outcome"><strong>Learning outcome</strong><LessonFormattedText text={lesson.learning_outcome}/></div>}
        <div className="co-reading-label">{lesson.reading_heading?<><span className="co-reading-kicker">Reading</span><h2 id="lesson-reading-title">{lesson.reading_heading}</h2></>:<h2 id="lesson-reading-title">Reading</h2>}
        {hasReading&&onAnnotation&&<p className="small">Select text to highlight it or attach a note.</p>}</div>
        {hasReading&&<div ref={bodyRef} tabIndex={0} className="pm-course-lesson-copy pm-lesson-reading-text">{sections.map((group,index)=>{const blocks:{paragraph:typeof group.parts[number]['paragraph'];content:ReactNode[]}[]=[];for(const part of group.parts){const names=part.format.split(' ');const image=names.includes('pm-reading-inline-image')?parseRichImage(part.text):null;const figure=names.includes('pm-reading-figure');const link=linkFromClasses(names);const linked=(content:ReactNode)=>link?<a className="pm-rich-link" href={link} target="_blank" rel="noopener noreferrer nofollow">{content}</a>:content;const element=<span key={part.start} id={part.heading&&group.headingAnchors.get(part.heading.index)===part.start?`lesson-reading-section-${part.heading.index}`:undefined} data-update={part.heading&&group.headingAnchors.get(part.heading.index)===part.start?sectionBadge(part.heading.index):undefined} style={decorationStyle(decorationFromClasses(part.format.split(' ')))} className={[part.heading||part.legacyHeading?'pm-lesson-reading-heading':'',part.format].filter(Boolean).join(' ') || undefined}>{figure?<><span className="pm-reading-image-source" aria-hidden="true">{part.text}</span><span data-reading-figure=""><LessonFigure source={part.text} inline={inline}/></span></>:image?<><span className="pm-reading-image-source" aria-hidden="true">{part.text}</span><img className="pm-rich-image" src={applicationUrl(image.url)} alt={image.alt} style={{width:`${image.width}%`}} loading="lazy"/></>:part.marks.length?<mark data-reading-note-ids={part.marks.map(a=>a.id).join(' ')} className={part.marks.some(a=>a.id===activeAnnotationId)?'is-passage-target':undefined} tabIndex={-1}>{linked(part.text)}</mark>:<span>{linked(part.text)}</span>}</span>;const last=blocks.at(-1);if(last&&last.paragraph===part.paragraph)last.content.push(element);else blocks.push({paragraph:part.paragraph,content:[element]});}const content=blocks.map((block,i)=>block.paragraph?<span className="pm-rich-reading-paragraph" key={i} style={paragraphStyle(block.paragraph.align,block.paragraph.indent)}>{block.content}</span>:<Fragment key={i}>{block.content}</Fragment>);return <Fragment key={group.parts[0].start}>{index===exampleIndex&&mediaContent}{group.box?<span className="pm-rich-content-box" style={contentBoxStyle(group.box.decoration)}>{content}</span>:group.example===undefined?content:<span className="pm-lesson-worked-example">{content}</span>}</Fragment>;})}</div>}
        {hasReading&&exampleIndex===-1&&mediaContent}
        {selection&&!adding&&createPortal(<div ref={toolbarRef} className="pmw-prototype pm-guide-public-shell pm-lesson-selection-toolbar" role="group" aria-label="Selected reading text actions" onPointerDown={event=>event.preventDefault()} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)&&window.getSelection()?.isCollapsed){rangeRef.current=null;setSelection(null);}}}>
            <button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={()=>save('highlight')}><Highlighter aria-hidden="true"/>Highlight</button>
            <button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={openNote}><FileText aria-hidden="true"/>Add note</button>
            {onAskAi&&<button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={()=>{onAskAi({text:'Explain this selected passage',context:{focus:'reading',selection_start:selection.start,selection_length:Math.min(2000,Array.from(selection.quote).length)},label:'Selected reading passage'});dismiss();}}><Sparkles aria-hidden="true"/>Ask AI</button>}
        </div>,document.body)}
        {attempted&&!adding&&error&&<p role="alert" className="pm-course-lesson-error">{error}</p>}
        <Dialog open={adding} onOpenChange={open=>{if(!open&&!busy)dismiss();}}>
            <DialogContent className="pmw-prototype pm-guide-public-shell pm-lesson-reading-note-dialog" showCloseButton={false} onCloseAutoFocus={event=>{event.preventDefault();bodyRef.current?.focus({preventScroll:true});}} onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onPointerDownOutside={event=>{if(busy)event.preventDefault();}}>
                <DialogTitle>Reading note</DialogTitle>
                <DialogDescription className="pm-lesson-reading-note-quote">{selection?.quote}</DialogDescription>
                <form onSubmit={event=>{event.preventDefault();save('note');}}>
                    <div className="pm-lesson-reading-note-field"><label className="pm-guide-field-label" htmlFor="reading-note">Private note</label><textarea id="reading-note" className="pm-guide-control" placeholder="What do you want to remember?" value={note} onChange={event=>setNote(event.target.value)} maxLength={10000} rows={3} disabled={busy} aria-invalid={Boolean(attempted&&error)} aria-describedby={attempted&&error?'reading-note-error':undefined}/></div>
                    {attempted&&error&&<p id="reading-note-error" role="alert" className="pm-course-lesson-error">{error}</p>}
                    <div className="pm-course-workspace-actions"><button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={dismiss}>Cancel</button><button className="pm-guide-button" type="submit" disabled={busy||!note.trim()}>{busy?'Saving…':'Save note'}</button></div>
                </form>
            </DialogContent>
        </Dialog>
        {onAskAi&&!!lesson.reading_sections?.length&&<section className="pm-lesson-ai-reading-actions" aria-labelledby="lesson-ask-ai-title"><h3 id="lesson-ask-ai-title"><Sparkles size={16} aria-hidden="true"/>Ask AI to explain a section</h3><p className="pm-learn-v3-meta">Pick a section and the AI Assistant explains it in plain words.</p><div>{lesson.reading_sections.map((part,index)=><button key={index} type="button" className="pm-lesson-ai-chip" onClick={()=>onAskAi({text:'Explain this reading section',context:{focus:'reading',reading_section:index+1},label:plainFormattedText(part.heading)})}><span className="pm-lesson-ai-chip-index">{index+1}</span><span>{plainFormattedText(part.heading)}</span></button>)}</div></section>}

        {onContinue&&<button className="pm-guide-button pm-lesson-continue" type="button" onClick={onContinue}>Continue to practice</button>}
    </section></CourseWorkspacePanel>;
}
