import { applicationUrl } from '@/lib/application-url';
import { GrowthCommentFrame, GrowthCommentActions } from './growth/GrowthComment';
import { CommentThreadEntry } from './CommentThreadEntry';
import { ContentActionMenu } from './ContentActionMenu';
import { CommunityResponsiveImage } from './CommunityResponsiveImage';
import { router } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import { CommentEngagementActions } from './CommentEngagementActions';
import { GrowthCommentComposer, type SavedComment } from './GrowthCommentComposer';
import type { ReactionType } from '@/components/home/HomeEngagement';
import { useEffect, useRef, useState } from 'react';

export type GrowthCommunityCommentData = {
    id: number; viewer_is_author?: boolean; deleted_at?: string | null; body: string; mentions?: import('./commentMentions').CommentMention[] | null; media_url?: string | null; created_at: string; likes_count: number;
    growth_counts?:Record<string,number>; is_highlighted?:boolean; is_anonymous?:boolean;
    author: { name: string; id?: number; profile_url?: string | null; profile?: { avatar_path?: string | null } | null }; replies: GrowthCommunityCommentData[];
    replies_count?: number; root_replies_count?: number | null; engagement_version?: number | null; version?: number | null; viewer_reaction?: ReactionType | null;
};
const displaySaved = (comment: SavedComment): GrowthCommunityCommentData => ({
    ...comment,
    author: { id: comment.author.id, name: comment.author.name, profile_url: comment.author.profile_url ?? null, profile: { avatar_path: comment.author.avatar_path } },
    replies: [],
});

/** Parent and nested replies use the same two-action reaction bar and inline editor. */
export function GrowthCommunityComment({ comment, postId, postAuthor, canInteract, growthControls, likedIds, viewerReactions, nested = false, demo = false, replyParentId, viewer, onCommentAdded, onCreatedReply, onReplyDeleted }: {
    growthControls?:{closed:boolean; anonymousAllowed:boolean; canHighlight:boolean};
    comment: GrowthCommunityCommentData; postId: number; postAuthor: string;
    canInteract: boolean; likedIds: number[]; viewerReactions?: Record<number, ReactionType>;
    nested?: boolean; demo?: boolean; replyParentId?: number;
    viewer: { name: string; avatar_path?: string | null };
    onCommentAdded?: (count?: number) => void; onCreatedReply?: (comment: GrowthCommunityCommentData) => void; onReplyDeleted?: (id: number, remaining?: number) => void;
}) {
    const [text,setText]=useState(comment.body),[draft,setDraft]=useState(comment.body),[editing,setEditing]=useState(false),[highlight,setHighlight]=useState(Boolean(comment.is_highlighted)),[saving,setSaving]=useState(false),[growthError,setGrowthError]=useState('');
    async function update(kind:'edit'|'highlight'){if(saving)return;setSaving(true);setGrowthError('');try{const r=await fetch(applicationUrl('/posts/'+postId+'/comments/'+comment.id+(kind==='highlight'?'/highlight':'')),{method:'PATCH',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:JSON.stringify(kind==='edit'?{body:draft}:{highlighted:!highlight})});if(!r.ok)throw Error('The update could not be saved.');const j=await r.json();if(kind==='edit'){setText(j.body);setEditing(false);}else {setHighlight(Boolean(j.highlighted));if(j.highlighted)window.dispatchEvent(new CustomEvent('growth-highlight',{detail:{post:postId,id:comment.id}}));}}catch(e){setGrowthError(e instanceof Error?e.message:'The update failed.');}finally{setSaving(false);}}
    useEffect(()=>{if(!growthControls)return;const sync=(e:Event)=>{const d=(e as CustomEvent<{post:number;id:number}>).detail;if(d?.post===postId&&d.id!==comment.id)setHighlight(false);};window.addEventListener('growth-highlight',sync);return ()=>window.removeEventListener('growth-highlight',sync);},[postId,comment.id,growthControls]);
    const [deleted, setDeleted] = useState(false);
    const [retained, setRetained] = useState(false);
    const [removedReplyIds, setRemovedReplyIds] = useState<number[]>([]);
    const tombstone = retained || Boolean(comment.deleted_at);
    const [replying, setReplying] = useState(false);
    const [expanded, setExpanded] = useState(Boolean(growthControls));
    const [newReplies, setNewReplies] = useState<GrowthCommunityCommentData[]>([]);
    const [moreReplies, setMoreReplies] = useState<GrowthCommunityCommentData[]>([]);
    const [hasMoreReplies, setHasMoreReplies] = useState((comment.replies_count ?? comment.replies?.length ?? 0) > (comment.replies?.length ?? 0));
    const [loadingReplies, setLoadingReplies] = useState(false);
    const replyRequest = useRef<AbortController | null>(null);
    useEffect(() => () => replyRequest.current?.abort(), []);
    const [replyError, setReplyError] = useState('');
    const liked = likedIds.includes(comment.id);
    const viewerReaction = comment.viewer_reaction ?? viewerReactions?.[comment.id] ?? (liked ? 'like' : null);
    const parentId = replyParentId ?? comment.id;
    const serverReplies = [...(comment.replies ?? []), ...moreReplies];
    const replies = [...new Map([...serverReplies, ...newReplies].map(item => [item.id, item])).values()].filter(item => !removedReplyIds.includes(item.id));
    const [confirmedReplyTotal, setConfirmedReplyTotal] = useState<number | null>(null);
    const replyTotal = Math.max(confirmedReplyTotal ?? comment.replies_count ?? 0, replies.length);

    const loadMoreReplies = async () => {
        if (loadingReplies || !hasMoreReplies) return;
        const request = new AbortController(); replyRequest.current = request;
        setLoadingReplies(true); setReplyError('');
        try {
            const after = serverReplies.filter(reply => !removedReplyIds.includes(reply.id)).at(-1)?.id;
            const response = await fetch(applicationUrl(`/posts/${postId}/comments/${comment.id}/replies${after ? `?after=${after}` : ''}`), {
                headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: request.signal,
            });
            if (!response.ok) throw new Error('Unable to load replies. Please retry.');
            const result = await response.json() as { data: SavedComment[]; has_more: boolean };
            if (request.signal.aborted) return;
            setMoreReplies(previous => {
                const known = new Set([...comment.replies.map(reply => reply.id), ...previous.map(reply => reply.id)]);
                return [...previous, ...result.data.filter(reply => !known.has(reply.id)).map(displaySaved)];
            });
            setHasMoreReplies(result.has_more);
        } catch (error) {
            if (!request.signal.aborted) setReplyError(error instanceof Error ? error.message : 'Unable to load replies.');
        } finally {
            if (!request.signal.aborted) setLoadingReplies(false);
        }
    };

    const handleReply = (saved: SavedComment) => {
        const savedReply = displaySaved(saved);
        setReplying(false);
        if (nested) onCreatedReply?.(savedReply);
        else { setNewReplies(previous => [...previous.filter(item => item.id !== savedReply.id), savedReply]); if (saved.root_replies_count != null) setConfirmedReplyTotal(saved.root_replies_count); setExpanded(true); }
        onCommentAdded?.(saved.post_comments_count ?? undefined);
    };

    // Both initial and paginated comments receive a server-authorized URL.
    const authorHref = comment.author.profile_url;
    if (deleted || (tombstone && replyTotal === 0)) return null;
    const Frame=growthControls?GrowthCommentFrame:CommentThreadEntry;
    return <Frame id={`comment-${comment.id}`} nested={nested} tombstone={tombstone}
        authorName={comment.author.name} avatarSrc={comment.author.profile?.avatar_path} authorHref={authorHref}
        createdAt={comment.created_at} body={text} mentions={text===comment.body?comment.mentions:null} authorBadge={comment.author.name === postAuthor}
        menu={canInteract && <ContentActionMenu endpoint={`/posts/${postId}/comments/${comment.id}`} kind="comment" isOwner={Boolean(comment.viewer_is_author)} onDeleted={(count, keepThread, remaining) => { if (keepThread) { setRetained(true); setExpanded(true); setConfirmedReplyTotal(remaining ?? null); setHasMoreReplies((remaining ?? 0) > replies.length); } else setDeleted(true); if (nested) onReplyDeleted?.(comment.id, remaining); onCommentAdded?.(count); }}/>}
        branch={!nested && (replies.length > 0 || hasMoreReplies) && <div className="pm-thread-branch">
                <button type="button" className="pm-thread-toggle" aria-expanded={expanded} onClick={() => { if (expanded) { replyRequest.current?.abort(); setLoadingReplies(false); setMoreReplies([]); setHasMoreReplies(replyTotal > (comment.replies?.length ?? 0)); } setExpanded(previous => !previous); }}>
                    <ChevronDown size={15} className={expanded ? 'pm-rotate' : ''} aria-hidden="true"/>
                    {expanded ? 'Hide' : 'View'} {replyTotal} {replyTotal === 1 ? 'reply' : 'replies'}
                </button>
                {expanded && replies.map(child => <GrowthCommunityComment key={child.id} comment={child} postId={postId}
                    growthControls={growthControls} postAuthor={postAuthor} canInteract={canInteract} likedIds={likedIds} viewerReactions={viewerReactions}
                    nested demo={demo} replyParentId={comment.id} viewer={viewer} onCommentAdded={onCommentAdded}
                    onReplyDeleted={(id, remaining) => { setRemovedReplyIds(previous => [...previous, id]); setConfirmedReplyTotal(remaining ?? null); setHasMoreReplies((remaining ?? 0) > replies.filter(reply => reply.id !== id).length); }}
                    onCreatedReply={saved => { setNewReplies(previous => [...previous.filter(item => item.id !== saved.id), saved]); if (saved.root_replies_count != null) setConfirmedReplyTotal(saved.root_replies_count); setExpanded(true); }}/>) }
                {expanded && hasMoreReplies && <button type="button" className="pm-thread-toggle" disabled={loadingReplies} onClick={() => { void loadMoreReplies(); }}>{loadingReplies ? 'Loading replies...' : 'Load more replies'}</button>}
                {expanded && replyError && <p role="alert">{replyError}</p>}
            </div>}>
            {growthControls&&!tombstone&&<>{highlight&&<span className="tag green">Highlighted answer</span>}
                {!nested&&growthControls.canHighlight&&<button type="button" className="link" disabled={saving} onClick={()=>void update('highlight')}>{highlight?'Remove highlight':'Highlight answer'}</button>}
                {comment.viewer_is_author&&canInteract&&<button className="link" type="button" onClick={()=>{setDraft(text);setEditing(!editing);}}>Edit comment</button>}
                {editing&&<form className="stack" onSubmit={e=>{e.preventDefault();void update('edit');}}><textarea aria-label="Edit comment" rows={3} required minLength={2} maxLength={2000} value={draft} onChange={e=>setDraft(e.target.value)}/><button className="btn" disabled={saving}>Save changes</button></form>}
                {growthError&&<p role="alert">{growthError}</p>}</>}
            {comment.media_url && <CommunityResponsiveImage className="pm-comment-attachment" src={comment.media_url} alt="Comment attachment" sizes="(max-width: 640px) 85vw, 480px"/>}
            {growthControls?<GrowthCommentActions post={postId} comment={comment.id} initial={viewerReaction} counts={comment.growth_counts} member={canInteract} reply={!nested&&!growthControls.closed?()=>canInteract?setReplying(x=>!x):router.visit(applicationUrl('/login')):undefined}/>:<div className="pm-thread-actions"><CommentEngagementActions postId={postId} commentId={comment.id}
                initial={viewerReaction} total={comment.likes_count} version={comment.engagement_version ?? comment.version} canInteract={canInteract} onJoin={() => router.visit(applicationUrl('/login'))}
                onReply={() => canInteract ? setReplying(previous => !previous) : router.visit(applicationUrl('/login'))}
                replying={replying}/></div>}
            {replying && canInteract && !growthControls?.closed && <GrowthCommentComposer allowAnonymous={growthControls?.anonymousAllowed} maxLength={growthControls?2000:3000} postId={postId} parentId={parentId} compact
                avatarName={viewer.name} avatarSrc={viewer.avatar_path} replyToName={comment.author.name} replyToUserId={comment.author.id} replyToCommentId={comment.id}
                canInteract={canInteract} onJoin={() => router.visit(applicationUrl('/login'))} onCancel={() => setReplying(false)}
                onCreated={handleReply}/>}
    </Frame>;
}
