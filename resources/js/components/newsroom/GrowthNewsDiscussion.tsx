import { Link, usePage } from '@inertiajs/react';
import { MessageCircle, ThumbsUp, UserRound, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { insightLogin, insightRequest } from '@/components/trends/InsightActions';
import { applicationUrl } from '@/lib/application-url';
import { requestKey } from '@/lib/request-key';

type Comment = {
    id: number;
    body: string;
    created_at: string;
    likes_count: number;
    viewer_liked: boolean;
    anonymous: boolean;
    mine: boolean;
    can_view_profile: boolean;
    author: { id: number; name: string; role?: string | null; avatar_path?: string | null };
    replies?: Comment[];
};
export type NewsComments = { data: Comment[]; more: boolean; count: number };
type Sort = 'relevant' | 'oldest' | 'newest';
type Task = { mode: 'reply' | 'options' | 'edit' | 'delete' | 'report'; comment: Comment; root: number };
const textError = (e: unknown) => (e instanceof Error ? e.message : 'Unable to complete this action.');
function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
    const el = useRef<HTMLDialogElement>(null);
    const id = useId();
    useEffect(() => {
        const node = el.current;
        if (!node?.open) node?.showModal();
        return () => {
            if (node?.open) node.close();
        };
    }, []);
    return (
        <dialog
            ref={el}
            className="growth-dialog modal"
            aria-labelledby={id}
            onCancel={(e) => {
                e.preventDefault();
                close();
            }}
        >
            <div className="between">
                <h3 id={id}>{title}</h3>
                <button type="button" className="icon" aria-label="Close" onClick={close}>
                    <X className="ico" />
                </button>
            </div>
            <div className="growth-dialog-body">{children}</div>
        </dialog>
    );
}
function Composer({
    mode = 'new',
    initial = '',
    save,
}: {
    mode?: 'new' | 'reply' | 'edit' | 'report';
    initial?: string;
    save: (body: string, anonymous: boolean, key: string) => Promise<void>;
}) {
    const [body, setBody] = useState(initial),
        [anonymous, setAnonymous] = useState(false),
        [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    const intent = useRef<{ signature: string; key: string } | null>(null);
    async function post(e: FormEvent) {
        e.preventDefault();
        if (busy || !body.trim()) return;
        setBusy(true);
        setError('');
        const sig = JSON.stringify([body.trim(), anonymous]);
        if (intent.current?.signature !== sig) intent.current = { signature: sig, key: requestKey() };
        try {
            await save(body.trim(), anonymous, intent.current.key);
        } catch (e) {
            setError(textError(e));
        } finally {
            setBusy(false);
        }
    }
    const label =
        mode === 'report'
            ? 'Reason for reporting'
            : mode === 'reply'
              ? 'Write a reply…'
              : mode === 'edit'
                ? 'Edit your comment'
                : 'Add a thoughtful comment…';
    return (
        <form className="stack" onSubmit={post}>
            <textarea
                autoFocus
                aria-label={label}
                rows={3}
                maxLength={mode === 'report' ? 500 : 2000}
                required
                placeholder={label}
                value={body}
                onChange={(e) => setBody(e.target.value)}
            />
            <div className="between">
                {(mode === 'new' || mode === 'reply') && (
                    <label className="check">
                        <input
                            type="checkbox"
                            checked={anonymous}
                            onChange={(e) => setAnonymous(e.target.checked)}
                        />{' '}
                        Comment anonymously
                    </label>
                )}
                <button className="btn" disabled={busy || !body.trim()}>
                    {mode === 'reply'
                        ? 'Reply'
                        : mode === 'edit'
                          ? 'Save changes'
                          : mode === 'report'
                            ? 'Submit report'
                            : 'Post comment'}
                </button>
            </div>
            {error && <p role="alert">{error}</p>}
        </form>
    );
}

export function GrowthNewsDiscussion({
    title, empty,
    href,
    initial,
    onCount,
}: {
    href: string;
    title: string; empty: string;
    initial: NewsComments;
    onCount: (n: number) => void;
}) {
    const user = usePage<{ auth?: { user?: { is_admin?: boolean } | null } }>().props.auth?.user;
    const endpoint = href + '/comments';
    const [view, setView] = useState(initial),
        [page, setPage] = useState(1),
        [sort, setSort] = useState<Sort>('relevant'),
        [busy, setBusy] = useState(false),
        [status, setStatus] = useState(''),
        [composing, setComposing] = useState(false),
        [task, setTask] = useState<Task | null>(null);
    const guard = (fn: () => void) => {
        if (!user) return insightLogin();
        if (user.is_admin) {
            setStatus('Use a member account to participate.');
            return;
        }
        fn();
    };
    const replace = (result: NewsComments, nextSort: Sort) => {
        setView(result);
        onCount(result.count);
        setSort(nextSort);
        setPage(1);
    };
    async function load(nextSort: Sort, append = false) {
        if (busy) return;
        setBusy(true);
        setStatus('');
        try {
            const n = append ? page + 1 : 1;
            const res = await insightRequest<NewsComments>(endpoint + '?sort=' + nextSort + '&page=' + n);
            if (append) {
                setView((v) => ({
                    ...res,
                    data: [...new Map([...v.data, ...res.data].map((c) => [c.id, c])).values()],
                }));
                setPage(n);
                onCount(res.count);
            } else replace(res, nextSort);
        } catch (e) {
            setStatus(textError(e));
        } finally {
            setBusy(false);
        }
    }
    async function write(body: string, anonymous: boolean, key: string, root?: number) {
        const res = await insightRequest<NewsComments>(endpoint, 'POST', {
            body,
            anonymous,
            request_key: key,
            parent_id: root,
        });
        if (root === undefined) replace(res, 'newest');
        else {
            setView((old) => ({
                ...old,
                count: res.count,
                data: old.data.map((c) => res.data.find((n) => n.id === c.id) ?? c),
            }));
            onCount(res.count);
        }
        setComposing(false);
        setTask(null);
        setStatus('');
    }
    const updateOne = (c: Comment, id: number, data: { count: number; liked: boolean }): Comment =>
        c.id === id
            ? { ...c, likes_count: data.count, viewer_liked: data.liked }
            : { ...c, replies: c.replies?.map((r) => updateOne(r, id, data)) };
    async function helpful(c: Comment) {
        if (busy) return;
        setBusy(true);
        setStatus('');
        try {
            const data = await insightRequest<{ count: number; liked: boolean }>(
                endpoint + '/' + c.id + '/like',
                c.viewer_liked ? 'DELETE' : 'POST',
            );
            setView((v) => ({ ...v, data: v.data.map((x) => updateOne(x, c.id, data)) }));
        } catch (e) {
            setStatus(textError(e));
        } finally {
            setBusy(false);
        }
    }
    async function remove(c: Comment) {
        if (busy) return;
        setBusy(true);
        try {
            replace(await insightRequest<NewsComments>(endpoint + '/' + c.id, 'DELETE'), 'relevant');
            setTask(null);
            setStatus('Comment deleted.');
        } catch (e) {
            setStatus(textError(e));
        } finally {
            setBusy(false);
        }
    }
    function row(c: Comment, root: number, reply = false): ReactNode {
        const photo =
            c.author.avatar_path && !c.anonymous ? (
                <img src={applicationUrl(c.author.avatar_path)} alt="" loading="lazy" />
            ) : c.anonymous ? (
                <UserRound className="ico" />
            ) : (
                c.author.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join('')
            );
        const profile = c.can_view_profile && !c.anonymous ? applicationUrl('/members/' + c.author.id) : null;
        const name = profile ? <Link href={profile}>{c.author.name}</Link> : c.author.name;
        return (
            <div key={c.id} className={'comment' + (reply ? ' reply' : '')}>
                <div className="between">
                    <div className="author row">
                        <span className="avatar">{photo}</span>
                        <div>
                            <strong>{name}</strong>
                            <div className="small">
                                {c.anonymous ? 'Identity hidden' : c.author.role}
                                {(c.anonymous || c.author.role) && ' · '}
                                <time dateTime={c.created_at}>
                                    {new Date(c.created_at).toLocaleDateString(undefined, {
                                        month: 'short',
                                        day: 'numeric',
                                        year: 'numeric',
                                    })}
                                </time>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="icon"
                        aria-label="Comment options"
                        onClick={() => guard(() => setTask({ comment: c, root, mode: 'options' }))}
                    >
                        ···
                    </button>
                </div>
                <p className="body">{c.body}</p>
                <div className="postactions growth-news-comment-actions">
                    <button
                        type="button"
                        disabled={busy}
                        aria-pressed={c.viewer_liked}
                        className={c.viewer_liked ? 'on' : ''}
                        onClick={() => guard(() => void helpful(c))}
                    >
                        <ThumbsUp className="ico" /> Helpful {c.likes_count}
                    </button>
                    {!reply && (
                        <button
                            type="button"
                            onClick={() => guard(() => setTask({ comment: c, root, mode: 'reply' }))}
                        >
                            Reply
                        </button>
                    )}
                </div>
            </div>
        );
    }
    return (
        <section id="report-comments" aria-label={title}>
            <div className="between">
                <h2>
                    {title} <small>({view.count})</small>
                </h2>
                <select
                    aria-label="Sort comments"
                    value={sort}
                    disabled={busy}
                    onChange={(e) => void load(e.target.value as Sort)}
                >
                    <option value="relevant">Relevant</option>
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                </select>
            </div>
            <div className="growth-news-composer">
                {composing ? (
                    <Composer save={write} />
                ) : (
                    <button
                        className="btn outline"
                        type="button"
                        disabled={user?.is_admin}
                        title={user?.is_admin ? 'Use a member account to participate.' : undefined}
                        onClick={() => guard(() => setComposing(true))}
                    >
                        {user ? 'Write a comment' : 'Sign in to comment'}
                    </button>
                )}
            </div>
            {view.data.flatMap((c) => [row(c, c.id), ...(c.replies ?? []).map((r) => row(r, c.id, true))])}
            {!view.data.length && (
                <div className="empty">
                    <MessageCircle className="ico" />
                    <p>{empty}</p>
                </div>
            )}
            {view.more && (
                <button
                    type="button"
                    className="btn outline"
                    disabled={busy}
                    onClick={() => void load(sort, true)}
                >
                    Load more comments
                </button>
            )}
            {status && <p role="status">{status}</p>}
            {task && (
                <Modal
                    title={
                        {
                            options: 'Comment options',
                            reply: 'Reply',
                            edit: 'Edit comment',
                            delete: 'Delete comment',
                            report: 'Report comment',
                        }[task.mode]
                    }
                    close={() => !busy && setTask(null)}
                >
                    {task.mode === 'options' ? (
                        <div className="stack">
                            {task.comment.mine ? (
                                <>
                                    <button
                                        type="button"
                                        className="btn outline"
                                        onClick={() => setTask({ ...task, mode: 'edit' })}
                                    >
                                        Edit comment
                                    </button>
                                    <button
                                        type="button"
                                        className="btn outline"
                                        onClick={() => setTask({ ...task, mode: 'delete' })}
                                    >
                                        Delete comment
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    className="btn outline"
                                    onClick={() => setTask({ ...task, mode: 'report' })}
                                >
                                    Report comment
                                </button>
                            )}
                        </div>
                    ) : task.mode === 'delete' ? (
                        <div className="stack">
                            <p>
                                Delete this comment{task.comment.replies?.length ? ' and its replies' : ''}?
                            </p>
                            <button
                                className="btn"
                                type="button"
                                disabled={busy}
                                onClick={() => void remove(task.comment)}
                            >
                                Delete comment
                            </button>
                        </div>
                    ) : task.mode === 'reply' ? (
                        <Composer mode="reply" save={(b, a, k) => write(b, a, k, task.root)} />
                    ) : task.mode === 'edit' ? (
                        <Composer
                            mode="edit"
                            initial={task.comment.body}
                            save={async (body) => {
                                replace(
                                    await insightRequest<NewsComments>(
                                        endpoint + '/' + task.comment.id,
                                        'PATCH',
                                        { body },
                                    ),
                                    'relevant',
                                );
                                setTask(null);
                                setStatus('Comment updated.');
                            }}
                        />
                    ) : (
                        <Composer
                            mode="report"
                            save={async (reason) => {
                                await insightRequest(endpoint + '/' + task.comment.id + '/report', 'POST', {
                                    reason,
                                });
                                setTask(null);
                                setStatus('Report submitted.');
                            }}
                        />
                    )}
                </Modal>
            )}
        </section>
    );
}
