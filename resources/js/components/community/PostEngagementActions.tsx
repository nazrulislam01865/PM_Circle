import { usePage } from '@inertiajs/react';
import { Bookmark, MessageCircle, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DeferredInteraction } from '@/components/loading/DeferredInteraction';
import { InlinePostComments } from './InlinePostComments';
import { EngagementActionBar } from './EngagementActionBar';
import { PostReactionSummary, type ReactionCounts } from './PostReactions';
import { HomeCommentAction, ReactionPicker, type ReactionType, type RequestToJoin } from '@/components/home/HomeEngagement';

import type { PostSecondaryActions } from './usePostSecondaryActions';

const EMPTY_REACTION_COUNTS: ReactionCounts = {};

// Discussion is open by default. Remember an explicit close when the feed
// virtualizes a card, without retaining another viewer's preferences.
const closedCommentPosts = new Set<number>();
let commentViewer = 0;

/** A single interaction contract for homepage, dashboard and public community posts. */
export function PostEngagementActions({ postId, initial, total, version, breakdown = EMPTY_REACTION_COUNTS, comments, canInteract, onJoin, showSave = false, secondary, inlineComments = true, onReactionChange, onCommentAdded }: {
    postId: number;
    initial?: ReactionType | null;
    total: number;
    version?: number | null;
    breakdown?: ReactionCounts;
    comments: number;
    canInteract: boolean;
    onJoin: RequestToJoin;
    showSave?: boolean;
    secondary: PostSecondaryActions;
    inlineComments?: boolean;
    onReactionChange?: (reaction: ReactionType | null, count: number, counts: ReactionCounts, version?: number | null) => void;
    onCommentAdded?: (count?: number) => void;
}) {
    const viewer = usePage<{ auth?: { user?: { id: number } | null } }>().props.auth?.user?.id ?? 0;
    if (viewer !== commentViewer) { closedCommentPosts.clear(); commentViewer = viewer; }
    const [summaryTotal, setSummaryTotal] = useState(total);
    const [summaryCounts, setSummaryCounts] = useState<ReactionCounts>(breakdown);
    const currentVersion = useRef<number | null>(version ?? null);
    const lastReaction = useRef<ReactionType | null>(initial ?? null);
    useEffect(() => {
        if (version != null && currentVersion.current != null && version < currentVersion.current) return;
        currentVersion.current = version ?? null;
        setSummaryTotal(total);
        setSummaryCounts(breakdown);
        lastReaction.current = initial ?? null;
    }, [postId, breakdown, total, initial, version]);
    const handleReactionChange = (reaction: ReactionType | null, count: number, authoritative?: ReactionCounts, responseVersion?: number | null) => {
        if (responseVersion != null && currentVersion.current != null && responseVersion < currentVersion.current) return;
        currentVersion.current = responseVersion ?? currentVersion.current;
        const before = lastReaction.current;
        lastReaction.current = reaction;
        setSummaryTotal(count);
        const next = authoritative ?? { ...summaryCounts };
        if (!authoritative) {
            if (before) next[before] = Math.max(0, (next[before] ?? 0) - 1);
            if (reaction) next[reaction] = (next[reaction] ?? 0) + 1;
        }
        setSummaryCounts(next);
        onReactionChange?.(reaction, count, next, responseVersion);
    };
    const [expanded, setExpanded] = useState(() => canInteract && !closedCommentPosts.has(postId));
    useEffect(() => setExpanded(canInteract && !closedCommentPosts.has(postId)), [postId, viewer, canInteract]);
    const closeComments = () => {
        closedCommentPosts.add(postId);
        if (closedCommentPosts.size > 120) closedCommentPosts.delete(closedCommentPosts.values().next().value!);
        setExpanded(false);
    };
    const toggleExpanded = () => {
        if (expanded) closeComments();
        else { closedCommentPosts.delete(postId); setExpanded(true); }
    };
    const discussionOpen = canInteract && inlineComments && expanded;
    const [commentCount, setCommentCount] = useState(comments);
    useEffect(() => setCommentCount(comments), [comments, postId]);
    const url = `/posts/${postId}`;
    const reactionSummary = <PostReactionSummary postId={postId} total={summaryTotal} counts={summaryCounts}
        onRefresh={(count, counts, responseVersion) => { if (responseVersion != null && currentVersion.current != null && responseVersion < currentVersion.current) return; currentVersion.current = responseVersion ?? currentVersion.current; setSummaryTotal(count); setSummaryCounts(counts); }} />;
    return <div data-feed-pin={secondary.saveBusy || undefined} className="pm-engagement-shell"><EngagementActionBar className="pm-post-engagement-row pm-post-controls">
        <ReactionPicker endpoint={`${url}/reactions`} initial={initial} total={total} version={version} canInteract={canInteract} onJoin={onJoin} onChanged={handleReactionChange} postCounts={summaryCounts} showCount={false} afterLike={summaryTotal > 0 ? reactionSummary : null} />
        {inlineComments ? <button type="button" className="pm-home-action" aria-label={commentCount+' comments'} aria-expanded={discussionOpen} aria-controls={`inline-comments-${postId}`}
            onClick={() => { if (!canInteract) onJoin('comment on a discussion'); else toggleExpanded(); }}>
            <MessageCircle size={19} aria-hidden="true"/> {commentCount}
        </button> : <HomeCommentAction label="" count={commentCount} href={`${url}#post-comments`} canInteract={canInteract} onJoin={onJoin} />}
        {showSave && <button type="button" className="pm-home-action pm-post-save-action" aria-pressed={secondary.saved} onClick={() => { void secondary.toggleSave(); }} disabled={secondary.saveBusy}>
            <Bookmark size={19} fill={secondary.saved ? 'currentColor' : 'none'} aria-hidden="true" /> <span className="pm-action-label">{secondary.saved ? 'Saved' : 'Save'}</span>
        </button>}
        <button type="button" className="pm-home-action pm-post-share-action" onClick={() => { void secondary.share(); }}><Share2 size={19} aria-hidden="true"/><span className="pm-action-label">{secondary.copied ? 'Copied' : 'Share'}</span></button>
        {(secondary.saveError || secondary.error) && <span className="pm-post-secondary-error" role="alert">{secondary.saveError || secondary.error}</span>}
        {secondary.copied && <span className="pm-post-copy-status" role="status">Link copied.</span>}
    </EngagementActionBar>
        {discussionOpen && <DeferredInteraction key={`${viewer}:${postId}`} label="comments" onClose={closeComments}><InlinePostComments postId={postId} commentCount={commentCount} canInteract={canInteract} onJoin={onJoin}
            onPosted={count => { setCommentCount(previous => count ?? previous + 1); onCommentAdded?.(count); }} onClose={closeComments} /></DeferredInteraction>}
    </div>;
}
