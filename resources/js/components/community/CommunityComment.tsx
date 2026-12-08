import { CommentMentionText } from './CommentMentionText';
import { ContentActionMenu } from './ContentActionMenu';
import { PostAuthorLink } from './PostAuthorLinks';
import { CommunityResponsiveImage } from './CommunityResponsiveImage';
import { router } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import { CommentEngagementActions } from './CommentEngagementActions';
import { CommentComposer, type SavedComment } from './CommentComposer';
import type { ReactionType } from '@/components/home/HomeEngagement';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/pm/Avatar';

export type CommunityCommentData = {
    id: number; viewer_is_author?: boolean; deleted_at?: string | null; body: string; mentions?: import('./commentMentions').CommentMention[] | null; media_url?: string | null; created_at: string; likes_count: number;
    author: { name: string; id?: number; profile_url?: string | null; profile?: { avatar_path?: string | null } | null }; replies: CommunityCommentData[];
    replies_count?: number; root_replies_count?: number | null; engagement_version?: number | null; version?: number | null; viewer_reaction?: ReactionType | null;
};
const relativeTime = (created: string) => {
    const minutes = Math.max(1, Math.floor((Date.now() - Date.parse(created)) / 60000));
    if (minutes < 60) return `${minutes}m`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
    return `${Math.floor(minutes / 1440)}d`;
};

const displaySaved = (comment: SavedComment): CommunityCommentData => ({
    ...comment,
    author: { id: comment.author.id, name: comment.author.name, profile_url: comment.author.profile_url ?? null, profile: { avatar_path: comment.author.avatar_path } },
    replies: [],
});

/** Parent and nested replies use the same two-action reaction bar and inline editor. */
export function CommunityComment({ comment, postId, postAuthor, canInteract, likedIds, viewerReactions, nested = false, demo = false, replyParentId, viewer, onCommentAdded, onCreatedReply, onReplyDeleted }: {
    comment: CommunityCommentData; postId: number; postAuthor: string;
    canInteract: boolean; likedIds: number[]; viewerReactions?: Record<number, ReactionType>;
    nested?: boolean; demo?: boolean; replyParentId?: number;
    viewer: { name: string; avatar_path?: string | null };
    onCommentAdded?: (count?: number) => void; onCreatedReply?: (comment: CommunityCommentData) => void; onReplyDeleted?: (id: number, remaining?: number) => void;
}) {
    const [deleted, setDeleted] = useState(false);
    const [retained, setRetained] = useState(false);
    const [removedReplyIds, setRemovedReplyIds] = useState<number[]>([]);
    const tombstone = retained || Boolean(comment.deleted_at);
    const [replying, setReplying] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [newReplies, setNewReplies] = useState<CommunityCommentData[]>([]);
    const [moreReplies, setMoreReplies] = useState<CommunityCommentData[]>([]);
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
            const response = await fetch(`/posts/${postId}/comments/${comment.id}/replies${after ? `?after=${after}` : ''}`, {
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
    return <div id={`comment-${comment.id}`} className={nested ? 'pm-thread-reply' : 'pm-thread-comment'}>
        {!tombstone && <div className="pm-thread-portrait"><PostAuthorLink href={authorHref} name={comment.author.name} avatar><Avatar name={comment.author.name} src={comment.author.profile?.avatar_path} size={nested ? 32 : 38}/></PostAuthorLink></div>}
        <div className="pm-thread-body">
            {tombstone ? <p>Comment deleted</p> : <><div className="pm-thread-author"><strong><PostAuthorLink href={authorHref} name={comment.author.name}>{comment.author.name}</PostAuthorLink></strong>{comment.author.name === postAuthor && <span className="pm-author-chip">Author</span>}<span>· {relativeTime(comment.created_at)}</span>{canInteract && <ContentActionMenu endpoint={`/posts/${postId}/comments/${comment.id}`} kind="comment" isOwner={Boolean(comment.viewer_is_author)} onDeleted={(count, keepThread, remaining) => { if (keepThread) { setRetained(true); setExpanded(true); setConfirmedReplyTotal(remaining ?? null); setHasMoreReplies((remaining ?? 0) > replies.length); } else setDeleted(true); if (nested) onReplyDeleted?.(comment.id, remaining); onCommentAdded?.(count); }}/>}</div>
            {comment.body && <p><CommentMentionText body={comment.body} mentions={comment.mentions}/></p>}
            {comment.media_url && <CommunityResponsiveImage className="pm-comment-attachment" src={comment.media_url} alt="Comment attachment" sizes="(max-width: 640px) 85vw, 480px"/>}
            <div className="pm-thread-actions"><CommentEngagementActions postId={postId} commentId={comment.id}
                initial={viewerReaction} total={comment.likes_count} version={comment.engagement_version ?? comment.version} canInteract={canInteract} onJoin={() => router.visit('/login')}
                onReply={() => canInteract ? setReplying(previous => !previous) : router.visit('/login')}
                replying={replying}/></div>
            {replying && canInteract && <CommentComposer postId={postId} parentId={parentId} compact
                avatarName={viewer.name} avatarSrc={viewer.avatar_path} replyToName={comment.author.name} replyToUserId={comment.author.id} replyToCommentId={comment.id}
                canInteract={canInteract} onJoin={() => router.visit('/login')} onCancel={() => setReplying(false)}
                onCreated={handleReply}/>}
            </>}
            {!nested && (replies.length > 0 || hasMoreReplies) && <div className="pm-thread-branch">
                <button type="button" className="pm-thread-toggle" aria-expanded={expanded} onClick={() => { if (expanded) { replyRequest.current?.abort(); setLoadingReplies(false); setMoreReplies([]); setHasMoreReplies(replyTotal > (comment.replies?.length ?? 0)); } setExpanded(previous => !previous); }}>
                    <ChevronDown size={15} className={expanded ? 'pm-rotate' : ''} aria-hidden="true"/>
                    {expanded ? 'Hide' : 'View'} {replyTotal} {replyTotal === 1 ? 'reply' : 'replies'}
                </button>
                {expanded && replies.map(child => <CommunityComment key={child.id} comment={child} postId={postId}
                    postAuthor={postAuthor} canInteract={canInteract} likedIds={likedIds} viewerReactions={viewerReactions}
                    nested demo={demo} replyParentId={comment.id} viewer={viewer} onCommentAdded={onCommentAdded}
                    onReplyDeleted={(id, remaining) => { setRemovedReplyIds(previous => [...previous, id]); setConfirmedReplyTotal(remaining ?? null); setHasMoreReplies((remaining ?? 0) > replies.filter(reply => reply.id !== id).length); }}
                    onCreatedReply={saved => { setNewReplies(previous => [...previous.filter(item => item.id !== saved.id), saved]); if (saved.root_replies_count != null) setConfirmedReplyTotal(saved.root_replies_count); setExpanded(true); }}/>) }
                {expanded && hasMoreReplies && <button type="button" className="pm-thread-toggle" disabled={loadingReplies} onClick={() => { void loadMoreReplies(); }}>{loadingReplies ? 'Loading replies...' : 'Load more replies'}</button>}
                {expanded && replyError && <p role="alert">{replyError}</p>}
            </div>}
        </div>
    </div>;
}
