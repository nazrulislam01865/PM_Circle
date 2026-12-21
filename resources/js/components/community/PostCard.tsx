import { applicationUrl } from '@/lib/application-url';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Link } from '@inertiajs/react';
import { PostAuthorLink, postAuthorHref, postAuthorUnavailable } from './PostAuthorLinks';
import { PostEngagementActions } from '@/components/community/PostEngagementActions';
import type { ReactionType, RequestToJoin } from '@/components/home/HomeEngagement';
import { Avatar } from '@/components/pm/Avatar';
import { PostContent } from '@/components/community/PostContent';
import { usePostSecondaryActions } from '@/components/community/usePostSecondaryActions';
import { PostActionMenu } from '@/components/community/PostActionMenu';
import { PostPoll } from '@/components/community/PostPoll';
import { communityPostByline, formatName } from './postAppearance';
import type { ReactionCounts } from '@/components/community/PostReactions';

export type PostPreview = {
    id: number;
    title?: string | null;
    body: string;
    image_path?: string | null;
    topic: string;
    tags?: string[] | null;
    claps_count?: number;
    likes_count?: number;
    reactions_count?: number;
    reaction_breakdown?: ReactionCounts;
    engagement_version?: number | null;
    viewer_reaction?: ReactionType | null;
    comments_count: number;
    published_at: string | null;
    ai_generated?: boolean; is_anonymous?: boolean; visibility?: string;
    viewer_is_author?: boolean; viewer_muted?: boolean; viewer_saved?: boolean; viewer_hidden?: boolean; viewer_vote?: number | null;
    poll_options?: { id: number; label: string; votes_count: number }[];
    author: {
        name: string;
        id?: number;
        profile_url?: string | null;
        profile?: {
            role?: string | null;
            avatar_path?: string | null;
        } | null;
    };
};

export function PostCard({
    post,
    isGuest = true,
    onJoin = () => {},
    onReactionChange,
    onCommentAdded, onSavedChange, onHiddenChange, onRemoved, onUpdated, onMuteChange, onVoteChanged, mode = 'feed', communityAppearance = false,
}: {
    post: PostPreview;
    isGuest?: boolean;
    onJoin?: RequestToJoin;
    onReactionChange?: (reaction: ReactionType | null, count: number, counts: ReactionCounts, version?: number | null) => void;
    onCommentAdded?: (count?: number) => void;
    onSavedChange?: (saved: boolean) => void;
    onHiddenChange?: (hidden: boolean) => void;
    onRemoved?: () => void;
    onUpdated?: (updated: { body: string; image_path: string | null; status?: string }) => void;
    onMuteChange?: (muted: boolean) => void;
    onVoteChanged?: (choice: number, options: NonNullable<PostPreview['poll_options']>) => void;
    mode?: 'feed' | 'detail';
    communityAppearance?: boolean;
}) {
    const useCommunityAppearance = communityAppearance && !isGuest && mode === 'feed';
    const secondary = usePostSecondaryActions({ postId: post.id, canInteract: !isGuest, onJoin, saved: Boolean(post.viewer_saved), onSavedChange });
    const formattedDate = post.published_at
        ? new Date(post.published_at).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
          })
        : '';


    const authorHref = postAuthorHref(post);
    const authorUnavailable = postAuthorUnavailable(post);
    const categoryLabel = post.topic === 'Ask the community' || post.topic === 'Questions'
        ? 'Question' : post.topic === 'Poll' ? 'Poll' : null;
    const communityFormat = formatName(post.topic);
    const showCommunityFormat = useCommunityAppearance && communityFormat !== 'Experience';

    return (
        <article className={`pm-discussion-card pm-unified-post-card${mode === 'detail' ? ' pm-post-detail-card' : ''}${useCommunityAppearance ? ' pm-community-feed-card pm-community-dashboard-card' : ''}`}>
            <header className="pm-card-author-header">
                <div className="pm-author-info-wrap">
                    <PostAuthorLink href={authorHref} name={post.author.name} avatar unavailable={authorUnavailable}><Avatar name={post.author.name} src={post.author.profile?.avatar_path} size={40} /></PostAuthorLink>
                    <div className="pm-author-meta">
                        <strong><PostAuthorLink href={authorHref} name={post.author.name} unavailable={authorUnavailable}>{post.author.name}</PostAuthorLink></strong>
                        <small>{useCommunityAppearance ? communityPostByline(post) : <>Posted {formattedDate}{categoryLabel && <> · <span className="pm-post-category-inline">{categoryLabel}</span></>}</>}</small>
                    </div>
                </div>
                {(!isGuest || !post.viewer_hidden) && <PostActionMenu post={{ id: post.id, body: post.body, image_path: post.image_path, topic: post.topic, is_anonymous: post.is_anonymous, visibility: post.visibility }} isOwner={Boolean(post.viewer_is_author)} muted={Boolean(post.viewer_muted)} hidden={Boolean(post.viewer_hidden)} authorName={post.author.name} mobileOnly={isGuest} canInteract={!isGuest} onJoin={onJoin} secondary={post.viewer_hidden ? undefined : secondary} readHref={mode === 'feed' ? `/posts/${post.id}` : undefined}
                    onRemoved={onRemoved} onUpdated={onUpdated} onMuteChange={onMuteChange} onHiddenChange={onHiddenChange} />}
            </header>

            {useCommunityAppearance && (showCommunityFormat || !!post.tags?.length) && <div className="pm-tag-pills-row pm-community-dashboard-tags">
                {showCommunityFormat && <span className="pm-tag-pill pm-community-format">{communityFormat}</span>}
                {post.tags?.map(tag => <span key={tag} className="pm-tag-pill">{tag}</span>)}
            </div>}

            <div className="pm-post-card-main pm-post-aligned-content">
                {post.title && (mode === 'detail' ? <LegacyPageHeading><h1 className="pm-card-title">{post.title}</h1></LegacyPageHeading> : <h3 className="pm-card-title">{post.viewer_hidden ? post.title : <Link href={applicationUrl(`/posts/${post.id}`)}>{post.title}</Link>}</h3>)}
                {mode === 'detail' || post.viewer_hidden ? <PostContent className="pm-card-body" body={post.body} image={post.image_path}/>
                    : <Link href={applicationUrl(`/posts/${post.id}`)} className="pm-unified-post-body-link" aria-label={`View discussion by ${post.author.name}`}><PostContent className="pm-card-body" body={post.body} image={post.image_path}/></Link>}
            </div>
            {!post.viewer_hidden && post.topic === 'Poll' && post.poll_options && <PostPoll postId={post.id} options={post.poll_options} selected={post.viewer_vote} canInteract={!isGuest} onJoin={onJoin} onVoteChanged={onVoteChanged}/>}

            {post.ai_generated && <p className="pm-ai-disclosure">AI-generated community content</p>}
            {!useCommunityAppearance && post.tags && post.tags.length > 0 && (
                <div className="pm-tag-pills-row">
                    {post.tags.map((tag) => (
                        <span key={tag} className="pm-tag-pill">
                            {tag}
                        </span>
                    ))}
                </div>
            )}

            <footer className="pm-card-action-bar">
                {post.viewer_hidden ? <span className="pm-post-hidden-hint">Hidden post · Use the post menu to unhide before interacting.</span> : <PostEngagementActions postId={post.id} initial={post.viewer_reaction}
                    total={post.reactions_count ?? post.likes_count ?? 0} breakdown={post.reaction_breakdown} version={post.engagement_version} comments={post.comments_count}
                    canInteract={!isGuest} onJoin={onJoin} onReactionChange={onReactionChange} onCommentAdded={onCommentAdded} showSave secondary={secondary} inlineComments={mode === 'feed'} />}
                {isGuest && mode === 'feed' && <Link href={applicationUrl(`/posts/${post.id}`)} className="pm-read-discussion-link">Read discussion →</Link>}
            </footer>
        </article>
    );
}
