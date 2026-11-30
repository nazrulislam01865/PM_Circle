import { useState } from 'react';
import { Highlighter, MessageCircle, Star } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { CourseWorkspacePanel } from './CourseWorkspace';
import type { Annotation, ContributionStatus, Discussion, LessonComment, Reviews } from './LessonWorkspaceTypes';

export function ContributionMessage({status,onRetry,busy}: {status:ContributionStatus;onRetry:()=>void;busy:boolean}) {
    if(status==='approved')return null;
    return <div className="pm-lesson-outcome" role="status"><p className="pm-learn-v3-meta">{status==='restricted'?'This contribution was not cleared for publication.':status==='error'?'We could not check this contribution. It remains private.':'Your contribution is awaiting a safety check.'}</p>{status==='error'&&<button type="button" className="pm-guide-button is-outline pm-lesson-fit" disabled={busy} onClick={onRetry}>Retry check</button>}</div>;
}

function CommentThread({item,childrenByParent,busy,reply,onReply,save,saved,retry}: {item:LessonComment;childrenByParent:Map<number,LessonComment[]>;busy:boolean;reply:number|null;onReply:(id:number|null,body?:string)=>void;save:(id:number)=>void;saved:Set<number>;retry:(id:number)=>void}) {
    const [body,setBody]=useState('');
    const children=childrenByParent.get(item.id)??[];
    const initials=item.author.trim().split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join('')||'M';
    const replying=reply===item.id;
    return <article className="pm-lesson-comment" id={`lesson-comment-${item.id}`}>
        <div className="pm-lesson-inline"><span className="pm-lesson-avatar" aria-hidden="true">{initials}</span><strong>{item.author}{item.own?' (You)':''}</strong></div>
        <p className="pm-course-lesson-copy">{item.body}</p>
        {item.own&&<ContributionMessage status={item.status} onRetry={()=>retry(item.id)} busy={busy}/>}
        {item.status==='approved'&&<div className="pm-course-workspace-actions">
            <button type="button" className="pm-guide-button is-outline" aria-expanded={replying} disabled={busy} onClick={()=>{if(!replying)setBody('');onReply(replying?null:item.id);}}>Reply</button>
            <button type="button" className="pm-guide-button is-outline" disabled={busy||saved.has(item.id)} onClick={()=>save(item.id)}>{saved.has(item.id)?'Saved to my notes':'Save to my notes'}</button>
        </div>}
        {replying&&<form className="pm-lesson-form" onSubmit={event=>{event.preventDefault();if(!busy&&body.trim())onReply(item.id,body.trim());}}>
            <div className="pm-lesson-community-field"><label className="pm-guide-field-label" htmlFor={`reply-${item.id}`}>Write a reply</label><textarea id={`reply-${item.id}`} className="pm-guide-control" value={body} onChange={event=>setBody(event.target.value)} maxLength={2000} rows={3} required disabled={busy}/></div>
            <div className="pm-course-workspace-actions"><button type="button" className="pm-guide-button is-outline" disabled={busy} onClick={()=>onReply(null)}>Cancel</button><button className="pm-guide-button" type="submit" disabled={busy||!body.trim()}>Post reply</button></div>
        </form>}
        {children.length>0&&<div className="pm-lesson-replies"><p className="pm-learn-v3-meta pm-lesson-reply-count">{children.length} {children.length===1?'reply':'replies'}</p>{children.map(child=><CommentThread key={child.id} {...{item:child,childrenByParent,busy,reply,onReply,save,saved,retry}}/>)}</div>}
    </article>;
}

export function LessonDiscussion({data,annotations,busy,error,post,recommend,save,refresh,more,retry}: {data:Discussion;annotations:Annotation[];busy:boolean;error?:string;post:(body:string,parent:number|null,done:()=>void)=>void;recommend:()=>void;save:(id:number)=>void;refresh:()=>void;more:()=>void;retry:(id:number)=>void}) {
    const [body,setBody]=useState('');
    const [reply,setReply]=useState<number|null>(null);
    const items=data.items;
    const ids=new Set(items.map(item=>item.id));
    const childrenByParent=new Map<number,LessonComment[]>();
    for(const item of items)if(item.parent!==null&&ids.has(item.parent)){const children=childrenByParent.get(item.parent)??[];children.push(item);childrenByParent.set(item.parent,children);}
    const roots=items.filter(item=>item.parent===null||!ids.has(item.parent));
    const saved=new Set(annotations.flatMap(item=>item.commentId?[item.commentId]:[]));
    const names=data.recommenders;
    const otherCount=Math.max(0,data.recommendCount-names.length);
    const recommenders=otherCount?`${names.join(', ')} and ${otherCount} ${otherCount===1?'other':'others'}`:names.length>1?`${names.slice(0,-1).join(', ')} and ${names[names.length-1]}`:names[0];
    return <CourseWorkspacePanel className="pm-lesson-section pm-lesson-community-panel pm-lesson-discussion-panel">
        <h2 id="lesson-discussion">Lesson discussion</h2>
        <div className="pm-lesson-between pm-lesson-discussion-intro"><p>Ask a question or share how you applied the lesson.</p><button type="button" className={`pm-guide-button is-outline${data.recommended?' is-active':''}`} aria-pressed={data.recommended} disabled={busy} onClick={recommend}>{data.recommended?'Recommended':'Recommend lesson'} · {data.recommendCount}</button></div>
        {names.length>0&&<p className="pm-lesson-community-description">{recommenders} {data.recommendCount===1?'recommends':'recommend'} this lesson.</p>}
        <form className="pm-lesson-form" onSubmit={event=>{event.preventDefault();if(!busy&&body.trim())post(body.trim(),null,()=>setBody(''));}}>
            <div className="pm-lesson-community-field"><label className="pm-guide-field-label" htmlFor="lesson-comment">Add a comment</label><textarea id="lesson-comment" className="pm-guide-control" placeholder="What would you like to share?" rows={3} maxLength={2000} required disabled={busy} value={body} onChange={event=>setBody(event.target.value)}/></div>
            <div className="pm-course-workspace-actions"><button type="submit" className="pm-guide-button" disabled={busy||!body.trim()}>Post comment</button>{data.items.some(item=>item.own&&['pending','checking'].includes(item.status))&&<button type="button" className="pm-guide-button is-outline" disabled={busy} onClick={refresh}>Refresh status</button>}</div>
        </form>
        {error&&<p className="pm-course-lesson-error" role="alert">{error}</p>}
        <div className="pm-lesson-thread-list">{roots.length?roots.map(item=><CommentThread key={item.id} {...{item,childrenByParent,busy,reply,save,saved,retry}} onReply={(id,text)=>{if(id!==null&&text)post(text,id,()=>setReply(null));else setReply(id);}}/>):<p className="pm-lesson-community-description">No discussion yet.</p>}</div>
        {data.next!==null&&<button type="button" className="pm-guide-button is-outline pm-lesson-fit" disabled={busy} onClick={more}>Load more discussion</button>}
    </CourseWorkspacePanel>;
}

function AnnotationItem({item,busy,jump,edit,remove,error}: {item:Annotation;busy:boolean;jump:()=>void;edit:(body:string,done:()=>void)=>void;remove:()=>void;error?:string}) {
    const [editing,setEditing]=useState(false);
    const [attempted,setAttempted]=useState(false);
    const [body,setBody]=useState(item.body??'');
    const discussion=item.kind==='discussion';
    const hasNote=Boolean(item.body?.trim());
    const label=discussion?'Discussion':hasNote||item.kind==='note'?'Reading note':'Highlight';
    return <article className="pm-lesson-note-item">
        <span className="pm-lesson-note-label">{label}</span>
        <blockquote className={discussion?'pm-lesson-discussion-quote':'pm-lesson-reading-note-quote'}>{item.quote}</blockquote>
        {hasNote&&<p className="pm-course-lesson-copy">{item.body}</p>}
        <div className="pm-course-workspace-actions">
            <button className="pm-guide-button is-outline" type="button" disabled={busy||(discussion&&item.commentId===null)} onClick={jump}>{discussion?'Go to discussion':'Go to passage'}</button>
            <button type="button" className="pm-guide-button is-outline" disabled={busy} onClick={()=>{setBody(item.body??'');setAttempted(false);setEditing(true);}}>{hasNote?'Edit note':'Add note'}</button>
            <button type="button" className="pm-guide-button is-outline" disabled={busy} onClick={remove}>Remove</button>
        </div>
        {editing&&<Dialog open={editing} onOpenChange={open=>{if(!open&&!busy)setEditing(false);}}>
            <DialogContent className="pm-guide-public-shell pm-lesson-reading-note-dialog" showCloseButton={false} onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onPointerDownOutside={event=>{if(busy)event.preventDefault();}}>
                <DialogTitle>{discussion?'Discussion note':'Reading note'}</DialogTitle>
                <DialogDescription className="pm-lesson-reading-note-quote">{item.quote}</DialogDescription>
                <form onSubmit={event=>{event.preventDefault();if(!busy&&body.trim()){setAttempted(true);edit(body.trim(),()=>setEditing(false));}}}>
                    <div className="pm-lesson-reading-note-field"><label className="pm-guide-field-label" htmlFor={`annotation-${item.id}`}>Private note</label><textarea id={`annotation-${item.id}`} className="pm-guide-control" placeholder="What do you want to remember?" value={body} maxLength={10000} rows={3} disabled={busy} onChange={event=>setBody(event.target.value)} aria-invalid={Boolean(attempted&&error)} aria-describedby={attempted&&error?`annotation-error-${item.id}`:undefined}/></div>
                    {attempted&&error&&<p className="pm-course-lesson-error" role="alert" id={`annotation-error-${item.id}`}>{error}</p>}
                    <div className="pm-course-workspace-actions"><button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancel</button><button className="pm-guide-button" type="submit" disabled={busy||!body.trim()||body.trim()===(item.body??'').trim()}>{busy?'Saving…':'Save note'}</button></div>
                </form>
            </DialogContent>
        </Dialog>}
    </article>;
}

export function LessonNotes({note,setNote,savedNote,annotations,busy,save,edit,remove,jump,error,message,editError}: {note:string;setNote:(value:string)=>void;savedNote:string;annotations:Annotation[];busy:boolean;save:()=>void;edit:(id:number,body:string,done:()=>void)=>void;remove:(id:number)=>void;jump:(item:Annotation)=>void;error?:string;message?:string;editError?:string}) {
    return <CourseWorkspacePanel className="pm-lesson-section pm-lesson-community-panel pm-lesson-notes-panel">
        <h2 id="lesson-notes">My notes</h2>
        <p className="pm-lesson-community-description">Private lesson notes and saved discussion excerpts.</p>
        <form className="pm-lesson-form" onSubmit={event=>{event.preventDefault();if(!busy&&note!==savedNote)save();}}>
            <div className="pm-lesson-community-field"><label className="pm-guide-field-label" htmlFor="course-lesson-notes">Your lesson notes</label><textarea className="pm-guide-control" id="course-lesson-notes" rows={3} value={note} maxLength={10000} disabled={busy} onChange={event=>setNote(event.target.value)}/></div>
            <div className="pm-course-workspace-actions"><button type="submit" className="pm-guide-button is-outline" disabled={busy||note===savedNote}>Save notes</button></div>
            {note!==savedNote?<p className="pm-learn-v3-meta">Unsaved changes</p>:message&&<p className="pm-lesson-note-success" role="status">{message}</p>}
        </form>
        {error&&<p role="alert" className="pm-course-lesson-error">{error}</p>}
        {(['reading','discussion'] as const).map(group=>{
            const isDiscussion=group==='discussion';
            const items=annotations.filter(item=>isDiscussion?item.kind==='discussion':item.kind!=='discussion');
            const Icon=isDiscussion?MessageCircle:Highlighter;
            return <section key={group} className="pm-lesson-notes-group"><h3 className="pm-lesson-inline"><Icon aria-hidden="true"/>{isDiscussion?'Saved discussion':'Reading notes & highlights'}</h3>{items.length?items.map(item=><AnnotationItem key={item.id} item={item} busy={busy} jump={()=>jump(item)} edit={(body,done)=>edit(item.id,body,done)} remove={()=>remove(item.id)} error={editError}/>):<p className="pm-lesson-community-description">{isDiscussion?'Save a comment or reply to see it here.':'Select text in the reading to highlight it or add a private note.'}</p>}</section>;
        })}
    </CourseWorkspacePanel>;
}

export function LessonReviews({data,busy,error,save,refresh,more,retry}: {data:Reviews;busy:boolean;error?:string;save:(rating:number,body:string)=>void;refresh:()=>void;more:()=>void;retry:(id:number)=>void}) {
    const [rating,setRating]=useState(data.own?.rating??0);const [body,setBody]=useState(data.own?.body??'');
    const items=data.items;
    return <CourseWorkspacePanel className="pm-lesson-section"><h2 id="lesson-reviews">Lesson reviews</h2><div className="pm-lesson-review-summary"><Star size={20} className="pm-lesson-star" fill="currentColor"/><strong>{data.average===null?'Not rated yet':`${data.average.toFixed(1)} / 5`}</strong><span className="pm-learn-v3-meta">{data.count} {data.count===1?'review':'reviews'}</span></div>
        <form className="pm-lesson-form" onSubmit={event=>{event.preventDefault();if(rating)save(rating,body);}}><fieldset className="pm-lesson-rating"><legend>Rate this lesson</legend><div className="pm-lesson-stars">{[1,2,3,4,5].map(value=><label key={value} className={value<=rating?'is-selected':''}><input type="radio" name="lesson-rating" value={value} checked={rating===value} onChange={()=>setRating(value)} aria-label={`${value} ${value===1?'star':'stars'}`}/><Star size={26} fill={value<=rating?'currentColor':'none'} aria-hidden="true"/></label>)}</div></fieldset><label className="pm-guide-field-label" htmlFor="lesson-review-body">Short comment (optional)</label><textarea id="lesson-review-body" className="pm-guide-control" maxLength={2000} rows={3} value={body} onChange={e=>setBody(e.target.value)}/><div className="pm-course-workspace-actions"><button type="submit" className="pm-guide-button" disabled={busy||rating===0}>{data.own?'Update review':'Save review'}</button>{data.own&&['checking','pending'].includes(data.own.status)&&<button type="button" className="pm-guide-button is-outline" disabled={busy} onClick={refresh}>Refresh status</button>}</div>{data.own&&<ContributionMessage status={data.own.status} onRetry={()=>retry(data.own!.id)} busy={busy}/>}</form>
        {error&&<p role="alert" className="pm-course-lesson-error">{error}</p>}{items.length?items.map(item=><article key={item.id} className="pm-lesson-comment"><div className="pm-lesson-between"><strong>{item.author}{item.own?' (You)':''}</strong><span className="pm-lesson-star" aria-label={`${item.rating} out of 5 stars`}>{'★'.repeat(item.rating)}{'☆'.repeat(5-item.rating)}</span></div>{item.body&&<p className="pm-course-lesson-copy">{item.body}</p>}{item.status!=='approved'&&item.own&&<span className="pm-learn-v3-meta">Private until approved</span>}</article>):<p className="pm-learn-v3-meta">No reviews yet.</p>}{data.next!==null&&<button type="button" className="pm-guide-button is-outline pm-lesson-fit" disabled={busy} onClick={more}>Load more reviews</button>}
    </CourseWorkspacePanel>;
}
