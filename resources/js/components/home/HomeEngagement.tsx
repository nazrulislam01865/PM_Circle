import { openShare } from '@/components/pm/SocialShareDialog';
import { applicationUrl } from '@/lib/application-url';
import { Link, router, usePage } from '@inertiajs/react';
import { Angry, CircleAlert, Frown, HandHeart, Heart, Laugh, MessageCircle, Share2, Smile, ThumbsUp } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { trd } from '@/lib/i18n';
import { ClapIcon } from '@/components/community/ClapIcon';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export type ReactionType = 'like' | 'love' | 'care' | 'haha' | 'wow' | 'sad' | 'angry' | (string & {});
export type RequestToJoin = (action: string) => void;

export type ReactionOption = { type: ReactionType; label: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; active: boolean };

export const reactionOptions: ReactionOption[] = [
    { type: 'like', active: true, label: 'Like', Icon: ThumbsUp },
    { type: 'love', active: true, label: 'Love', Icon: Heart },
    { type: 'care', active: true, label: 'Care', Icon: HandHeart },
    { type: 'haha', active: true, label: 'Haha', Icon: Laugh },
    { type: 'wow', active: true, label: 'Wow', Icon: CircleAlert },
    { type: 'sad', active: true, label: 'Sad', Icon: Frown },
    { type: 'angry', active: true, label: 'Angry', Icon: Angry },
];

const clapOption: ReactionOption = { type: 'clap', active: true, label: 'Clap', Icon: ClapIcon };

export type ReactionDefinition = { type: ReactionType; label: string; builtin: boolean; active: boolean; url: string | null };

/** One cached server catalog drives every post, comment, and scenario picker. */
export function useReactionOptions(includeInactive = false): ReactionOption[] {
    const page = usePage();
    const definitions = page.props.reactionDefinitions as ReactionDefinition[] | undefined;
    const options: ReactionOption[] = !definitions?.length ? reactionOptions : definitions.filter(item => includeInactive || item.active).map(item => ({
        type: item.type, label: item.label, active: item.active,
        Icon: item.type === 'clap' ? ClapIcon : reactionOptions.find(defaultOption => defaultOption.type === item.type)?.Icon ?? Smile,
    }));
    // Posts always accept Clap, so lists and summaries must be able to show it.
    return includeInactive && !options.some(item => item.type === 'clap') ? [...options, clapOption] : options;
}

/** Admin-uploaded image when available; original Lucide icon is the permanent fallback. */
export function ReactionGlyph({ type, size = 20, urlOverride, prototypeLikeIcon = false }: {
    type: ReactionType;
    size?: number;
    urlOverride?: string | null;
    prototypeLikeIcon?: boolean;
}) {
    const page = usePage();
    const icons = page.props.reactionIcons as Partial<Record<ReactionType, string>> | undefined;
    const url = urlOverride === undefined ? icons?.[type] : urlOverride;
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const option = reactionOptions.find(item => item.type === type);
    const Icon = prototypeLikeIcon && type === 'like' ? Heart : type === 'clap' ? ClapIcon : option?.Icon ?? Smile;

    return url && failedUrl !== url
        ? <img src={applicationUrl(url)} width={size} height={size} className="pm-reaction-image" alt="" draggable={false}
            decoding="async" onError={() => setFailedUrl(url)} aria-hidden="true" />
        : <Icon size={size} aria-hidden={true}/>;
}

export function JoinCommunityDialog({ action, onClose, hasAccount }: {
    action: string | null; onClose: () => void; hasAccount: boolean;
}) {
    const label = action ?? 'interact';
    return <Dialog open={action !== null} onOpenChange={open => { if (!open) onClose(); }}>
        <DialogContent className="pm-home-join-dialog" aria-describedby="pm-join-dialog-description">
            <DialogHeader>
                <DialogTitle>{hasAccount ? 'Finish joining PMwaypoint' : 'Join the PMwaypoint community'}</DialogTitle>
                <DialogDescription id="pm-join-dialog-description">
                    {hasAccount
                        ? `Complete your account setup to ${label} and connect with other project professionals.`
                        : `To ${label}, join our professional community. It's free to get started.`}
                </DialogDescription>
            </DialogHeader>
            <div className="pm-home-join-dialog-actions">
                <Link href={applicationUrl(hasAccount ? '/dashboard' : '/register')} className="pm-button">{hasAccount ? 'Complete setup' : 'Join the community'}</Link>
                {!hasAccount && <Link href={applicationUrl("/login")} className="pm-button pm-button-outline">Log in</Link>}
            </div>
        </DialogContent>
    </Dialog>;
}

export function ReactionPicker({ postCounts, endpoint, initial, total, version, canInteract, onJoin, label = 'post', onChanged, showCount = true, showZeroCount = false, buttonLabel, prototypeIcon = false, afterLike }: {
    postCounts?: Partial<Record<ReactionType, number>>;
    endpoint: string; initial?: ReactionType | null; total?: number; version?: number | null;
    canInteract: boolean; onJoin: RequestToJoin; label?: string;
    onChanged?: (reaction: ReactionType | null, count: number, breakdown?: Record<string, number>, version?: number | null) => void;
    showCount?: boolean; showZeroCount?: boolean; buttonLabel?: string; prototypeIcon?: boolean; afterLike?: ReactNode;
}) {
    const [active, setActive] = useState<ReactionType | null>(initial ?? null);
    const [count, setCount] = useState(total ?? 0);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const catalog = useReactionOptions();
    const allOptions = useReactionOptions(true);
    const clapEnabled = usePage().props.growthClapEnabled ?? allOptions.find(option => option.type === 'clap')?.active ?? true;
    // Clap is one of the reactions: it sits right after Like in the same bar, wherever the server accepts it.
    const acceptsClap = Boolean(postCounts) || /^\/(posts|content-reactions)\//.test(endpoint);
    const options = [...catalog.filter(item => item.type !== 'clap'), ...(acceptsClap && clapEnabled ? [catalog.find(item => item.type === 'clap') ?? clapOption] : [])]
        .sort((a, b) => Number(b.type === 'like') - Number(a.type === 'like') || Number(b.type === 'clap') - Number(a.type === 'clap'));
    const root = useRef<HTMLDivElement>(null);
    const main = useRef<HTMLButtonElement>(null);
    const palette = useRef<HTMLDivElement>(null);
    const [hovering, setHovering] = useState(false);
    const timer = useRef(0);
    const shown = open || hovering;
    const later = (next: boolean, delay: number) => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setHovering(next), delay);
    };
    const dismiss = () => { window.clearTimeout(timer.current); setHovering(false); setOpen(false); };
    useEffect(() => () => window.clearTimeout(timer.current), []);
    // The bar lives in the browser's top layer, so no card or list can clip it.
    useEffect(() => {
        const bar = palette.current, button = main.current;
        if (!bar || !button || !bar.showPopover) return;
        if (!shown) { if (bar.matches(':popover-open')) bar.hidePopover(); return; }
        if (!bar.matches(':popover-open')) bar.showPopover();
        const place = () => {
            const anchor = button.getBoundingClientRect();
            const above = anchor.top - bar.offsetHeight - 8;
            bar.style.left = `${Math.max(8, Math.min(anchor.left, document.documentElement.clientWidth - bar.offsetWidth - 8))}px`;
            bar.style.top = `${above >= 8 ? above : anchor.bottom + 8}px`;
        };
        place();
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
    }, [shown, options.length]);
    const touch = useRef(false);

    const confirmed = useRef({ reaction: initial ?? null, count: total ?? 0, version: version ?? null });
    const desired = useRef<ReactionType | null>(initial ?? null);
    const running = useRef(false);
    const sequence = useRef(0);
    const changed = useRef(onChanged);
    changed.current = onChanged;
    const alive = useRef(true);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    useEffect(() => {
        const currentVersion = confirmed.current.version;
        if (version != null && currentVersion != null && version < currentVersion) return;
        if (running.current && (version == null || (currentVersion != null && version <= currentVersion))) return;
        confirmed.current = { reaction: initial ?? null, count: total ?? 0, version: version ?? null };
        if (!running.current) {
            desired.current = initial ?? null;
            setActive(initial ?? null); setCount(total ?? 0);
        } else {
            setCount(Math.max(0, (total ?? 0) + Number(desired.current !== null) - Number(initial != null)));
        }
    }, [initial, total, endpoint, version]);
    useEffect(() => {
        if (!shown) return;
        const closeOutside = (event: PointerEvent) => {
            if (root.current && !root.current.contains(event.target as Node)) dismiss();
        };
        document.addEventListener('pointerdown', closeOutside);
        return () => document.removeEventListener('pointerdown', closeOutside);
    }, [shown]);

    const renderIntent = () => {
        const base = confirmed.current;
        if (!alive.current) return;
        setActive(desired.current);
        setCount(Math.max(0, base.count + Number(desired.current !== null) - Number(base.reaction !== null)));
    };
    const react = async (type: ReactionType) => {
        dismiss();
        if (!canInteract) { onJoin(`react to this ${label}`); return; }
        desired.current = desired.current === type ? null : type;
        sequence.current++;
        renderIntent();
        setError('');
        if (running.current) return;
        running.current = true;
        setBusy(true);
        try {
            // One request per target; clicks received while it is running coalesce to the last intent.
            while (alive.current) {
                const intent = desired.current;
                const localSeq = sequence.current;
                const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
                const send = () => fetch(applicationUrl(endpoint), {
                    method: intent === null ? 'DELETE' : 'POST', credentials: 'same-origin',
                    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, 'X-Requested-With': 'XMLHttpRequest' },
                    ...(intent === null ? {} : { body: JSON.stringify({ type: intent }) }),
                });
                try {
                    // A network failure is ambiguous. Retry the same desired state, never a toggle.
                    const response = await send().catch(() => send());
                    if (!response.ok) {
                        const message = response.status === 401 || response.status === 419 ? 'Session expired. Refresh and sign in again.'
                            : response.status === 403 ? 'Your account cannot react to this content.'
                            : response.status === 404 ? 'This content is no longer available for reactions.'
                            : response.status === 422 ? 'This reaction is no longer available. Refresh and try again.'
                            : response.status === 429 ? 'Too many reactions. Please try again shortly.'
                            : 'Unable to save your reaction. Please try again.';
                        throw new Error(message);
                    }
                    const result: { reaction: ReactionType | null; count: number; breakdown?: Record<string, number>; version?: number | null } | null = await response.json().catch(() => null);
                    if (!result || (result.reaction !== null && typeof result.reaction !== 'string') || !Number.isInteger(result.count) || result.count < 0) {
                        throw new Error('Unable to confirm your reaction. Refresh and try again.');
                    }
                    if (!alive.current) return;
                    if (result.version == null || confirmed.current.version == null || result.version >= confirmed.current.version) {
                        confirmed.current = { reaction: result.reaction, count: result.count, version: result.version ?? null };
                        changed.current?.(result.reaction, result.count, result.breakdown, result.version);
                    }
                    if (localSeq === sequence.current) {
                        desired.current = confirmed.current.reaction;
                        renderIntent(); break;
                    }
                    renderIntent();
                    if (desired.current === confirmed.current.reaction) break;
                } catch (reason) {
                    if (!alive.current) return;
                    if (localSeq === sequence.current) {
                        desired.current = confirmed.current.reaction;
                        renderIntent();
                        setError(reason instanceof Error ? reason.message : 'Unable to save your reaction.');
                        break;
                    }
                    // A newer intent supersedes the failed one; send it even if it equals the last confirmation.
                    renderIntent();
                }
            }
        } finally { running.current = false; if (alive.current) setBusy(false); }
    };
    const chosen = allOptions.find(reaction => reaction.type === active);
    const reactionTotal = Object.values(postCounts ?? {}).reduce<number>((sum, value) => sum + (value ?? 0), 0);
    const selectedType = active ?? 'like';
    const archivedSelection = active !== null && !options.some(option => option.type === active);
    return <div data-feed-pin={busy || shown || undefined} className="pm-home-reaction-root" ref={root} data-open={shown ? 'true' : 'false'}
        onPointerLeave={event => { if (event.pointerType === 'mouse') later(false, 280); }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHovering(false); }}
        onKeyDown={event => { if (event.key === 'Escape' && shown) { event.stopPropagation(); main.current?.focus(); dismiss(); } }}>
        <button ref={main} type="button" className={`pm-home-action pm-home-reaction-main${active ? ` is-${active}` : ''}`}
            aria-busy={busy} aria-label={chosen ? `${chosen.label} reaction. Select to remove or choose a different reaction` : `Like this ${label}`}
            aria-pressed={Boolean(active)} aria-haspopup="true" aria-expanded={shown}
            onPointerEnter={event => { if (event.pointerType === 'mouse') later(true, shown ? 0 : 220); }}
            onFocus={event => { if (event.currentTarget.matches(':focus-visible')) later(true, 0); }}
            onPointerDown={event => { touch.current = event.pointerType === 'touch'; }}
            onClick={() => { if (touch.current) { setOpen(value => !value); touch.current = false; } else void react(desired.current ?? 'like'); }}>
            <ReactionGlyph type={selectedType} size={19} prototypeLikeIcon={prototypeIcon && !active}/>
            <span className="pm-home-reaction-label">{buttonLabel && (!chosen || active === 'like') ? buttonLabel : chosen?.label ?? 'Like'}</span>
            {postCounts && showCount && (reactionTotal > 0 || showZeroCount) && <span className="pm-home-reaction-count">{reactionTotal}</span>}
            {!postCounts && showCount && (count > 0 || showZeroCount) && <span className="pm-home-reaction-count">{count}</span>}
        </button>
        {afterLike}
        <div ref={palette} popover="manual" className="pm-home-reaction-options pm-reaction-flyout" role="group" aria-label={`Choose reaction to ${label}`}
            onPointerEnter={() => window.clearTimeout(timer.current)}>
            {options.map(({ type, label: name }) => <button key={type} type="button"
                data-label={trd(name)} className={`pm-home-reaction-choice is-${type}`}
                aria-label={`${name} reaction`} aria-pressed={active === type}
                onClick={() => { void react(type); }}><ReactionGlyph type={type} size={23}/></button>)}
            {archivedSelection && <button type="button" className="pm-home-reaction-remove-archived"
                onClick={() => { if (active) void react(active); }}>Remove previous reaction</button>}
        </div>
        {error && <span className="pm-home-reaction-error" role="alert">{error}</span>}
    </div>;
}

export function HomeCommentAction({ label, count, href, canInteract, onJoin }: {
    label: string; count?: number; href: string; canInteract: boolean; onJoin: RequestToJoin;
}) {
    return <button type="button" className="pm-home-action" aria-label={!label ? count+' comments' : undefined} onClick={() => {
        if (!canInteract) onJoin(label.toLowerCase().includes('reply') ? 'reply to a discussion' : 'comment on a discussion');
        else if (new URL(applicationUrl(href), window.location.origin).pathname === window.location.pathname && href.includes('#')) {
            const panel = document.getElementById('post-comments');
            panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            panel?.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
        } else router.visit(applicationUrl(href));
    }}><MessageCircle size={19} aria-hidden="true"/>{count === undefined ? label : label ? `${count} ${label}` : count}</button>;
}

/** Every share control opens the same choice of platforms. A public link needs no account. */
export function useHomeShare({ href, title = 'PMwaypoint' }: {
    href: string; title?: string; canInteract: boolean; onJoin: RequestToJoin;
}) {
    return { share: () => openShare(href, title), copied: false, error: '' };
}

export function HomeShareAction(props: { href: string; title?: string; canInteract: boolean; onJoin: RequestToJoin }) {
    const { share } = useHomeShare(props);
    return <span className="pm-home-share-wrap"><button type="button" className="pm-home-action" onClick={share}>
        <Share2 size={19} aria-hidden="true"/>Share
    </button></span>;
}
