import { router, usePage } from '@inertiajs/react';
import { Send, UserRound } from 'lucide-react';
import { useState, useEffect, type FormEvent } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { RequestToJoin } from '@/components/home/HomeEngagement';
import type { DashboardShellData } from '@/types/dashboard';
import { applicationUrl } from '@/lib/application-url';

export function GrowthCompose({member, formats, topics, locked, onJoin}: {member?:DashboardShellData|null; formats:string[]; topics:string[]; locked:boolean;onJoin:RequestToJoin}) {
    const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[errors,setErrors]=useState<Record<string,string>>({});
    const {memberShell}=usePage<{memberShell?:{featureAccess?:{anonymous?:boolean}}}>().props;
    const anonymousAllowed=memberShell?.featureAccess?.anonymous??['premium','pro'].includes(member?.plan??'');
    function start(){if(!member){onJoin('start a conversation');return;} if(!locked){setErrors({});setOpen(true);}}
    function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy||locked||!member)return;const form=new FormData(e.currentTarget);form.set('return_to','community');form.set('visibility','public'); const image=form.get('image');if(image instanceof File && !image.name)form.delete('image');
        setBusy(true);setErrors({}); router.post(applicationUrl('/posts'),form,{forceFormData:true,preserveScroll:true,onError:setErrors,onSuccess:()=>setOpen(false),onFinish:()=>setBusy(false)});}
    return <><div className="card composer">{member?<Avatar name={member.member.name} src={member.member.avatar_path} disableDemoFallback/>:<span className="avatar"><UserRound/></span>}
        <button type="button" aria-haspopup="dialog" disabled={locked} onClick={start}>{locked?'Posting is temporarily paused':'Start a conversation…'}</button>
        <button type="button" className="gc-compose-action" aria-label="Create a post" title="Create a post" aria-haspopup="dialog" disabled={locked} onClick={start}><Send aria-hidden="true"/></button></div>
        <Dialog open={open} onOpenChange={v=>{if(!busy)setOpen(v);}}><DialogContent className="growth-ui gc-dialog"><DialogTitle>Create a post</DialogTitle><DialogDescription className="sr-only">Share a conversation with the PMwaypoint community.</DialogDescription>
        <form onSubmit={submit} className="stack"><div className="grid g2"><label>Post type<select name="topic" required>{formats.map(x=><option key={x}>{x}</option>)}</select></label>
            <label>Topic<select name="growth_topic" required={topics.length>0}><option value="">Choose a topic</option>{topics.map(x=><option key={x}>{x}</option>)}</select></label></div>
            <label>Title (optional)<input name="title" maxLength={120} placeholder="Give your post a title"/></label>
            <label>Your post<textarea name="body" required rows={6} maxLength={3000} placeholder="Share a question, experience or idea…"/></label>
            <label>Attach image<input name="image" type="file" accept="image/jpeg,image/png,image/webp"/></label>
            {anonymousAllowed && <label className="check"><input name="is_anonymous" type="checkbox" value="1"/> Post anonymously</label>}
            <small>{anonymousAllowed?'Anonymous posts hide your name publicly and are reviewed before publication.':'Your post is subject to community moderation.'}</small>
            {Object.entries(errors).map(([k,msg])=><p role="alert" key={k}>{msg}</p>)}<button type="submit" className="btn" disabled={busy}>{busy?'Publishing…':'Publish post'}</button>
        </form></DialogContent></Dialog></>;
}

/** Reuse the same taxonomy and moderation-aware update endpoint when editing from any surface. */
export function GrowthEdit({post,close,updated}: {post:import('../PostCard').PostPreview;close:()=>void;updated:(value:{body:string;image_path:string|null;status?:string;title?:string|null;topic:string;tags:string[]})=>void}) {
    const page=usePage<{growthFormats?:string[];growthTopics?:string[]}>().props;
    const [catalog,setCatalog]=useState<{formats:string[];topics:string[]}|null>(page.growthFormats&&page.growthTopics?{formats:page.growthFormats,topics:page.growthTopics}:null);
    const [error,setError]=useState(''),[busy,setBusy]=useState(false);
    useEffect(()=>{if(catalog)return;const c=new AbortController();fetch(applicationUrl('/community/post-options'),{signal:c.signal,credentials:'same-origin',headers:{Accept:'application/json'}}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(setCatalog).catch(()=>{if(!c.signal.aborted)setError('Unable to load post options. Close and retry.');});return ()=>c.abort();},[catalog]);
    async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy||!catalog)return;const payload=new FormData(e.currentTarget);payload.set('_method','PATCH');const file=payload.get('image');if(file instanceof File&&!file.name)payload.delete('image');setBusy(true);setError('');
        try {const r=await fetch(applicationUrl('/posts/'+post.id),{method:'POST',credentials:'same-origin',headers:{Accept:'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:payload});const data=await r.json();if(!r.ok)throw Error(Object.values(data.errors??{}).flat().join(' ')||data.message||'Could not update the post.');updated(data);close();}catch(e){setError(e instanceof Error?e.message:'Could not update the post.');}finally{setBusy(false);}}
    return <Dialog open onOpenChange={v=>{if(!v&&!busy)close();}}><DialogContent className="growth-ui gc-dialog"><DialogTitle>Edit post</DialogTitle><DialogDescription className="sr-only">Update your conversation.</DialogDescription>
      {catalog?<form className="stack" onSubmit={submit}><div className="grid g2"><label>Post type<select name="topic" defaultValue={post.topic} disabled={post.topic==='Poll'}>{Array.from(new Set([post.topic,...catalog.formats])).map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Topic<select name="growth_topic" defaultValue={post.tags?.[0]??''}><option value="">Choose a topic</option>{Array.from(new Set([...(post.tags??[]),...catalog.topics])).map(x=><option key={x}>{x}</option>)}</select></label></div>
        <label>Title (optional)<input name="title" defaultValue={post.title??''} maxLength={120}/></label><label>Your post<textarea name="body" defaultValue={post.body} rows={6} maxLength={Math.max(post.body.length,3000)}/></label>
        <label>Attach image<input type="file" name="image" accept="image/jpeg,image/png,image/webp"/></label>{post.image_path&&<label className="check"><input name="remove_image" value="1" type="checkbox"/> Remove current image</label>}
        <button className="btn" disabled={busy}>{busy?'Saving…':'Save changes'}</button></form>:!error&&<p>Loading post options…</p>}{error&&<p role="alert">{error}</p>}
      </DialogContent></Dialog>;
}
