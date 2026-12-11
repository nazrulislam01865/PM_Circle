import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { ContentActionMenu } from './ContentActionMenu';
import { AlertCircle, Bookmark, ImageIcon, MessageCircle, Share2, ShieldAlert } from 'lucide-react';
import { Avatar } from '@/components/pm/Avatar';
import { ReactionGlyph } from '@/components/home/HomeEngagement';
import { PostContent } from '@/components/community/PostContent';

export type PostCheckPreview = {
    id: number;
    body: string;
    image_path: string | null;
    topic: string;
    status: 'pending_check' | 'check_error' | 'restricted' | 'pending_review' | 'rejected';
    is_anonymous: boolean;
    check_reason: string | null;
    check_target: string | null;
    check_category: string | null;
    created_at: string;
};
export type PostCheckFeedData = {
    posts: PostCheckPreview[];
    restricted_count: number;
    private_count: number;
    before?: number | null;
    next_before?: number | null;
    violation_count: number;
    blocked_until: string | null;
    restriction_policy: { threshold: number; window_days: number; duration_days: number };
};

type Owner = { name: string; avatar_path?: string | null };

export function PostCheckCard({ post, owner, onRefresh }: { post: PostCheckPreview; owner: Owner; onRefresh: () => void; blockedUntil?: string | null }) {
    const restricted = post.status === 'restricted';
    const checking = post.status === 'pending_check';
    const displayName = post.is_anonymous ? 'Anonymous member' : owner.name;
    return <article className={`pm-unified-post-card pm-post-check-card ${restricted ? 'is-restricted' : ''}`}>
        <header className="pm-card-author-header"><div className="pm-author-info-wrap">
            <Avatar name={displayName} src={post.is_anonymous ? null : owner.avatar_path} size={40} />
            <div className="pm-author-meta"><strong>{displayName}<span className="pm-post-check-time"> · {Date.now() - new Date(post.created_at).getTime() < 5 * 60 * 1000 ? 'Just now' : new Date(post.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></strong>
                {restricted && <span className="pm-post-check-restricted-label"><ShieldAlert size={13}/>Restricted</span>}
            </div></div>{post.id > 0 && <ContentActionMenu endpoint={`/posts/${post.id}`} kind="post" isOwner onDeleted={onRefresh}/>}</header>
        <div className="pm-post-card-main pm-post-aligned-content">
            {restricted && post.check_target && ['text', 'both'].includes(post.check_target)
                ? <p className="pm-post-check-hidden-text">{post.check_category === 'harassment' ? '[Personal insult hidden]' : '[Restricted text hidden]'}</p>
                : <PostContent body={post.body} image={restricted ? null : post.image_path} className="pm-card-body"/>}
            {restricted && post.image_path && <div className="pm-post-check-image-hidden"><ImageIcon size={18}/> Image hidden</div>}
            {checking && <div className="pm-post-check-progress" role="status" aria-live="polite"><strong>Awaiting administrator review</strong><p>This post remains private until an administrator approves it.</p></div>}
            {restricted && <div className="pm-post-check-reason"><strong>Why it was restricted</strong><p>{post.check_reason || 'This post did not meet the community posting policy.'}</p></div>}
            {post.status === 'rejected' && <div className="pm-post-check-error" role="status"><AlertCircle size={18}/><span>This post was not approved for publication.</span></div>}
            {post.status === 'pending_review' && <div className="pm-post-check-progress" role="status"><strong>Waiting for admin review</strong><p>Your post is awaiting an administrator review before publication.</p></div>}
            {post.status === 'check_error' && <div className="pm-post-check-error" role="alert"><AlertCircle size={18}/><span>This post is private. Automated checks have been retired.</span></div>}
        </div>
        {restricted ? null
            : <footer className="pm-post-check-quiet-actions" aria-label="Engagement is available after publication"><span><ReactionGlyph type="love" size={18}/> Love</span><span><MessageCircle size={18}/> Comments</span><span><Share2 size={18}/> Share</span><span><Bookmark size={18}/> Save</span></footer>}
    </article>;
}

/** Private lists remain bounded; links work on both member feed surfaces. */
export function PrivatePostPagination({ checks, href }: { checks: PostCheckFeedData; href: string }) {
    if (!checks.before && !checks.next_before) return null;
    return <nav className="pm-pagination" aria-label="Private post pages">
        {Boolean(checks.before) && <Link className="pm-button pm-button-outline" href={applicationUrl(href)}>Newest private posts</Link>}
        {Boolean(checks.next_before) && <Link className="pm-button pm-button-outline" href={applicationUrl(`${href}&private_before=${checks.next_before}`)}>Older private posts</Link>}
    </nav>;
}
