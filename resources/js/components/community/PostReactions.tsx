import { useRef, useState } from 'react';
import { useReactionOptions, type ReactionType } from '@/components/home/HomeEngagement';
import { ReactionMark } from './PostReactionMark';
import { PostReactionDialog } from './PostReactionDialog';

// Keep the real dialog frame in the same client bundle as its trigger.
// The member roster itself is still requested only when the count opens.
export type ReactionCounts = Partial<Record<ReactionType, number>>;

/** Compact summary; the full roster is fetched ONLY on click, never for every feed post. */
export function PostReactionSummary({ postId, total, counts, onRefresh }: {
    postId: number;
    total: number;
    counts: ReactionCounts;
    onRefresh: (total: number, counts: ReactionCounts, version?: number | null) => void;
}) {
    const [openPost, setOpenPost] = useState<number | null>(null);
    const open = openPost === postId;
    const trigger = useRef<HTMLButtonElement>(null);
    const close = () => { setOpenPost(null); requestAnimationFrame(() => trigger.current?.focus()); };
    const options = useReactionOptions(true);
    const displayed = options.filter(option => (counts[option.type] ?? 0) > 0)
        .sort((a, b) => (counts[b.type] ?? 0) - (counts[a.type] ?? 0))
        .slice(0, 3);

    if (total < 1) return null;

    return <>
        <button ref={trigger} data-feed-pin={open || undefined} type="button" className="pm-post-reaction-summary" onClick={() => setOpenPost(postId)}
            aria-haspopup="dialog" aria-expanded={open}
            aria-label={`View ${total} ${total === 1 ? 'reaction' : 'reactions'} and members`}>
            <span className="pm-post-reaction-stack" aria-hidden="true">
                {displayed.map(({ type }) => <ReactionMark key={type} type={type}/>)}
            </span>
            <span className="pm-post-reaction-total">{total}</span>
        </button>
        {open && <PostReactionDialog key={postId} postId={postId} initialTotal={total} initialCounts={counts}
            onClose={close} onRefresh={onRefresh}/>}
    </>;
}

