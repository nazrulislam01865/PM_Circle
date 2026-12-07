import { lazy, useRef, useState } from 'react';
import { useReactionOptions, type ReactionType } from '@/components/home/HomeEngagement';
import { ReactionMark } from './PostReactionMark';
import { DeferredInteraction } from '@/components/loading/DeferredInteraction';

const PostReactionDialog = lazy(() => import('./PostReactionDialog').then(module => ({ default: module.PostReactionDialog })));

export type ReactionCounts = Partial<Record<ReactionType, number>>;

/** Compact summary; the full roster is fetched ONLY on click, never for every feed post. */
export function PostReactionSummary({ postId, total, counts, onRefresh }: {
    postId: number;
    total: number;
    counts: ReactionCounts;
    onRefresh: (total: number, counts: ReactionCounts, version?: number | null) => void;
}) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const close = () => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); };
    const options = useReactionOptions(true);
    const displayed = options.filter(option => (counts[option.type] ?? 0) > 0)
        .sort((a, b) => (counts[b.type] ?? 0) - (counts[a.type] ?? 0))
        .slice(0, 3);

    if (total < 1) return null;

    return <>
        <button ref={trigger} data-feed-pin={open || undefined} type="button" className="pm-post-reaction-summary" onClick={() => setOpen(true)}
            aria-label={`View ${total} ${total === 1 ? 'reaction' : 'reactions'} and members`}>
            <span className="pm-post-reaction-stack" aria-hidden="true">
                {displayed.map(({ type }) => <ReactionMark key={type} type={type}/>)}
            </span>
            <span className="pm-post-reaction-total">{total}</span>
        </button>
        {open && <DeferredInteraction label="reactions" onClose={close}><PostReactionDialog postId={postId} initialTotal={total} initialCounts={counts}
            onClose={close} onRefresh={onRefresh}/></DeferredInteraction>}
    </>;
}

