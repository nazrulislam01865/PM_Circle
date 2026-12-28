import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import type { ReactionType, RequestToJoin } from '@/components/home/HomeEngagement';
import { PostEngagementActions } from '../PostEngagementActions';
import { useGrowthPostSecondaryActions } from '../useGrowthPostSecondaryActions';
import { applicationUrl } from '@/lib/application-url';
import type { PostPreview } from '../PostCard';
import { communityPostByline, formatName } from '../postAppearance';

/** Posts without a title are listed by their first line, without its formatting symbols. */
export function postHeading(post: Pick<PostPreview, 'title' | 'body'>): string {
    if (post.title) return post.title;
    const line = post.body.split('\n').map(value => value.replace(/\*\*|\+\+|^\s*(?:[-*]|\d+\.)\s+|\*(?=\S)|(?<=\S)\*/g, '').trim()).find(Boolean);
    return line ? Array.from(line).slice(0, 160).join('') : 'Image post';
}

/** One compact entry of the Community list. The title area opens the post; the action bar works in place. */
export function DiscussionRow({ post, needsReplyLabel, isGuest, onJoin, onReactionChange, onCommentAdded, onSavedChange }: {
    post: PostPreview & { comments_closed?: boolean };
    needsReplyLabel: string;
    isGuest: boolean;
    onJoin: RequestToJoin;
    onReactionChange: (reaction: ReactionType | null, count: number, counts: Partial<Record<ReactionType, number>>, version?: number | null) => void;
    onCommentAdded: (count?: number) => void;
    onSavedChange: (saved: boolean) => void;
}) {
    const [saved, setSaved] = useState(Boolean(post.viewer_saved));
    useEffect(() => setSaved(Boolean(post.viewer_saved)), [post.id, post.viewer_saved]);
    const secondary = useGrowthPostSecondaryActions({ publicShare: post.visibility !== 'members', postId: post.id, canInteract: !isGuest, onJoin, saved,
        onSavedChange: value => { setSaved(value); onSavedChange(value); } });
    return <article className="gc-row">
        <Avatar name={post.author.name} src={post.author.profile?.avatar_path} disableDemoFallback/>
        <div className="gc-row-main">
            <h3><Link href={applicationUrl(`/posts/${post.id}`)}>{postHeading(post)}</Link></h3>
            <p className="small">{[post.author.name, communityPostByline(post)].filter(Boolean).join(' · ')}</p>
            <div className="chiprow">
                <span className="tag">{formatName(post.topic)}</span>
                {post.tags?.map(tag => <span key={tag} className="tag ink">{tag}</span>)}
                {post.comments_count === 0 && !post.comments_closed && post.visibility !== 'only_me' && <span className="tag green">{needsReplyLabel}</span>}
            </div>
        </div>
        <div className="gc-row-actions">
            <PostEngagementActions postId={post.id} initial={post.viewer_reaction} total={post.reactions_count ?? post.likes_count ?? 0}
                version={post.engagement_version} breakdown={post.reaction_breakdown} comments={post.comments_count}
                canInteract={!isGuest} onJoin={onJoin} showSave secondary={secondary} shareable={post.visibility !== 'only_me'}
                inlineComments={!post.comments_closed} onReactionChange={onReactionChange} onCommentAdded={onCommentAdded}/>
        </div>
    </article>;
}
