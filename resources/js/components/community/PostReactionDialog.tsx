import { applicationUrl } from '@/lib/application-url';
import { PostAuthorLink } from './PostAuthorLinks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useReactionOptions, type ReactionType } from '@/components/home/HomeEngagement';
import { ReactionMark } from './PostReactionMark';
import type { ReactionCounts } from './PostReactions';

type Reactor = {
    id: number;
    type: ReactionType;
    name: string;
    avatar_url: string | null;
    profile_url: string | null;
};
type ReactionPage = { version?: number | null; total: number; counts: ReactionCounts; data: Reactor[]; next_cursor: number | null };
type Tab = ReactionType | 'all';

/** Real users, grouped tabs and stable cursor pagination. No demo identities or eager avatar queries. */
export function PostReactionDialog({ postId, initialTotal, initialCounts, onClose, onRefresh }: {
    postId: number;
    initialTotal: number;
    initialCounts: ReactionCounts;
    onClose: () => void;
    onRefresh: (total: number, counts: ReactionCounts, version?: number | null) => void;
}) {
    const [tab, setTab] = useState<Tab>('all');
    const options = useReactionOptions(true);
    const [counts, setCounts] = useState<ReactionCounts>(initialCounts);
    const [total, setTotal] = useState(initialTotal);
    const [users, setUsers] = useState<Reactor[]>([]);
    const [nextCursor, setNextCursor] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const controller = useRef<AbortController | null>(null);
    const onRefreshRef = useRef(onRefresh);
    onRefreshRef.current = onRefresh;
    const pending = useRef(false);

    const load = useCallback(async (filter: Tab, after: number | null = null) => {
        if (pending.current && after !== null) return;
        controller.current?.abort();
        const request = new AbortController();
        controller.current = request;
        pending.current = true;
        setLoading(true);
        setError('');
        const query = new URLSearchParams();
        if (filter !== 'all') query.set('type', filter);
        if (after !== null) query.set('after', String(after));
        try {
            const response = await fetch(applicationUrl(`/posts/${postId}/reactions/users?${query}`), {
                credentials: 'same-origin', headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, signal: request.signal,
            });
            if (!response.ok) {
                throw new Error(response.status === 429 ? 'Too many requests. Please try again shortly.'
                    : response.status === 404 ? 'This post is no longer available.'
                        : 'Unable to load reactions. Please try again.');
            }
            const result = await response.json() as ReactionPage;
            if (request.signal.aborted || controller.current !== request) return;
            setTotal(result.total);
            setCounts(result.counts);
            setUsers(previous => after === null ? result.data : [...previous, ...result.data]);
            setNextCursor(result.next_cursor);
            onRefreshRef.current(result.total, result.counts, result.version);
        } catch (failure) {
            if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load reactions.');
        } finally {
            if (!request.signal.aborted && controller.current === request) {
                pending.current = false;
                setLoading(false);
            }
        }
    }, [postId]);

    useEffect(() => {
        void load(tab);
        return () => { controller.current?.abort(); pending.current = false; };
    }, [tab, load]);

    const selectTab = (filter: Tab) => {
        if (filter === tab) return;
        // Invalidate the old request immediately, not in a post-paint effect.
        // The selected tab shows its own loading state from the very first render.
        controller.current?.abort();
        pending.current = false;
        setUsers([]);
        setNextCursor(null);
        setError('');
        setLoading(true);
        setTab(filter);
    };

    return <Dialog open onOpenChange={value => { if (!value) onClose(); }}>
        <DialogContent className="pm-post-reactions-dialog" aria-describedby="pm-post-reactions-description">
            <DialogHeader><DialogTitle>Reactions</DialogTitle>
                <DialogDescription id="pm-post-reactions-description" className="sr-only">People who reacted to this post, grouped by reaction type.</DialogDescription>
            </DialogHeader>
            <div className="pm-post-reactions-tabs" role="tablist" aria-label="Filter reactions"
                onKeyDown={event => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
                    const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
                    if (current < 0) return;
                    event.preventDefault();
                    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
                        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
                    tabs[next]?.focus();
                    tabs[next]?.click();
                }}>
                <button type="button" role="tab" aria-selected={tab === 'all'} tabIndex={tab === 'all' ? 0 : -1}
                    className={tab === 'all' ? 'is-selected' : ''} onClick={() => selectTab('all')}>All {total}</button>
                {options.filter(option => (counts[option.type] ?? 0) > 0).map(({ type, label }) =>
                    <button key={type} type="button" role="tab" aria-label={`${label} ${counts[type]}`} aria-selected={tab === type} tabIndex={tab === type ? 0 : -1}
                        className={tab === type ? 'is-selected' : ''} onClick={() => selectTab(type)}>
                        <ReactionMark type={type} size={17}/>
                        <span>{counts[type]}</span>
                    </button>)}
            </div>
            <div className="pm-post-reactions-roster" role="tabpanel" aria-label={tab === 'all' ? 'All reactions' : `${tab} reactions`}
                onScroll={event => {
                    const target = event.currentTarget;
                    if (!loading && nextCursor !== null && target.scrollTop + target.clientHeight >= target.scrollHeight - 80) {
                        void load(tab, nextCursor);
                    }
                }}>
                {users.map(user => <div key={user.id} className="pm-post-reactions-member">
                    <PostAuthorLink href={user.profile_url} name={user.name} avatar><Avatar name={user.name} size={36} src={user.avatar_url} disableDemoFallback/></PostAuthorLink>
                    <div className="pm-post-reactions-name">
                        <PostAuthorLink href={user.profile_url} name={user.name}>{user.name}</PostAuthorLink>
                    </div>
                    <ReactionMark type={user.type} size={19}/>
                </div>)}
                {loading && <p role="status" className="pm-post-reactions-feedback">Loading reactions…</p>}
                {!loading && !error && users.length === 0 && <p className="pm-post-reactions-feedback">No reactions to display.</p>}
                {error && <div className="pm-post-reactions-feedback" role="alert">{error} <button type="button" onClick={() => void load(tab, users.length ? nextCursor : null)}>Retry</button></div>}
                {!loading && !error && nextCursor !== null && <button type="button" className="pm-post-reactions-more"
                    onClick={() => void load(tab, nextCursor)}>Load more reactions</button>}
            </div>
        </DialogContent>
    </Dialog>;
}
