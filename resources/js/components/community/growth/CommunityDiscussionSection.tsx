import type { ReactNode } from 'react';
import '../../../../css/pm-growth-discussion.css';

/**
 * The same semantic card, heading and composer slot on a post, a Newsroom story
 * and a Daily Challenge. Data, capabilities, moderation and writes stay with
 * the owning feature. In particular, a challenge answer is not a post comment.
 */
export function CommunityDiscussionSection({ id, title, count, controls, composer, children }: {
    id: string;
    title: string;
    count?: ReactNode;
    controls?: ReactNode;
    composer?: ReactNode;
    children: ReactNode;
}) {
    return <section className="card gc-comments" id={id} aria-labelledby={id + '-heading'}>
        <div className="between">
            <h2 id={id + '-heading'}>{title}{count !== undefined && <> <small>({count})</small></>}</h2>
            {controls}
        </div>
        {composer != null && <div className="gc-comment-box">{composer}</div>}
        {children}
    </section>;
}
