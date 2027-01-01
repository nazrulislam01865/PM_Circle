import { Formatted } from '@/components/learning/Formatted';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';
import { BookOpen, Check, Clock3, FileText, Folder, MessageCircle, NotebookPen, Sparkles, Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CourseLink, CourseSurface } from '@/components/learning/CoursePrototype';
import { CourseProgress, CourseWorkspacePanel } from '@/components/learning/CourseWorkspace';
import { CueCards, isCueDue, KnowledgeCheck } from '@/components/learning/LessonStudyCards';
import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import { LinkedReferences } from '@/components/learning/LinkedReferences';
import { CourseResourceList } from '@/components/learning/CourseResourceList';
import { LessonGlossaryTable } from '@/components/learning/LessonGlossaryTable';
import { LessonTakeawayTable } from '@/components/learning/LessonTakeawayTable';
import { LessonCourseOutline } from '@/components/learning/LessonCourseOutline';
import { LessonAiAssistant, type LessonAiInvitation } from '@/components/learning/LessonAiAssistant';
import { LessonImage } from '@/components/learning/LessonImage';
import { LessonUpdateNotice, UpdateBadge, type LessonUpdateData } from '@/components/learning/CourseUpdates';
import { LessonReading } from '@/components/learning/LessonReading';
import { LessonPreview } from '@/components/learning/LessonPreview';
import { LessonCourseEngagement, type LessonCourseEngagementData } from '@/components/learning/LessonCourseEngagement';
import { LessonDiscussion, LessonNotes } from '@/components/learning/LessonCommunityPanels';
import { emptyWorkspace, type Annotation, type CueState, type Discussion, type LessonFeedback, type LessonQuestion, type LessonWorkspaceData, type Recommendation } from '@/components/learning/LessonWorkspaceTypes';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { courseLearningRoot, courseLessonHref, demoCourseHref, type CourseLesson, type CourseLessonSummary, type CourseLessonProgress, type DemoCourseDetailData, type CourseResourceData } from '@/types/learning';

type Props = { course: Omit<DemoCourseDetailData, 'lessons'>; lesson: CourseLesson; update?: LessonUpdateData | null; staffPreview?: boolean; staffReturn?: string | null; progress: CourseLessonProgress; notes: string; question: LessonQuestion | null; questions?: LessonQuestion[]; resources: (CourseResourceData & { isPdf: boolean })[]; references?: CourseResourceData[]; canRead: boolean; preview?: boolean; workspace?: LessonWorkspaceData; engagement?: LessonCourseEngagementData; takeawayLabels?: Record<string,string> };
type Tab = 'lesson'|'ai-assistant'|'discussion'|'notes'|'transcript'|'resources'|'references';
type Panel = 'content'|'course-review'|'due'|'all-notes';
type CourseNoteGroup = { key:string; position:number|null; title:string; earlier?:{until:string|null;href:string;current:number|null}|null; note:string; annotations:{id:number;kind:string;quote:string|null;body:string|null}[] }; 
async function lessonRequest<T>(url: string, body: Record<string, unknown>): Promise<T> {
    const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(url), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': csrf, 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    if (response.ok && data) return data as T;
    const retry = Number(response.headers.get('Retry-After'));
    if (response.status === 429) throw new Error(`Too many requests. ${retry > 0 ? `Try again in ${retry} seconds.` : 'Please try again shortly.'}`);
    if (response.status === 401 || response.status === 419) throw new Error('Your session expired. Refresh the page and sign in again if needed.');
    if (response.status === 403) throw new Error('Your enrollment or membership does not currently allow this action.');
    if (response.status === 409) throw new Error('This lesson has changed. Reload the page before continuing.');
    if (response.status === 422) throw new Error(data?.errors ? Object.values(data.errors).flat().join(' ') : 'Check your input and try again.');
    throw new Error('The request could not be completed. Please try again.');
}

function CourseContentLessonLink({ item, current, href }: { item: CourseLessonSummary; current: boolean; href: string }) {
    return <Link className={`pm-course-lesson-item${item.completed ? ' is-completed' : ''}${current ? ' is-active' : ''}`} href={applicationUrl(href)} aria-current={current ? 'step' : undefined}>
        <strong className="pm-course-lesson-item-title">{item.completed && <Check className="pm-course-lesson-completed-icon" aria-hidden="true"/>}<span>{item.title}</span></strong>
        <span>Lesson {item.position} · {item.completed ? 'Completed' : item.hasVideo ? 'Video & reading' : 'Reading'}</span>
    </Link>;
}


function LessonContent({course,lesson,update,progress,notes,question:legacyQuestion,questions,resources,references=[],workspace=emptyWorkspace,engagement,takeawayLabels}:Props) {
    const page=usePage<{ auth?: { user?: { settings?: { playback_speed?: string; show_captions?: boolean } } } }>();
    const root=courseLearningRoot(page.url);const base=`${demoCourseHref(course.slug)}/lessons/${lesson.position}`;
    const safeVideo=lesson.video_url&&(/^https:\/\//i.test(lesson.video_url)||(course.slug==='workspace-demo-project-foundations'&&lesson.video_url==='/demo/learning/delivery-approaches.mp4'))?lesson.video_url:null;
    const [videoFailed,setVideoFailed]=useState(false);const [duration,setDuration]=useState(lesson.video_seconds??null);
    const [invitation,setInvitation]=useState<LessonAiInvitation|null>(null);const [activeReading,setActiveReading]=useState<number|null>(null);
    const [tab,setTab]=useState<Tab>('lesson');const [aiOpened,setAiOpened]=useState(false);const [panel,setPanel]=useState<Panel|null>(null);
    const [reviewing,setReviewing]=useState(false);const [status,setStatus]=useState(progress);
    const [cueState,setCueState]=useState<CueState>(workspace.cueState);const [annotations,setAnnotations]=useState(workspace.annotations);
    const [activeAnnotationId,setActiveAnnotationId]=useState<number|null>(null);
    const [discussion,setDiscussion]=useState(workspace.discussion);
    const [allNotes,setAllNotes]=useState<CourseNoteGroup[]|null>(null);
    const notesReturnFocus=useRef<HTMLElement|null>(null);
    const mobileContentTrigger=useRef<HTMLButtonElement|null>(null);
    const notesTitle=useRef<HTMLHeadingElement|null>(null);
    const [note,setNote]=useState(notes);const [savedNote,setSavedNote]=useState(notes);const [message,setMessage]=useState('');
    const [feedback,setFeedback]=useState<Record<number,LessonFeedback>>(workspace.checked);
    const [choices,setChoices]=useState<Record<number,string>>(()=>Object.fromEntries(Object.entries(workspace.checked).map(([id,answer])=>[id,answer.selected])));
    const [busy,setBusy]=useState<string|null>(null);const lock=useRef(false);const [error,setError]=useState('');const [errorAction,setErrorAction]=useState('');
    const currentDone=status.lessons.find(item=>item.position===lesson.position)?.completed??false;
    const knowledgeChecks=questions??(legacyQuestion?[legacyQuestion]:[]);
    const cards=workspace.cards;const due=cards.filter(card=>isCueDue(cueState[card.key])).length;
    const title=lesson.title;
    const readMinutes=lesson.read_minutes??Math.max(1,Math.ceil(lesson.body.trim().split(/\s+/).filter(Boolean).length/200));
    const metadata=`Lesson ${lesson.position} of ${status.total} · ${readMinutes} min read${safeVideo&&duration?` · ${duration<60?`${Math.round(duration)} sec`:`${Math.floor(duration/60)} min${Math.round(duration%60)?` ${Math.round(duration%60)} sec`:''}`} video`:safeVideo?' · Video':''}`;
    const currentTab=(value:Tab)=>{setTab(value);window.history.replaceState(window.history.state,'',`#${value}`);};
    useEffect(()=>{const sync=()=>{const hash=window.location.hash.slice(1);if(['discussion','notes','transcript','lesson','resources','references','ai-assistant'].includes(hash)&&!(hash==='transcript'&&!safeVideo))setTab(hash as Tab);};sync();window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync);},[safeVideo]);
    useEffect(()=>{
        let frame=0,inner=0;
        const follow=()=>{cancelAnimationFrame(frame);cancelAnimationFrame(inner);const id=window.location.hash.slice(1);const note=id.match(/^reading-note-(\d+)$/);if(!note&&!/^lesson-(?:reading(?:-section-\d+)?|practice-scenario|cues)$/.test(id))return;
            frame=requestAnimationFrame(()=>{inner=requestAnimationFrame(()=>{const el=note?document.querySelector<HTMLElement>(`#lesson-reading mark[data-reading-note-ids~="${note[1]}"]`):document.getElementById(id);if(el){if(note){setActiveAnnotationId(Number(note[1]));el.focus({preventScroll:true});}el.scrollIntoView({block:'start'});}else if(note){setTab('notes');setErrorAction('note-source');setError('This passage is no longer available in the current reading.');}});});};
        follow();window.addEventListener('hashchange',follow);return()=>{window.removeEventListener('hashchange',follow);cancelAnimationFrame(frame);cancelAnimationFrame(inner);};},[lesson.key]);
    const scroll=(id:string)=>{const match=id.match(/^lesson-reading-section-(\d+)$/);if(match)setActiveReading(Number(match[1]));requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'start',behavior:'auto'})));};
    const askAi=(value:LessonAiInvitation)=>{setInvitation(value);currentTab('ai-assistant');scroll('lesson-tab-ai-assistant');};
    const jump=(id:string)=>{currentTab('lesson');setPanel(null);scroll(id);};
    const showTab=(value:Tab,id:string)=>{currentTab(value);setPanel(null);scroll(id);};
    const perform=async<T,>(action:string,data:Record<string,unknown>,success:(result:T)=>void,path='interact')=>{
        if(lock.current)return false;
        lock.current=true;setBusy(action);setError('');setErrorAction(action);
        try{const result=await lessonRequest<T>(`${base}/${path}`,{lessonKey:lesson.key,...(path==='interact'?{action}:{}),...data});success(result);return true;}
        catch(e){setError(e instanceof TypeError?'Connection unavailable. Please try again.':e instanceof Error?e.message:'The request failed. Please try again.');return false;}
        finally{lock.current=false;setBusy(null);}
    };
    const inlineError=(...actions:string[])=>actions.includes(errorAction)?error:undefined;
    const openAllNotes=(event:React.MouseEvent<HTMLButtonElement>)=>{
        if(panel!=='all-notes')notesReturnFocus.current=panel==='content'?mobileContentTrigger.current:event.currentTarget;
        setPanel('all-notes');setAllNotes(null);
        void perform<{lessons:CourseNoteGroup[]}>('all-notes',{},result=>setAllNotes(result.lessons));
    };
    const openCurrentNotes=()=>{
        notesReturnFocus.current=document.getElementById('lesson-tab-notes');
        showTab('notes','lesson-notes');
    };
    const mergeDiscussion=(incoming:Discussion,append=false)=>setDiscussion(old=>({...incoming,items:append?Array.from(new Map([...old.items,...incoming.items].map(item=>[item.id,item])).values()).sort((a,b)=>a.id-b.id):incoming.items,next:append?old.next:incoming.next}));
    const annotate=(data:Record<string,unknown>,done=()=>{})=>void perform<{annotations:Annotation[]}>('annotation',data,result=>{setAnnotations(result.annotations);done();});
    const source=(item:Annotation)=>{if(item.kind!=='discussion'){
        const target=document.querySelector<HTMLElement>(`#lesson-reading mark[data-reading-note-ids~="${item.id}"]`);
        if(!target){setActiveAnnotationId(null);setErrorAction('note-source');setError('This passage is no longer available in the current reading.');return;}
        setError('');setActiveAnnotationId(item.id);
        window.getSelection()?.removeAllRanges();
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start',inline:'nearest',behavior:'auto'});
        return;
    }if(!item.commentId)return;showTab('discussion',`lesson-comment-${item.commentId}`);if(!discussion.items.some(row=>row.id===item.commentId))void perform<Discussion>('discussion',{focus:item.commentId},data=>{if(!data.items.some(row=>row.id===item.commentId)){setErrorAction('discussion');setError('This discussion is no longer available.');return;}mergeDiscussion(data,true);scroll(`lesson-comment-${item.commentId}`);});};
    const saveNote=(value:string,done=()=>{})=>{setMessage('');void perform<{message:string}>('notes',{notes:value},()=>{setNote(value);setSavedNote(value);setMessage(value?'Notes saved.':'Note removed.');done();},'notes');};
    const complete=()=>{if(note.trim()!==savedNote.trim()){setError('Save your notes before completing the lesson.');setErrorAction('notes');showTab('notes','lesson-notes');return;}void perform<CourseLessonProgress>('complete',{},setStatus,'complete');};
    const nextPosition = currentDone ? status.lessons.find(item=>item.position>lesson.position&&!item.completed)?.position ?? (status.completed<status.total ? status.next : null) : lesson.position<status.total ? lesson.position+1 : null;
    const next=nextPosition ? courseLessonHref(root,course.slug,nextPosition) : `${root}/my-learning${status.total > 0 && status.completed === status.total ? '?view=done' : ''}`;
    const startReview=()=>{setReviewing(true);setPanel(null);jump('lesson-cues');};
    const practiceAnchor=lesson.practice_scenario?'lesson-practice-scenario':'lesson-cues';
    const shortcut=<nav className="co-section-links" aria-label="Sections in this lesson">{[['lesson-reading','Reading'],[practiceAnchor,'Practice'],['lesson-check','Quiz']].map(([id,label])=><button type="button" className="link" key={id} onClick={()=>jump(id)}>{label}</button>)}</nav>;
    const outline=<nav aria-label="Lesson outline">{status.lessons.map(item=>{
        const here=item.position===lesson.position;
        return <div key={item.position} className={here?'is-current':undefined}>
            {here?<button type="button" className="co-current" aria-current="step" onClick={()=>jump('lesson-reading')}>{item.position}. {item.title}</button>
                :<CourseLink to={courseLessonHref(root,course.slug,item.position)}>{item.position}. {item.title}</CourseLink>}
            {!here&&<UpdateBadge kind={item.badge}/>}
            <small>{item.completed?'Done':item.readMinutes?item.readMinutes+' min':item.hasVideo?'Video & reading':'Reading'}</small>
        </div>;
    })}</nav>;
    const outlineTools=<details className="co-outline-tools"><summary>Modules, progress and notes</summary><CourseProgress {...status} lesson/><LessonCourseOutline lessons={status.lessons} current={lesson.position} next={status.next} root={root} slug={course.slug} onJump={jump}/><button className="pm-lesson-link" type="button" aria-haspopup="dialog" onClick={openAllNotes} disabled={busy!==null}>All notes</button></details>;
    const panels:Record<Panel,()=>React.ReactNode>={
        content:()=> <><div className="co-outline">{outline}</div>{outlineTools}</>,
        'all-notes':()=> <div className="pm-course-all-notes">
            {inlineError('all-notes')?<div className="pm-course-all-notes-state"><p role="alert" className="pm-course-lesson-error">{inlineError('all-notes')}</p><button className="pm-guide-button is-outline" type="button" disabled={busy!==null} onClick={openAllNotes}>Retry</button></div>
            :allNotes===null?<div className="pm-course-all-notes-state"><p role="status">Loading notes…</p></div>
            :allNotes.length===0?<div className="pm-course-all-notes-state"><NotebookPen aria-hidden="true"/><p>No notes have been saved for this course.</p><button type="button" className="pm-guide-button is-outline" onClick={openCurrentNotes}>Open My notes</button></div>
            :allNotes.map(group=><section key={group.key} className="pm-lesson-notes-group">
                <h3>{group.position?`Lesson ${group.position} · `:''}{group.title}</h3>
                {group.position===null&&<p className="small">{group.earlier?.current?'From the earlier text of this lesson':'From a lesson that is no longer in the course'}</p>}
                {group.note.trim()&&<article className="pm-lesson-note-item"><p className="pm-lesson-note-label">Lesson note</p><p className="pm-course-all-note-copy">{group.note}</p></article>}
                {group.annotations.map(item=><article key={item.id} className="pm-lesson-note-item">
                    <p className="pm-lesson-note-label">{item.kind==='discussion'?'Saved discussion':item.kind==='highlight'?'Highlight':'Reading note'}</p>
                    {item.quote&&<blockquote className={`pm-course-all-note-copy${item.kind==='highlight'?' is-highlight':''}`}>{item.quote}</blockquote>}
                    {item.body&&<p className="pm-course-all-note-copy">{item.body}</p>}
                </article>)}
                {group.position===lesson.position?<button type="button" className="pm-guide-button is-outline pm-lesson-fit" onClick={openCurrentNotes}>Open My notes</button>:group.earlier?<Link className="pm-guide-button is-outline pm-lesson-fit" href={applicationUrl(group.earlier.href)}>Read the earlier text</Link>:group.position!==null&&<Link className="pm-guide-button is-outline pm-lesson-fit" href={applicationUrl(`${courseLessonHref(root,course.slug,group.position)}#notes`)}>Open lesson notes</Link>}
            </section>)}
        </div>,
        'course-review':()=>engagement?<LessonCourseEngagement course={course} engagement={engagement} detailHref={`${root}/courses/${encodeURIComponent(course.slug)}`}/>:null,
        due:()=> <><p>{due?`${due} ${due===1?'card is':'cards are'} due for review.`:'Review cards will appear here after practice.'}</p><button className="pm-guide-button is-outline pm-lesson-fit" disabled={!due} type="button" onClick={startReview}>Start review</button></>,
    };
    const panelNames:Record<Panel,string>={content:'Course content','course-review':'Course reviews',due:'Review due','all-notes':'All notes'};
    const panelIcons={content:BookOpen,'course-review':Star,due:Clock3,'all-notes':NotebookPen};
    const sources=(lesson.references??'').split(/\r?\n/).filter(line=>line.trim());
    const tabs:{id:Tab;label:string;count?:number;icon?:typeof BookOpen}[]=[{id:'lesson',label:'Lesson',icon:BookOpen},{id:'ai-assistant',label:'AI Assistant',icon:Sparkles},{id:'discussion',label:'Discussion',count:discussion.count,icon:MessageCircle},{id:'notes',label:'My notes',count:annotations.length+(savedNote.trim()?1:0),icon:NotebookPen},{id:'references',label:'References',icon:BookOpen},{id:'resources',label:'Resources',count:resources.length+sources.length,icon:Folder},...(safeVideo?[{id:'transcript' as const,label:'Transcript',icon:FileText}]:[])];
    useEffect(()=>{if(tab==='ai-assistant')setAiOpened(true);},[tab]);
    const activeTab=tabs.some(item=>item.id===tab)?tab:'lesson';
    const media=safeVideo||lesson.image_url?<>{safeVideo&&<>{!videoFailed?<video className="pm-course-lesson-video pm-lesson-player" src={applicationUrl(safeVideo)} controls preload="metadata" aria-label={`${title} video`} onLoadedMetadata={event=>{const video=event.currentTarget;if(Number.isFinite(video.duration))setDuration(video.duration);const pref=page.props.auth?.user?.settings;const rate=Number.parseFloat(pref?.playback_speed??'1');if([1,1.25,1.5,2].includes(rate))video.playbackRate=rate;for(const track of Array.from(video.textTracks)){if(track.kind==='captions'||track.kind==='subtitles')track.mode=pref?.show_captions===false?'disabled':'showing';}}} onError={()=>setVideoFailed(true)}/>:<div className="pm-course-lesson-feedback"><p role="status">The video could not be loaded. Please retry.</p><button className="pm-guide-button is-outline pm-lesson-fit" type="button" onClick={()=>setVideoFailed(false)}>Retry video</button></div>}</>}<LessonImage key={lesson.image_url ?? 'none'} src={lesson.image_url} title={title}/></>:undefined;
    return <CourseSurface><Head title={`${title} | ${course.title}`}/><CourseLink to={`${root}/courses/${encodeURIComponent(course.slug)}?from=my-learning`}>Back to course</CourseLink>
        <header className="co-reading-head"><div className="co-tags"><span className="tag">{course.title}</span><span className="tag ink">Lesson {lesson.position} of {status.total}</span><span className="tag green">{readMinutes} min</span>{safeVideo&&<span className="tag ink">{metadata.split(' · ').at(-1)}</span>}</div><h1>{title}</h1>{lesson.learning_outcome&&<div><strong>By the end: </strong><LessonFormattedText text={lesson.learning_outcome}/></div>}</header>
        <LessonUpdateNotice update={update}/>
        <div className="pm-lesson-workspace pm-course-reader-tools pm-guide-public-shell pm-course-workspace">
            <div className="co-reader is-outline-right"><aside aria-label="Lesson tools"><div className="co-outline card"><h2>Course outline · {lesson.position} / {status.total}</h2>{outline}{outlineTools}</div>{engagement&&<CourseWorkspacePanel><h3>Course reviews</h3>{panels['course-review']()}</CourseWorkspacePanel>}<CourseWorkspacePanel><h3>Review due</h3>{panels.due()}</CourseWorkspacePanel></aside><details className="co-outline card co-reader-inline-outline"><summary>Course outline · {lesson.position} / {status.total}</summary>{outline}</details><div className="co-flow pm-course-lesson-main pm-lesson-main">{shortcut}
                <LessonReading {...{lesson,annotations,activeAnnotationId}} badges={update?.badge} busy={busy!==null} error={inlineError('annotation')} onAnnotation={annotate} onAskAi={askAi} media={media} onContinue={()=>jump(practiceAnchor)}/>
                <nav className={`pm-feed-scope-tabs pm-lesson-tabbar${activeTab==='discussion'||activeTab==='notes'?' is-community-tab':''}`} aria-label="Lesson activities" role="tablist" onKeyDown={event=>{const index=tabs.findIndex(item=>item.id===activeTab);const next=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:null;if(next!==null){event.preventDefault();currentTab(tabs[next].id);document.getElementById(`lesson-tab-${tabs[next].id}`)?.focus();}}}>{tabs.map(item=><button key={item.id} id={`lesson-tab-${item.id}`} type="button" role="tab" tabIndex={activeTab===item.id?0:-1} aria-selected={activeTab===item.id} aria-controls="lesson-tab-content" className={`pm-feed-scope-tab${activeTab===item.id?' active':''}`} onClick={()=>currentTab(item.id)}>{item.icon&&<item.icon size={15}/>}<span>{item.label}</span>{item.count!==undefined&&<span className="pm-lesson-tab-count">{item.count}</span>}</button>)}</nav>
                <div id="lesson-tab-content" role="tabpanel" aria-labelledby={`lesson-tab-${activeTab}`} className="pm-lesson-tab-content">
                    {activeTab==='lesson'&&<><CourseWorkspacePanel className="pm-lesson-section"><h2 id="lesson-takeaways">Key takeaways</h2><LessonTakeawayTable lesson={lesson} labels={takeawayLabels}/></CourseWorkspacePanel></>}
                    {activeTab==='lesson'&&<><CueCards key={reviewing?'review':'all'} {...{cards,reviewing}} state={cueState} stopReview={()=>setReviewing(false)} disabled={busy!==null} error={inlineError('cue')} onRecord={(key,result)=>perform<{dueAt:string|null}>('cue',{card:key,result},data=>setCueState(old=>({...old,[key]:data})))}/>
                    {!!lesson.glossary?.length && <CourseWorkspacePanel className="pm-lesson-section"><h2 id="lesson-glossary">Glossary</h2><LessonGlossaryTable entries={lesson.glossary}/></CourseWorkspacePanel>}
                    {!!lesson.faq?.length&&<CourseWorkspacePanel className="pm-lesson-section"><h2 id="lesson-qa">Lesson Q&amp;A</h2>{lesson.faq.map((pair,i)=><details key={i}><summary>{pair.question}</summary><div className="pm-course-lesson-copy"><Formatted text={pair.answer}/></div></details>)}</CourseWorkspacePanel>}
                    <KnowledgeCheck questions={knowledgeChecks} feedback={feedback} choices={choices} select={(id,option)=>setChoices(old=>({...old,[id]:option}))} check={question=>void perform<LessonFeedback>('check',{question:question.id,option:choices[question.id]},result=>setFeedback(old=>({...old,[question.id]:result})),'check')} reset={()=>perform<{message:string}>('reset-checks',{},()=>{setChoices({});setFeedback({});})} {...{complete,busy}} completed={currentDone} error={inlineError('check','reset-checks','complete')} nextHref={next} nextLabel={nextPosition ? 'Next lesson' : 'Back to My learning'}/>
                    </>}
                    {lesson.practice_scenario&&<div className="pm-lesson-practice-host" hidden={activeTab!=='lesson'}><CourseWorkspacePanel className="pm-lesson-section"><h2 id="lesson-practice-scenario">Practice scenario</h2><div className="pm-course-lesson-copy"><LessonFormattedText text={lesson.practice_scenario.question}/></div>
                        <LessonAiAssistant courseSlug={course.slug} lessonKey={lesson.key} headings={[]} visible={activeTab==='lesson'} practice onReference={()=>{}}/>
                    </CourseWorkspacePanel></div>}
                    {(aiOpened||activeTab==='ai-assistant')&&<LessonAiAssistant courseSlug={course.slug} lessonKey={lesson.key} headings={(lesson.reading_sections??[]).map(section=>section.heading)} visible={activeTab==='ai-assistant'} invitation={invitation} activeReading={activeReading} lessonTitle={lesson.title} moduleTitle={status.lessons.find(item=>item.position===lesson.position)?.moduleTitle} onReference={section=>scroll(`lesson-reading-section-${section}`)}/>}
                    {activeTab==='discussion'&&<LessonDiscussion data={discussion} {...{annotations}} busy={busy!==null} error={inlineError('comment','recommend','discussion','annotation')} post={(body,parent,done)=>void perform<Discussion>('comment',{body,parent},result=>{setDiscussion(old=>({...result,items:Array.from(new Map([...old.items,...result.items].map(item=>[item.id,item])).values()).sort((a,b)=>a.id-b.id),next:old.next}));done();})} recommend={()=>void perform<Recommendation>('recommend',{recommended:!discussion.recommended},result=>setDiscussion(old=>({...old,...result})))} save={id=>annotate({kind:'discussion',comment:id})} more={()=>void perform<Discussion>('discussion',{after:discussion.next},result=>{setDiscussion(old=>({...result,items:Array.from(new Map([...old.items,...result.items].map(item=>[item.id,item])).values()).sort((a,b)=>a.id-b.id)}));})}/>}
                    {activeTab==='notes'&&<LessonNotes {...{note,setNote,savedNote,annotations,message}} busy={busy!==null} save={saveNote} error={inlineError('notes','remove-note','note-source')} editError={inlineError('edit-note')} edit={(id,body,done)=>void perform<{annotations:Annotation[]}>('edit-note',{id,body},result=>{setAnnotations(result.annotations);done();})} remove={id=>void perform<{annotations:Annotation[]}>('remove-note',{id},result=>setAnnotations(result.annotations))} jump={source}/>}

                    {activeTab==='references'&&<CourseWorkspacePanel className="pm-lesson-section"><h2>Lesson references</h2>{lesson.references&&<div className="pm-course-lesson-copy"><LinkedReferences text={lesson.references}/></div>}{references.length>0&&<CourseResourceList courseSlug={course.slug} resources={references} canRead/>}{!lesson.references&&!references.length&&<p className="pm-learn-v3-meta">No references have been published for this lesson yet.</p>}</CourseWorkspacePanel>}
                    {activeTab==='resources'&&<CourseWorkspacePanel className="pm-lesson-section"><h2>Lesson resources</h2>{sources.length>0&&<><h3>Sources</h3><div className="pm-course-lesson-copy"><LinkedReferences text={sources}/></div></>}{resources.length ? <CourseResourceList courseSlug={course.slug} resources={resources} canRead/> : !sources.length && <p className="pm-learn-v3-meta">No resources have been published for this lesson yet.</p>}</CourseWorkspacePanel>}
                    {activeTab==='transcript'&&safeVideo&&<CourseWorkspacePanel className="pm-lesson-section"><h2>Transcript</h2><div className="pm-course-lesson-copy"><LessonFormattedText text={lesson.transcript||'A transcript has not been published for this video.'}/></div></CourseWorkspacePanel>}
                </div>
            </div></div>
            <nav className="pm-lesson-mobile-bar" aria-label="Lesson tools">{(['content',...(engagement?['course-review' as const]:[]),'due'] as const).map(key=>{const Icon=panelIcons[key];return <button key={key} ref={key==='content'?mobileContentTrigger:undefined} type="button" aria-haspopup="dialog" className="pm-guide-button is-outline" onClick={()=>setPanel(key)}><Icon size={17}/>{panelNames[key]}</button>;})}</nav>
            <Sheet open={panel!==null&&panel!=='all-notes'} onOpenChange={open=>{if(!open)setPanel(current=>current==='all-notes'?current:null);}}>
                <SheetContent side="bottom" className="pm-lesson-sheet pmw-prototype pm-course-reference pm-guide-public-shell pm-course-workspace" aria-label={panel&&panel!=='all-notes'?panelNames[panel]:'Lesson tools'} onCloseAutoFocus={event=>{if(panel==='all-notes')event.preventDefault();}}>
                    <SheetTitle>{panel&&panel!=='all-notes'?panelNames[panel]:'Lesson tools'}</SheetTitle><SheetDescription className="sr-only">Lesson navigation and study tools</SheetDescription>{panel&&panel!=='all-notes'&&panels[panel]()}
                </SheetContent>
            </Sheet>
            <Dialog open={panel==='all-notes'} onOpenChange={open=>{if(!open)setPanel(null);}}>
                <DialogContent className="pm-course-all-notes-dialog pmw-prototype pm-guide-public-shell pm-course-workspace" closeClassName="pm-course-all-notes-close" onOpenAutoFocus={event=>{event.preventDefault();notesTitle.current?.focus();}} onCloseAutoFocus={event=>{event.preventDefault();notesReturnFocus.current?.focus({preventScroll:true});}}>
                    <header className="pm-course-all-notes-header">
                        <DialogTitle ref={notesTitle} tabIndex={-1}>All notes</DialogTitle>
                        <DialogDescription>{course.title}</DialogDescription>
                    </header>
                    {panels['all-notes']()}
                </DialogContent>
            </Dialog>
        </div>
    </CourseSurface>;
}
function LockedLesson({ course, lesson, progress }: Props) {
    const root = courseLearningRoot(usePage().url);
    const detail = `${root}/courses/${encodeURIComponent(course.slug)}`;
    return <CourseSurface><Head title={`${lesson.title} | ${course.title}`}/><CourseLink to={detail}>Back to course</CourseLink><header className="co-reading-head"><div className="co-tags"><span className="tag">{course.title}</span><span className="tag ink">Lesson {lesson.position} of {progress.total}</span><span className="tag">Locked</span></div><h1>{lesson.title}</h1></header><section className="card co-panel"><h2>Enrollment required</h2><p>Enroll with an eligible membership to access this lesson, track progress and use the learning tools.</p><CourseLink to={detail} kind="btn">View course details</CourseLink></section><details className="co-unit"><summary>Course content</summary><ol>{progress.lessons.map(item=><li key={item.position}><CourseContentLessonLink item={item} current={item.position===lesson.position} href={courseLessonHref(root,course.slug,item.position)}/></li>)}</ol></details></CourseSurface>;
}
export default function Lesson(props: Props) { return props.canRead ? <LessonContent key={`${props.course.slug}:${props.lesson.key}`} {...props}/> : props.preview ? <LessonPreview key={`${props.course.slug}:${props.lesson.position}`} {...props}/> : <LockedLesson {...props}/>; }
