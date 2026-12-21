import { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link } from '@inertiajs/react';
import { CommentThreadEntry } from '@/components/community/CommentThreadEntry';
import { CommentComposer } from '@/components/community/CommentComposer';
import { CommentEngagementActions } from '@/components/community/CommentEngagementActions';
import type { CommentMention } from '@/components/community/commentMentions';
import type { ReactionType } from '@/components/home/HomeEngagement';
import { applicationUrl } from '@/lib/application-url';
import { requestKey } from '@/lib/request-key';
import { insightRequest, useInsightUser, insightLogin } from './InsightActions';
import { trendArticleHref } from '@/data/pm-trends';

export type InsightComment = {id:number; body:string; created_at:string; author:{id:number;name:string;avatar_path?:string|null;role?:string|null}; likes_count:number; viewer_liked:boolean; viewer_reaction?:ReactionType|null; mentions?:CommentMention[]; replies?:InsightComment[]};
export type InsightCommentPage = {data:InsightComment[];more:boolean;count?:number};
type MentionInput = {id:number;start:number}[];
type Submit = (body:string,key:string,parent?:number,mentions?:MentionInput,target?:number)=>Promise<void>;

function Composer({submit}: {submit:Submit}) {
    const user=useInsightUser();
    const intent=useRef<{signature:string;key:string}|null>(null);
    if(!user)return <div className="pm-insight-guest-prompt"><Link href={applicationUrl('/login')}>Log in to comment</Link></div>;
    return <CommentComposer avatarName={user.name} avatarSrc={user.avatar_path} canInteract onJoin={insightLogin}
        allowMedia={false} maxLength={2000} minLength={1} onSubmitText={async(body,mentions)=>{
            const signature=JSON.stringify([body,mentions]);
            if(intent.current?.signature!==signature)intent.current={signature,key:requestKey()};
            await submit(body,intent.current.key,undefined,mentions);
            intent.current=null;
        }}/>;
}

function Entry({comment,endpoint,rootId,nested=false,submit}: {comment:InsightComment;endpoint:string;rootId:number;nested?:boolean;submit:Submit}) {
    const user=useInsightUser();
    const [replying,setReplying]=useState(false);
    const [expanded,setExpanded]=useState(false);
    const [report,setReport]=useState(false);
    const [busy,setBusy]=useState(false);
    const [reason,setReason]=useState('');
    const [status,setStatus]=useState('');
    const intent=useRef<{signature:string;key:string}|null>(null);
    const replies=comment.replies??[];
    return <CommentThreadEntry authorName={comment.author.name} authorRole={comment.author.role} avatarSrc={comment.author.avatar_path} createdAt={comment.created_at} body={comment.body} mentions={comment.mentions} nested={nested}
        branch={!nested&&replies.length>0&&<div className="pm-thread-branch"><button type="button" className="pm-thread-toggle" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}><ChevronDown size={15} className={expanded?'pm-rotate':''}/>{expanded?'Hide':'View'} {replies.length} {replies.length===1?'reply':'replies'}</button>{expanded&&replies.map(r=><Entry key={r.id} comment={r} endpoint={endpoint} rootId={rootId} nested submit={submit}/>)}</div>}>
        <div className="pm-thread-actions"><CommentEngagementActions endpoint={`${endpoint}/${comment.id}/reactions`} initial={comment.viewer_reaction??(comment.viewer_liked?'like':null)} total={comment.likes_count} canInteract={Boolean(user)} onJoin={insightLogin} replying={replying} onReply={()=>user?setReplying(v=>!v):insightLogin()}/>{user?.id!==comment.author.id&&<button className="pm-home-action" type="button" onClick={()=>user?setReport(v=>!v):insightLogin()}>Report</button>}</div>
        {replying&&user&&<CommentComposer compact parentId={rootId} avatarName={user.name} avatarSrc={user.avatar_path} canInteract onJoin={insightLogin} replyToName={comment.author.name} replyToUserId={comment.author.id} replyToCommentId={comment.id} onCancel={()=>{setReplying(false);intent.current=null;}} allowMedia={false} maxLength={2000} onSubmitText={async(body,mentions)=>{const signature=JSON.stringify([body,mentions]);if(intent.current?.signature!==signature)intent.current={signature,key:requestKey()};await submit(body,intent.current.key,rootId,mentions,comment.id);intent.current=null;setReplying(false);setExpanded(true);}}/>}
        {report&&<form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);try{await insightRequest(`${endpoint}/${comment.id}/report`,'POST',{reason});setReport(false);setStatus('Report submitted.');}catch(e){setStatus(e instanceof Error?e.message:'Unable to report.');}finally{setBusy(false);}}}><label className="pm-guide-field-label">Reason<textarea className="pm-input" required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><div className="pm-insight-submit-actions"><button className="pm-button pm-button-sm pm-button-outline" type="button" onClick={()=>setReport(false)}>Cancel</button><button className="pm-button pm-button-sm" disabled={busy||!reason.trim()}>Submit report</button></div></form>}{status&&<p role="status">{status}</p>}
    </CommentThreadEntry>;
}
export function InsightDiscussion({title,empty,slug,href=trendArticleHref(slug),initial,count,onCount}: {title:string;empty:string;slug:string;href?:string;initial:InsightCommentPage;count:number;onCount:(count:number)=>void}) {
    const endpoint=`${href}/comments`;
    const [comments,setComments]=useState(initial.data);
    const [more,setMore]=useState(initial.more);
    const [page,setPage]=useState(1);
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    async function submit(body:string,key:string,parent_id?:number,mentions?:MentionInput,reply_to_id?:number){
        const result=await insightRequest<InsightCommentPage>(endpoint,'POST',{body,request_key:key,parent_id,mentions,reply_to_id});
        if(parent_id!==undefined){
            setComments(old=>old.map(c=>result.data.find(updated=>updated.id===c.id)??c));
        }else{setComments(result.data);setMore(result.more);setPage(1);}
        onCount(result.count??count+1);
    }
    async function load(){if(busy)return;setBusy(true);setError('');try{const result=await insightRequest<InsightCommentPage>(`${endpoint}?page=${page+1}`);setComments(old=>[...old,...result.data.filter(c=>!old.some(o=>o.id===c.id))]);setPage(page+1);setMore(result.more);}catch(e){setError(e instanceof Error?e.message:'Unable to load comments.');}finally{setBusy(false);}}
    return <section id="report-comments" className="pm-insight-discussion" aria-labelledby="insight-discussion-heading"><h2 id="insight-discussion-heading">{title} ({count} {count===1?'Comment':'Comments'})</h2><Composer submit={submit}/>{comments.length>0&&<div className="pm-insight-thread">{comments.map(c=><Entry key={c.id} comment={c} endpoint={endpoint} rootId={c.id} submit={submit}/>)}</div>}{!comments.length&&<p className="pm-insight-empty-discussion">{empty}</p>}{more&&<button type="button" onClick={load} disabled={busy}>{busy?'Loading…':'Load more comments'}</button>}{error&&<p role="alert" className="pm-error">{error}</p>}</section>;
}
