import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { FileText, Highlighter, Pencil } from 'lucide-react';
import { workedExampleRanges } from './lessonReadingRanges';
import { LessonFormattedText } from './LessonFormattedText';
import { CourseWorkspacePanel } from './CourseWorkspace';
import type { Annotation } from './LessonWorkspaceTypes';
import type { CourseLesson } from '@/types/learning';

export function LessonReading({lesson,annotations,busy,onAnnotation,error,activeAnnotationId}: {lesson:CourseLesson;annotations:Annotation[];busy:boolean;onAnnotation:(data:Record<string,unknown>,success:()=>void)=>void;error?:string;activeAnnotationId:number|null}) {
    const bodyRef=useRef<HTMLDivElement>(null);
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
        const examples=workedExampleRanges(lesson.body,lesson.reading_sections);
        const points=[...new Set([0,chars.length,...headings.flatMap(item=>[item.start,item.end]),...examples.flatMap(item=>[item.start,item.end,...(item.headingEnd!==undefined?[item.headingEnd]:[])]),...ranges.flatMap(a=>[a.start!,a.start!+Array.from(a.quote).length])])].filter(point=>point>=0&&point<=chars.length).sort((a,b)=>a-b);
        const parts=points.slice(0,-1).map((start,i)=>({start,heading:headings.find(item=>item.start<=start&&start<item.end),legacyHeading:examples.some(item=>item.headingEnd!==undefined&&item.start<=start&&start<item.headingEnd),example:examples.find(item=>item.start<=start&&start<item.end)?.start,text:chars.slice(start,points[i+1]).join(''),marks:ranges.filter(a=>a.start!<=start&&a.start!+Array.from(a.quote).length>start)}));
        const groups:{example:number|undefined;parts:typeof parts}[]=[];
        for(const part of parts){const last=groups.at(-1);if(last&&last.example===part.example)last.parts.push(part);else groups.push({example:part.example,parts:[part]});}
        return groups;
    },[lesson.body,lesson.reading_sections,annotations]);
    const dismiss=()=>{
        rangeRef.current=null;setSelection(null);setAdding(false);setNote('');setAttempted(false);
        window.getSelection()?.removeAllRanges();
    };
    useEffect(()=>{
        if(adding||busy)return;
        let frame=0;
        const readSelection=()=>{
            const current=window.getSelection();const root=bodyRef.current;
            if(!current||!root||current.isCollapsed||!current.rangeCount){
                if(!toolbarRef.current?.contains(document.activeElement)){rangeRef.current=null;setSelection(null);}
                return;
            }
            const range=current.getRangeAt(0);
            if(!root.contains(range.startContainer)||!root.contains(range.endContainer)){
                rangeRef.current=null;setSelection(null);return;
            }
            const quote=range.toString();
            if(!quote.trim()){rangeRef.current=null;setSelection(null);return;}
            const prefix=range.cloneRange();prefix.selectNodeContents(root);prefix.setEnd(range.startContainer,range.startOffset);
            const start=Array.from(prefix.toString()).length;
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
    },[adding,busy]);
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
        onAnnotation({kind,...selection,body:kind==='note'?note.trim():null},dismiss);
    };
    const openNote=()=>{setNote('');setAttempted(false);setAdding(true);window.getSelection()?.removeAllRanges();};
    return <CourseWorkspacePanel className="pm-lesson-section pm-lesson-reading-panel"><section id="lesson-reading" className="pm-course-lesson-reading">
        {lesson.learning_outcome&&<div className="pm-lesson-outcome"><strong>Learning outcome</strong><LessonFormattedText text={lesson.learning_outcome}/></div>}
        <h2>{lesson.reading_heading||lesson.title}</h2>
        <p className="pm-learn-v3-meta pm-lesson-inline"><Pencil size={14}/>Select text to highlight it or add a private note.</p>
        <div ref={bodyRef} tabIndex={0} className="pm-course-lesson-copy pm-lesson-reading-text">{sections.map(group=>{const content=group.parts.map(part=><span key={part.start} id={part.heading?.start===part.start?`lesson-reading-section-${part.heading.index}`:undefined} className={part.heading||part.legacyHeading?'pm-lesson-reading-heading':undefined}>{part.marks.length?<mark key={part.start} data-reading-note-ids={part.marks.map(a=>a.id).join(' ')} className={part.marks.some(a=>a.id===activeAnnotationId)?'is-passage-target':undefined} tabIndex={-1}>{part.text}</mark>:<span key={part.start}>{part.text}</span>}</span>);return group.example===undefined?<Fragment key={group.parts[0].start}>{content}</Fragment>:<span key={group.parts[0].start} className="pm-lesson-worked-example">{content}</span>;})}</div>
        {selection&&!adding&&createPortal(<div ref={toolbarRef} className="pm-guide-public-shell pm-lesson-selection-toolbar" role="group" aria-label="Selected reading text actions" onPointerDown={event=>event.preventDefault()} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)&&window.getSelection()?.isCollapsed){rangeRef.current=null;setSelection(null);}}}>
            <button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={()=>save('highlight')}><Highlighter aria-hidden="true"/>Highlight</button>
            <button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={openNote}><FileText aria-hidden="true"/>Add note</button>
        </div>,document.body)}
        {attempted&&!adding&&error&&<p role="alert" className="pm-course-lesson-error">{error}</p>}
        <Dialog open={adding} onOpenChange={open=>{if(!open&&!busy)dismiss();}}>
            <DialogContent className="pm-guide-public-shell pm-lesson-reading-note-dialog" showCloseButton={false} onCloseAutoFocus={event=>{event.preventDefault();bodyRef.current?.focus({preventScroll:true});}} onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onPointerDownOutside={event=>{if(busy)event.preventDefault();}}>
                <DialogTitle>Reading note</DialogTitle>
                <DialogDescription className="pm-lesson-reading-note-quote">{selection?.quote}</DialogDescription>
                <form onSubmit={event=>{event.preventDefault();save('note');}}>
                    <div className="pm-lesson-reading-note-field"><label className="pm-guide-field-label" htmlFor="reading-note">Private note</label><textarea id="reading-note" className="pm-guide-control" placeholder="What do you want to remember?" value={note} onChange={event=>setNote(event.target.value)} maxLength={10000} rows={3} disabled={busy} aria-invalid={Boolean(attempted&&error)} aria-describedby={attempted&&error?'reading-note-error':undefined}/></div>
                    {attempted&&error&&<p id="reading-note-error" role="alert" className="pm-course-lesson-error">{error}</p>}
                    <div className="pm-course-workspace-actions"><button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={dismiss}>Cancel</button><button className="pm-guide-button" type="submit" disabled={busy||!note.trim()}>{busy?'Saving…':'Save note'}</button></div>
                </form>
            </DialogContent>
        </Dialog>
        {lesson.references&&<div className="pm-lesson-references"><h3>References</h3><p className="pm-course-lesson-copy">{lesson.references}</p></div>}
    </section></CourseWorkspacePanel>;
}
