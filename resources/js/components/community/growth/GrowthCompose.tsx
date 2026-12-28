import { PMDropdown } from '@/components/pm/PMDropdown';
import { router, usePage } from '@inertiajs/react';
import { FileText, Trash2 } from 'lucide-react';
import { Send, UserRound } from 'lucide-react';
import { useState, useEffect, useId, type FormEvent } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { RequestToJoin } from '@/components/home/HomeEngagement';
import type { DashboardShellData } from '@/types/dashboard';
import { applicationUrl } from '@/lib/application-url';
import { LimitedTextarea } from '../LimitedTextarea';

export type PostDraft = {id:number;title:string|null;body:string;topic:string;tags:string[]|null;is_anonymous:boolean;image_path:string|null;updated_at:string};

export function GrowthCompose({member, formats, topics, locked, onJoin, drafts=[]}: {drafts?:PostDraft[];member?:DashboardShellData|null; formats:string[]; topics:string[]; locked:boolean;onJoin:RequestToJoin}) {
    const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[errors,setErrors]=useState<Record<string,string>>({});
    const {memberShell}=usePage<{memberShell?:{featureAccess?:{anonymous?:boolean}}}>().props;
    const anonymousAllowed=memberShell?.featureAccess?.anonymous??['premium','pro'].includes(member?.plan??'');
    const [draft,setDraft]=useState<PostDraft|null>(null),[notice,setNotice]=useState('');
    const selectorId=useId();
    const [format,setFormat]=useState(''),[topic,setTopic]=useState('');
    function start(next:PostDraft|null=null){if(!member){onJoin('start a conversation');return;} if(!locked){setErrors({});setNotice('');setDraft(next);setFormat(next?.topic && formats.includes(next.topic)?next.topic:(formats[0]??''));setTopic(next?.tags?.[0] && topics.includes(next.tags[0])?next.tags[0]:'');setOpen(true);}}
    async function discard(item:PostDraft){if(!window.confirm('Delete this draft?'))return;
        const r=await fetch(applicationUrl('/posts/'+item.id),{method:'DELETE',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:JSON.stringify({confirmation:'DELETE'})});
        if(r.ok){setNotice('Draft deleted.');router.reload({only:['drafts']});}else setNotice('Could not delete the draft.');}
    function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy||locked||!member)return;const form=new FormData(e.currentTarget);form.set('topic',format);form.set('growth_topic',topic);const asDraft=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='draft';if(asDraft)form.set('save_as_draft','1');if(draft)form.set('draft_id',String(draft.id));form.set('return_to','community');form.set('visibility','public'); const image=form.get('image');if(image instanceof File && !image.name)form.delete('image');
        setBusy(true);setErrors({}); router.post(applicationUrl('/posts'),form,{forceFormData:true,preserveScroll:true,onError:setErrors,onSuccess:()=>{setOpen(false);setNotice('');},onFinish:()=>setBusy(false)});}
    return <><div className="card composer">{member?<Avatar name={member.member.name} src={member.member.avatar_path} disableDemoFallback/>:<span className="avatar"><UserRound/></span>}
        <button type="button" aria-haspopup="dialog" disabled={locked} onClick={()=>start()}>{locked?'Posting is temporarily paused':'Start a conversation…'}</button>
        <button type="button" className="gc-compose-action" aria-label="Create a post" title="Create a post" aria-haspopup="dialog" disabled={locked} onClick={()=>start()}><Send aria-hidden="true"/></button></div>
        {notice&&<p className="gc-draft-notice" role="status">{notice}</p>}
        {member&&drafts.length>0&&<details className="card gc-drafts"><summary><FileText aria-hidden="true"/> Drafts ({drafts.length})</summary><ul>{drafts.map(item=><li key={item.id}>
            <button type="button" className="gc-draft-open" disabled={locked} onClick={()=>start(item)}><strong>{item.title||item.body.slice(0,70)||'Image draft'}</strong><small>Saved {new Date(item.updated_at).toLocaleDateString(undefined,{month:'short',day:'numeric'})} · Continue editing</small></button>
            <button type="button" className="gc-draft-delete" aria-label="Delete draft" title="Delete draft" onClick={()=>void discard(item)}><Trash2 aria-hidden="true"/></button></li>)}</ul></details>}
        <Dialog open={open} onOpenChange={v=>{if(!busy)setOpen(v);}}><DialogContent className="growth-ui gc-dialog"><DialogTitle>{draft?'Edit draft':'Create a post'}</DialogTitle><DialogDescription className="sr-only">Share a conversation with the PMwaypoint community.</DialogDescription>
        <form key={draft?.id??0} onSubmit={submit} className="stack"><div className="grid g2"><label htmlFor={selectorId+'-format'}>Post type<PMDropdown id={selectorId+'-format'} name="topic" required value={format} onValueChange={setFormat} disabled={busy} placeholder="Choose a post type" options={formats.map(x=>({value:x,label:x}))}/></label>
            <label htmlFor={selectorId+'-topic'}>Topic<PMDropdown id={selectorId+'-topic'} name="growth_topic" required={topics.length>0} value={topic} onValueChange={setTopic} disabled={busy} placeholder="Choose a topic" options={topics.map(x=>({value:x,label:x}))}/></label></div>
            <label>Title (optional)<input name="title" defaultValue={draft?.title??''} maxLength={120} placeholder="Give your post a title"/></label>
            <label>Your post<LimitedTextarea name="body" defaultValue={draft?.body??''} required={!draft?.image_path} rows={6} maxLength={3000} placeholder="Share a question, experience or idea…"/></label>
            <label>Attach image<input name="image" type="file" accept="image/jpeg,image/png,image/webp"/><small>JPG, PNG or WebP · Up to 5 MB</small></label>
            {draft?.image_path && <label className="check"><input name="remove_image" value="1" type="checkbox"/> Remove the saved image</label>}
            {anonymousAllowed && <label className="check"><input name="is_anonymous" type="checkbox" value="1" defaultChecked={draft?.is_anonymous}/> Post anonymously</label>}
            <small>{anonymousAllowed?'Anonymous posts hide your name publicly and are reviewed before publication.':'Your post is subject to community moderation.'}</small>
            {Object.entries(errors).map(([k,msg])=><p role="alert" key={k}>{msg}</p>)}<div className="gc-compose-buttons"><button type="submit" value="draft" className="btn outline" disabled={busy}>Save draft</button><button type="submit" value="publish" className="btn" disabled={busy}>{busy?'Saving…':'Publish post'}</button></div>
        </form></DialogContent></Dialog></>;
}

/** Reuse the same taxonomy and moderation-aware update endpoint when editing from any surface. */
export function GrowthEdit({post,close,updated}: {post:import('../PostCard').PostPreview;close:()=>void;updated:(value:{body:string;image_path:string|null;status?:string;title?:string|null;topic:string;tags:string[]})=>void}) {
    const page=usePage<{growthFormats?:string[];growthTopics?:string[]}>().props;
    const [catalog,setCatalog]=useState<{formats:string[];topics:string[]}|null>(page.growthFormats&&page.growthTopics?{formats:page.growthFormats,topics:page.growthTopics}:null);
    const [error,setError]=useState(''),[busy,setBusy]=useState(false);
    const selectorId=useId();
    const [format,setFormat]=useState(post.topic),[topic,setTopic]=useState(post.tags?.[0]??'');
    useEffect(()=>{if(catalog)return;const c=new AbortController();fetch(applicationUrl('/community/post-options'),{signal:c.signal,credentials:'same-origin',headers:{Accept:'application/json'}}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(setCatalog).catch(()=>{if(!c.signal.aborted)setError('Unable to load post options. Close and retry.');});return ()=>c.abort();},[catalog]);
    async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy||!catalog)return;const payload=new FormData(e.currentTarget);if(post.topic!=='Poll')payload.set('topic',format);else payload.delete('topic');payload.set('growth_topic',topic);payload.set('_method','PATCH');const file=payload.get('image');if(file instanceof File&&!file.name)payload.delete('image');setBusy(true);setError('');
        try {const r=await fetch(applicationUrl('/posts/'+post.id),{method:'POST',credentials:'same-origin',headers:{Accept:'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:payload});const data=await r.json();if(!r.ok)throw Error(Object.values(data.errors??{}).flat().join(' ')||data.message||'Could not update the post.');updated(data);close();}catch(e){setError(e instanceof Error?e.message:'Could not update the post.');}finally{setBusy(false);}}
    return <Dialog open onOpenChange={v=>{if(!v&&!busy)close();}}><DialogContent className="growth-ui gc-dialog"><DialogTitle>Edit post</DialogTitle><DialogDescription className="sr-only">Update your conversation.</DialogDescription>
      {catalog?<form className="stack" onSubmit={submit}><div className="grid g2"><label htmlFor={selectorId+'-format'}>Post type<PMDropdown id={selectorId+'-format'} name="topic" required value={format} onValueChange={setFormat} disabled={post.topic==='Poll'||busy} placeholder="Choose a post type" options={Array.from(new Set([post.topic,...catalog.formats])).map(x=>({value:x,label:x}))}/></label>
        <label htmlFor={selectorId+'-topic'}>Topic<PMDropdown id={selectorId+'-topic'} name="growth_topic" value={topic} onValueChange={setTopic} disabled={busy} placeholder="Choose a topic" options={Array.from(new Set([...(post.tags??[]),...catalog.topics])).map(x=>({value:x,label:x}))}/></label></div>
        <label>Title (optional)<input name="title" defaultValue={post.title??''} maxLength={120}/></label><label>Your post<LimitedTextarea name="body" defaultValue={post.body} rows={6} maxLength={Math.max(post.body.length,3000)}/></label>
        <label>Attach image<input type="file" name="image" accept="image/jpeg,image/png,image/webp"/><small>JPG, PNG or WebP · Up to 5 MB</small></label>{post.image_path&&<label className="check"><input name="remove_image" value="1" type="checkbox"/> Remove current image</label>}
        <button className="btn" disabled={busy}>{busy?'Saving…':'Save changes'}</button></form>:!error&&<p>Loading post options…</p>}{error&&<p role="alert">{error}</p>}
      </DialogContent></Dialog>;
}
