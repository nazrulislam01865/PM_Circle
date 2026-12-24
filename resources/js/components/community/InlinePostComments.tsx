import { applicationUrl } from '@/lib/application-url';
import { CommentMentionText } from './CommentMentionText';
import { X } from 'lucide-react';
import { ContentActionMenu } from './ContentActionMenu';
import { PostAuthorLink } from './PostAuthorLinks';
import { CommunityResponsiveImage } from './CommunityResponsiveImage';
import { Link, usePage } from '@inertiajs/react';
import { CommentSortMenu } from './CommentSortMenu';
import { CommentEngagementActions } from './CommentEngagementActions';
import { CommentFeedback } from './CommentFeedback';
import { CommentComposer, type SavedComment } from './CommentComposer';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import type { RequestToJoin } from '@/components/home/HomeEngagement';

type PreviewResponse = { data: SavedComment[]; has_more: boolean };

// Once a preview is opened, its bounded read remains deferred until the visible
// feed approaches them. Limit concurrent reads across the entire virtual feed.
const MAX_PREVIEW_READS = 3;
const previewReads: (() => void)[] = [];
let activePreviewReads = 0;
function readPreview(signal: AbortSignal, read: () => Promise<PreviewResponse>): Promise<PreviewResponse | undefined> {
    return new Promise((resolve, reject) => {
        const run = async () => {
            signal.removeEventListener('abort', cancel);
            if (signal.aborted) { resolve(undefined); return; }
            activePreviewReads++;
            try { resolve(await read()); }
            catch (error) { reject(error); }
            finally {
                activePreviewReads--;
                previewReads.shift()?.();
            }
        };
        const cancel = () => {
            const index = previewReads.indexOf(run);
            if (index >= 0) previewReads.splice(index, 1);
            resolve(undefined);
        };
        if (signal.aborted) { resolve(undefined); return; }
        if (activePreviewReads < MAX_PREVIEW_READS) void run();
        else { previewReads.push(run); signal.addEventListener('abort', cancel, { once: true }); }
    });
}


const elapsedLabel = (createdAt: string) => {
    const minutes = Math.max(1, Math.floor((Date.now() - Date.parse(createdAt)) / 60000));
    return minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`;
};

function CommentEntry({ comment, postId, rootId, nested = false, canInteract, onJoin, activeReply, onToggleReply, onCreatedReply, onDeleted, viewer }: {
    comment: SavedComment; postId: number; rootId: number; nested?: boolean;
    canInteract: boolean; onJoin: RequestToJoin;
    activeReply: number | null; onToggleReply: (id: number) => void;
    onCreatedReply: (rootId: number, reply: SavedComment) => void;
    onDeleted: (id: number, count?: number, retained?: boolean, rootId?: number, replies?: number) => void;
    viewer: { name: string; avatar_path?: string | null };
}) {
    const [deleted, setDeleted] = useState(false);
    const [retained, setRetained] = useState(false);
    const [removedReplyIds, setRemovedReplyIds] = useState<number[]>([]);
    const tombstone = retained || Boolean(comment.deleted_at);
    const [expanded, setExpanded] = useState(false);
    const [initialServerReplies] = useState(() => comment.replies);
    const [moreReplies, setMoreReplies] = useState<SavedComment[]>([]);
    const [hasMoreReplies, setHasMoreReplies] = useState((comment.replies_count ?? initialServerReplies.length) > initialServerReplies.length);
    const [loadingReplies, setLoadingReplies] = useState(false);
    const replyRequest = useRef<AbortController | null>(null);
    useEffect(() => () => replyRequest.current?.abort(), []);
    const [replyError, setReplyError] = useState('');
    const serverReplies = [...initialServerReplies, ...moreReplies];
    const serverIds = new Set(serverReplies.map(reply => reply.id));
    const displayedReplies = [...serverReplies, ...comment.replies.filter(reply => !serverIds.has(reply.id))].filter(reply => !removedReplyIds.includes(reply.id));
    const replyTotal = Math.max(comment.replies_count ?? 0, displayedReplies.length);
    const loadMoreReplies = async () => {
        if (loadingReplies || !hasMoreReplies) return;
        const request = new AbortController(); replyRequest.current = request;
        setLoadingReplies(true); setReplyError('');
        try {
            const after = serverReplies.filter(reply => !removedReplyIds.includes(reply.id)).at(-1)?.id;
            const response = await fetch(applicationUrl(`/posts/${postId}/comments/${rootId}/replies${after ? `?after=${after}` : ''}`), {
                headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: request.signal,
            });
            if (!response.ok) throw new Error('Unable to load replies. Please retry.');
            const result = await response.json() as { data: SavedComment[]; has_more: boolean };
            if (request.signal.aborted) return;
            setMoreReplies(previous => {
                const known = new Set([...initialServerReplies.map(reply => reply.id), ...previous.map(reply => reply.id)]);
                return [...previous, ...result.data.filter(reply => !known.has(reply.id))];
            });
            setHasMoreReplies(result.has_more);
        } catch (error) {
            if (!request.signal.aborted) setReplyError(error instanceof Error ? error.message : 'Unable to load replies.');
        } finally {
            if (!request.signal.aborted) setLoadingReplies(false);
        }
    };
    if (deleted || (tombstone && replyTotal === 0)) return null;
    return <div className={`pm-inline-comment-item${nested ? ' pm-inline-comment-item--nested' : ''}`}>
        {!tombstone && <PostAuthorLink href={comment.author.profile_url} name={comment.author.name} avatar><Avatar name={comment.author.name} src={comment.author.avatar_path} size={nested ? 32 : 36}/></PostAuthorLink>}
        <div className="pm-inline-comment-content">
            {tombstone ? <p className="pm-inline-comment-text">Comment deleted</p> : <><div className="pm-inline-comment-author"><strong><PostAuthorLink href={comment.author.profile_url} name={comment.author.name}>{comment.author.name}</PostAuthorLink></strong><span>{elapsedLabel(comment.created_at)}</span>{canInteract && <ContentActionMenu endpoint={`/posts/${postId}/comments/${comment.id}`} kind="comment" isOwner={Boolean(comment.viewer_is_author)} onDeleted={(count, keepThread, remaining) => { if (keepThread) { setRetained(true); setExpanded(true); setHasMoreReplies((remaining ?? 0) > displayedReplies.length); } else { setDeleted(true); } onDeleted(comment.id, count, keepThread, rootId, remaining); }}/>}</div>
            {comment.body && <p className="pm-inline-comment-text"><CommentMentionText body={comment.body} mentions={comment.mentions}/></p>}
            {comment.media_url && <CommunityResponsiveImage className="pm-comment-attachment" src={comment.media_url} alt="Comment attachment" sizes="(max-width: 640px) 85vw, 480px"/>}
            <div className="pm-inline-comment-actions">
                <CommentEngagementActions postId={postId} commentId={comment.id} initial={comment.viewer_reaction ?? (comment.viewer_liked ? 'like' : null)}
                    total={comment.likes_count} version={comment.version} canInteract={canInteract} onJoin={onJoin}
                    onReply={() => canInteract ? onToggleReply(comment.id) : onJoin('reply to a comment')}
                    replying={activeReply === comment.id}/>
            </div>
            {activeReply === comment.id && <CommentComposer postId={postId} parentId={rootId} compact
                avatarName={viewer.name} avatarSrc={viewer.avatar_path} replyToName={comment.author.name} replyToUserId={comment.author.id} replyToCommentId={comment.id}
                canInteract={canInteract} onJoin={onJoin} onCancel={() => onToggleReply(comment.id)}
                onCreated={saved => { onCreatedReply(rootId, saved); setExpanded(true); onToggleReply(comment.id); }}/>
            }
            </>}
            {!nested && (comment.replies.length > 0 || hasMoreReplies) && <div className="pm-inline-comment-branch">
                <button type="button" className="pm-inline-comment-replies-toggle" aria-expanded={expanded} onClick={() => { if (expanded) { replyRequest.current?.abort(); setLoadingReplies(false); setMoreReplies([]); setHasMoreReplies((comment.replies_count ?? comment.replies.length) > initialServerReplies.length); } setExpanded(!expanded); }}>
                    {expanded ? 'Hide' : 'View'} {replyTotal} {replyTotal === 1 ? 'reply' : 'replies'}
                </button>
                {expanded && displayedReplies.map(reply => <CommentEntry key={reply.id} comment={reply} postId={postId}
                    rootId={rootId} nested viewer={viewer} canInteract={canInteract} onJoin={onJoin}
                    activeReply={activeReply} onToggleReply={onToggleReply} onCreatedReply={onCreatedReply} onDeleted={(id, count, keepThread, parent, remaining) => { setRemovedReplyIds(previous => [...previous, id]); setHasMoreReplies((remaining ?? 0) > displayedReplies.filter(reply => reply.id !== id).length); onDeleted(id, count, keepThread, parent, remaining); }}/>)}
                {expanded && hasMoreReplies && <button type="button" className="pm-inline-comment-replies-toggle" disabled={loadingReplies} onClick={() => { void loadMoreReplies(); }}>{loadingReplies ? 'Loading replies...' : 'Load more replies'}</button>}
                {expanded && replyError && <p role="alert">{replyError}</p>}
            </div>}
        </div>
    </div>;
}

/** Always show the open composer, hydrate a bounded comment page when near the viewport. */
export function InlinePostComments({ postId, commentCount, canInteract, onJoin, onPosted, onClose }: {
    postId: number; commentCount: number; canInteract: boolean; onJoin: RequestToJoin; onPosted: (count?: number) => void; onClose: () => void;
}) {
    const { auth } = usePage<{ auth?: { user?: { name: string; avatar_path?: string | null } | null } }>().props;
    const viewer = { name: auth?.user?.name ?? 'Community member', avatar_path: auth?.user?.avatar_path };
    const [comments, setComments] = useState<SavedComment[]>([]);
    const [hasMore, setHasMore] = useState(false);
    const hasComments = commentCount !== 0;
    const [loading, setLoading] = useState(hasComments);
    const [error, setError] = useState('');
    const [activeReply, setActiveReply] = useState<number | null>(null);
    const [sort, setSort] = useState<'relevant' | 'newest'>('relevant');
    const [nearViewport, setNearViewport] = useState(false);
    const sectionRef = useRef<HTMLElement>(null);
    const loadedSort = useRef<string | null>(null);
    const postedDuringRead = useRef<SavedComment[]>([]);
    const reading = useRef(false);

    useEffect(() => {
        const section = sectionRef.current;
        if (!section) return;
        if (typeof IntersectionObserver === 'undefined') { setNearViewport(true); return; }
        const observer = new IntersectionObserver(entries => {
            setNearViewport(entries.some(entry => entry.isIntersecting));
        }, { rootMargin: '160px 0px' });
        observer.observe(section);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const key = `${postId}:${sort}`;
        // A server-supplied zero count needs no initial preview request.
        if (!hasComments && loadedSort.current == null) { setLoading(false); return; }
        if (!nearViewport) return;
        if (loadedSort.current === key) { setLoading(false); setError(''); return; }
        const controller = new AbortController();
        setLoading(true); setError(''); setActiveReply(null);
        reading.current = true;
        postedDuringRead.current = [];
        readPreview(controller.signal, async () => {
            const response = await fetch(applicationUrl(`/posts/${postId}/comments/preview?sort=${sort}`), {
                headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal,
            });
            if (!response.ok) throw new Error('Unable to load comments.');
            return response.json() as Promise<PreviewResponse>;
        }).then(result => {
            if (!result || controller.signal.aborted) return;
            loadedSort.current = key;
            const added = postedDuringRead.current;
            postedDuringRead.current = [];
            setComments([...added, ...result.data.filter(item => !added.some(local => local.id === item.id))]);
            setHasMore(result.has_more);
        }).catch(reason => {
            if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load comments.');
        }).finally(() => { if (!controller.signal.aborted) { reading.current = false; setLoading(false); } });
        return () => { reading.current = false; controller.abort(); };
    }, [postId, sort, nearViewport, hasComments]);

    const addReply = (rootId: number, reply: SavedComment) => {
        setComments(previous => previous.map(comment => comment.id === rootId
            ? { ...comment, replies: comment.replies.some(item => item.id === reply.id) ? comment.replies : [...comment.replies, reply], replies_count: reply.root_replies_count ?? ((comment.replies_count ?? comment.replies.length) + Number(!comment.replies.some(item => item.id === reply.id))) } : comment));
        onPosted(reply.post_comments_count ?? undefined);
    };

    return <section ref={sectionRef} className="pm-inline-comments" aria-label="Comments on this post" id={`inline-comments-${postId}`}>
        <div className="pm-inline-comments-head"><strong>Comments</strong><button type="button" className="pm-inline-close" onClick={onClose} aria-label="Close comments" title="Close comments"><X size={20} aria-hidden="true"/></button></div>
        {!canInteract && <button type="button" className="pm-button pm-comment-guest-action" onClick={() => onJoin('comment on a post')}>Join the conversation</button>}
        <CommentComposer postId={postId} avatarName={viewer.name} avatarSrc={viewer.avatar_path}
            canInteract={canInteract} onJoin={onJoin} onCreated={saved => { if (reading.current) postedDuringRead.current = [saved, ...postedDuringRead.current.filter(item => item.id !== saved.id)]; setComments(previous => [saved, ...previous.filter(item => item.id !== saved.id)]); onPosted(saved.post_comments_count ?? undefined); }}/>
        <CommentSortMenu value={sort} onChange={setSort}/>
        {error && <CommentFeedback tone="error" message={error}/>}
        {loading ? <p className="pm-inline-comments-status" role="status">Loading comments...</p> : comments.length === 0 ? <p className="pm-inline-comments-status">No comments yet. Start the conversation.</p> : <div className="pm-inline-comments-list">
            {comments.map(comment => <CommentEntry key={`${sort}-${comment.id}`} comment={comment} postId={postId} rootId={comment.id}
                viewer={viewer} canInteract={canInteract} onJoin={onJoin} activeReply={activeReply}
                onToggleReply={id => setActiveReply(previous => previous === id ? null : id)}
                onCreatedReply={addReply} onDeleted={(id, count, retained, rootId, remaining) => { postedDuringRead.current = postedDuringRead.current.filter(item => item.id !== id); setComments(previous => previous.filter(item => item.id !== id || retained).map(item => item.id === rootId ? { ...item, ...(retained ? { deleted_at: new Date().toISOString(), body: 'Comment deleted', viewer_is_author: false, media_url: null } : {}), replies: item.replies.filter(reply => reply.id !== id), replies_count: remaining ?? item.replies_count } : item).filter(item => !item.deleted_at || (item.replies_count ?? item.replies.length) > 0)); onPosted(count); }}/>)}
        </div>}
        {hasMore && <Link className="pm-inline-comments-more" href={applicationUrl(`/posts/${postId}#post-comments`)}>View all comments</Link>}
    </section>;
}
