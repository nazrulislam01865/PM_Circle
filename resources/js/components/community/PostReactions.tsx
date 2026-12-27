import { lazy, useRef, useState } from 'react';
import { useReactionOptions, type ReactionType } from '@/components/home/HomeEngagement';
import { ReactionMark } from './PostReactionMark';
import { DeferredInteraction } from '@/components/loading/DeferredInteraction';

const loadReactionDialog = () => import('./PostReactionDialog').then(module => ({ default: module.PostReactionDialog }));
const PostReactionDialog = lazy(loadReactionDialog);
// Warm the lazy chunk on first hover/focus/press so the dialog is ready by the time the count is clicked,
// and the loading notice (shown as an overlay, never inline) does not flash in the reaction row.
let dialogPreload: Promise<unknown> | null = null;
const preloadReactionDialog = () => { dialogPreload ??= loadReactionDialog(); };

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
    // Clap has its own button and count, so this number beside Like covers the other reactions only.
    const shown = total - (counts.clap ?? 0);
    const displayed = options.filter(option => option.type !== 'clap' && (counts[option.type] ?? 0) > 0)
        .sort((a, b) => (counts[b.type] ?? 0) - (counts[a.type] ?? 0))
        .slice(0, 3);

    if (shown < 1) return null;
    // A lone thumb next to the Like button would only repeat its icon.
    const onlyLikes = displayed.length === 1 && displayed[0].type === 'like';

    return <>
        <button ref={trigger} data-feed-pin={open || undefined} type="button" className="pm-post-reaction-summary" onClick={() => setOpen(true)}
            onPointerEnter={preloadReactionDialog} onFocus={preloadReactionDialog} onPointerDown={preloadReactionDialog}
            aria-label={`View ${shown} ${shown === 1 ? 'reaction' : 'reactions'} and members`}>
            {!onlyLikes && <span className="pm-post-reaction-stack" aria-hidden="true">
                {displayed.map(({ type }) => <ReactionMark key={type} type={type}/>)}
            </span>}
            <span className="pm-post-reaction-total">{shown}</span>
        </button>
        {open && <DeferredInteraction label="reactions" onClose={close} overlay><PostReactionDialog postId={postId} initialTotal={total} initialCounts={counts}
            onClose={close} onRefresh={onRefresh}/></DeferredInteraction>}
    </>;
}

