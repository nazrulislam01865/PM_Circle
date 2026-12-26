import { PMDropdown } from '@/components/pm/PMDropdown';
import { usePage } from '@inertiajs/react';
import { Ellipsis, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { insightLogin, insightRequest } from '@/components/trends/InsightActions';
import { applicationUrl } from '@/lib/application-url';
import { GrowthCommentFrame } from '@/components/community/growth/GrowthComment';
import { CommunityDiscussionSection } from '@/components/community/growth/CommunityDiscussionSection';
import { CommentEngagementActions } from '@/components/community/CommentEngagementActions';
import { GrowthCommentComposer } from '@/components/community/GrowthCommentComposer';
import type { CommentMention } from '@/components/community/commentMentions';
import type { ReactionType } from '@/components/home/HomeEngagement';
import { requestKey } from '@/lib/request-key';

type Comment = {
    id: number;
    body: string;
    created_at: string;
    likes_count: number;
    viewer_liked: boolean;
    viewer_reaction?: ReactionType | null;
    mentions?: CommentMention[];
    anonymous: boolean;
    mine: boolean;
    can_view_profile: boolean;
    author: { id: number; name: string; role?: string | null; avatar_path?: string | null };
    replies?: Comment[];
};
export type NewsComments = { data: Comment[]; more: boolean; count: number };
type Sort = 'relevant' | 'oldest' | 'newest';
type Task = { mode: 'options' | 'edit' | 'delete' | 'report'; comment: Comment; root: number };
type MentionInput = { id: number; start: number }[];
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
    const user = usePage<{ auth?: { user?: { is_admin?: boolean; name: string; avatar_path?: string | null } | null } }>().props.auth?.user;
    const endpoint = href + '/comments';
    const [view, setView] = useState(initial),
        [page, setPage] = useState(1),
        [sort, setSort] = useState<Sort>('relevant'),
        [busy, setBusy] = useState(false),
        [status, setStatus] = useState(''),
        [replyTo, setReplyTo] = useState<number | null>(null),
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
    const intent = useRef<{ signature: string; key: string } | null>(null);
    async function write(body: string, anonymous: boolean, key: string, root?: number, mentions?: MentionInput, replyTo?: number) {
        const res = await insightRequest<NewsComments>(endpoint, 'POST', {
            body,
            anonymous,
            request_key: key,
            parent_id: root,
            mentions,
            reply_to_id: replyTo,
        });
        if (root === undefined) { replace(res, 'newest'); }
        else {
            setView((old) => ({
                ...old,
                count: res.count,
                data: old.data.map((c) => res.data.find((n) => n.id === c.id) ?? c),
            }));
            onCount(res.count);
        }
        setReplyTo(null);
        setTask(null);
        setStatus('');
    }
    async function submitText(body: string, mentions: MentionInput, anonymous = false, root?: number, replyId?: number) {
        const signature = JSON.stringify([body, mentions, anonymous, root, replyId]);
        if (intent.current?.signature !== signature) intent.current = { signature, key: requestKey() };
        await write(body, anonymous, intent.current.key, root, mentions, replyId);
        intent.current = null;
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
        const name = c.anonymous ? 'Anonymous member' : c.author.name;
        const profile = c.can_view_profile && !c.anonymous ? applicationUrl('/members/' + c.author.id) : null;
        const menu = (
            <button
                type="button"
                className="pm-post-menu-trigger"
                aria-label="Comment options"
                onClick={() => guard(() => setTask({ comment: c, root, mode: 'options' }))}
            >
                <Ellipsis size={20} aria-hidden="true" />
            </button>
        );
        return (
            <GrowthCommentFrame
                key={c.id}
                id={'comment-' + c.id}
                authorName={name}
                authorRole={c.anonymous ? null : c.author.role}
                avatarSrc={c.anonymous ? null : c.author.avatar_path}
                authorHref={profile}
                createdAt={c.created_at}
                body={c.body}
                mentions={c.mentions}
                nested={reply}
                menu={menu}
            >
                <div className="pm-thread-actions">
                    <CommentEngagementActions
                        endpoint={endpoint + '/' + c.id + '/reactions'}
                        initial={c.viewer_reaction ?? (c.viewer_liked ? 'like' : null)}
                        total={c.likes_count}
                        canInteract={Boolean(user) && !user?.is_admin}
                        onJoin={() => guard(() => {})}
                        showReply
                        replying={replyTo === c.id}
                        onReply={() => guard(() => setReplyTo(replyTo === c.id ? null : c.id))}
                    />
                </div>
                {replyTo === c.id && user && (
                    <GrowthCommentComposer
                        compact
                        parentId={root}
                        avatarName={user.name}
                        avatarSrc={user.avatar_path}
                        canInteract
                        onJoin={insightLogin}
                        replyToName={c.anonymous ? undefined : c.author.name}
                        replyToUserId={c.anonymous ? undefined : c.author.id}
                        replyToCommentId={c.id}
                        onCancel={() => setReplyTo(null)}
                        allowMedia={false}
                        minLength={1}
                        onSubmitText={(body, mentions, anonymous) => submitText(body, mentions, anonymous, root, c.id)}
                    />
                )}
            </GrowthCommentFrame>
        );
    }
    return (
        <CommunityDiscussionSection id="report-comments" title={title} count={view.count} controls={<PMDropdown
                    id="newsroom-comments-sort"
                    className="pm-editorial-sort"
                    aria-label="Sort comments"
                    placeholder="Relevant"
                    value={sort}
                    required
                    disabled={busy}
                    onValueChange={value => void load(value as Sort)}
                    options={[
                        { value: 'relevant', label: 'Relevant' },
                        { value: 'newest', label: 'Newest' },
                        { value: 'oldest', label: 'Oldest' },
                    ]}
                />} composer={user && !user.is_admin ? (
                    <GrowthCommentComposer
                        avatarName={user.name}
                        avatarSrc={user.avatar_path}
                        canInteract
                        onJoin={insightLogin}
                        allowMedia={false}
                        minLength={1}
                        placeholder="Add a comment…"
                        onSubmitText={(body, mentions, anonymous) => submitText(body, mentions, anonymous)}
                    />
                ) : (
                    <button
                        className="btn outline"
                        type="button"
                        disabled={user?.is_admin}
                        title={user?.is_admin ? 'Use a member account to participate.' : undefined}
                        onClick={() => guard(() => {})}
                    >
                        {user ? 'Use a member account to comment' : 'Sign in to comment'}
                    </button>
                )}>
            {view.data.flatMap((c) => [row(c, c.id), ...(c.replies ?? []).map((r) => row(r, c.id, true))])}
            {!view.data.length && (
                <div className="empty">{empty}</div>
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
        </CommunityDiscussionSection>
    );
}
