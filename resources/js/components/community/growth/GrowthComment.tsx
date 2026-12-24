import { usePage } from '@inertiajs/react';
import { useEffect, useState, type ComponentProps } from 'react';
import { Hand, ThumbsUp } from 'lucide-react';
import { applicationUrl as url } from '@/lib/application-url';
import { Avatar } from '@/components/pm/Avatar';
import { PostAuthorLink } from '../PostAuthorLinks';
import type { CommentThreadEntry } from '../CommentThreadEntry';
import { CommentMentionText } from '../CommentMentionText';
import { useReactionOptions } from '@/components/home/HomeEngagement';
export function GrowthCommentFrame({id,authorName,authorRole,avatarSrc,authorHref,createdAt,body,mentions,nested,tombstone,menu,children,branch}:ComponentProps<typeof CommentThreadEntry>){
  return <div id={id} className={'comment'+(nested?' reply':'')}>{tombstone?<p>Comment deleted</p>:<>
    <div className="between"><div className="author row"><PostAuthorLink href={authorHref} name={authorName} avatar><Avatar src={avatarSrc} name={authorName} disableDemoFallback/></PostAuthorLink>
      <div><strong><PostAuthorLink href={authorHref} name={authorName}>{authorName}</PostAuthorLink></strong><div className="small">{authorRole && <>{authorRole} · </>}<time dateTime={createdAt}>{createdAt?new Date(createdAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}):''}</time></div></div></div>{menu}</div>
    <p className="body"><CommentMentionText body={body} mentions={mentions}/></p>{children}</>}{branch}</div>;
}
export function GrowthCommentActions({post,comment,initial,counts,member,reply}: {post:number;comment:number;initial?:string|null;counts?:Record<string,number>;member:boolean;reply?:()=>void}){
    const [reaction,setReaction]=useState(initial),[values,setValues]=useState(counts??{}),[pending,setPending]=useState(false),[error,setError]=useState('');
    const active=useReactionOptions().map(o=>o.type);
    const {growthClapEnabled}=usePage<{growthClapEnabled?:boolean}>().props;
    if (growthClapEnabled && !active.includes('clap')) active.push('clap');
    useEffect(()=>{setReaction(initial);setValues(counts??{});},[initial,counts]);
    async function choose(type:'like'|'clap'){if(!member){window.location.assign(url('/login'));return;}if(pending)return;setPending(true);setError('');
      try {const remove=type===reaction,r=await fetch(url('/posts/'+post+'/comments/'+comment+'/reactions'),{method:remove?'DELETE':'POST',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},...(!remove?{body:JSON.stringify({type})}:{})});if(!r.ok)throw Error('Could not save your reaction.');const j=await r.json();setReaction(j.reaction);setValues(j.breakdown??{});}catch(e){setError(e instanceof Error?e.message:'Could not save your reaction.');}finally{setPending(false);}}
    return <><div className="postactions gc-comment-actions">{(['like','clap']as const).map(t=>{const Icon=t==='like'?ThumbsUp:Hand;return <button key={t} type="button" disabled={pending||!active.includes(t)} aria-pressed={reaction===t} className={reaction===t?'on':''} onClick={()=>void choose(t)}><Icon/>{t==='like'?'Like':'Clap'} {values[t]??0}</button>;})}{reply&&<button onClick={reply}>Reply</button>}</div>{error&&<small role="alert">{error}</small>}</>;
}
