import type { ReactNode } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import { PostAuthorLink } from './PostAuthorLinks';
import { CommentMentionText } from './CommentMentionText';
import type { CommentMention } from './commentMentions';

function relativeTime(created: string) {
    const timestamp = Date.parse(created);
    if (!Number.isFinite(timestamp)) return '';
    const minutes = Math.max(1, Math.floor((Date.now() - timestamp) / 60000));
    if (minutes < 60) return `${minutes}m`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
    return `${Math.floor(minutes / 1440)}d`;
}

export function CommentThreadHeading({ count, id }: { count: number; id?: string }) {
    return <div className="pm-post-comments-heading"><h2 id={id}>Comments ({count})</h2></div>;
}

/** Shared presentation only. The caller supplies its own authorized actions and persistence. */
export function CommentThreadEntry({ id, authorName, authorRole, avatarSrc, authorHref, createdAt, body, mentions, nested = false, tombstone = false, authorBadge = false, menu, children, branch }: {
    id?: string;
    authorName: string;
    authorRole?: string | null;
    avatarSrc?: string | null;
    authorHref?: string | null;
    createdAt: string;
    body: string;
    mentions?: CommentMention[] | null;
    nested?: boolean;
    tombstone?: boolean;
    authorBadge?: boolean;
    menu?: ReactNode;
    children?: ReactNode;
    branch?: ReactNode;
}) {
    const elapsed = relativeTime(createdAt);
    return <div id={id} className={nested ? 'pm-thread-reply' : 'pm-thread-comment'}>
        {!tombstone && <div className="pm-thread-portrait"><PostAuthorLink href={authorHref} name={authorName} avatar><Avatar name={authorName} src={avatarSrc} size={nested ? 32 : 38}/></PostAuthorLink></div>}
        <div className="pm-thread-body">
            {tombstone ? <p>Comment deleted</p> : <>
                <div className="pm-thread-author"><strong><PostAuthorLink href={authorHref} name={authorName}>{authorName}</PostAuthorLink></strong>{authorRole && <span className="pm-thread-author-role">· {authorRole}</span>}{authorBadge && <span className="pm-author-chip">Author</span>}{elapsed && <span>· <time dateTime={createdAt} title={createdAt}>{elapsed}</time></span>}{menu}</div>
                {body && <p><CommentMentionText body={body} mentions={mentions}/></p>}
                {children}
            </>}
            {branch}
        </div>
    </div>;
}
