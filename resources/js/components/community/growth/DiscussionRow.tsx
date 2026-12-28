import { Link } from '@inertiajs/react';
import { MessageCircle, ThumbsUp } from 'lucide-react';
import { Avatar } from '@/components/pm/Avatar';
import { applicationUrl } from '@/lib/application-url';
import type { PostPreview } from '../PostCard';
import { communityPostByline, formatName } from '../postAppearance';

/** Posts without a title are listed by their first line, without its formatting symbols. */
export function postHeading(post: Pick<PostPreview, 'title' | 'body'>): string {
    if (post.title) return post.title;
    const line = post.body.split('\n').map(value => value.replace(/\*\*|\+\+|^\s*(?:[-*]|\d+\.)\s+|\*(?=\S)|(?<=\S)\*/g, '').trim()).find(Boolean);
    return line ? Array.from(line).slice(0, 160).join('') : 'Image post';
}

/** One compact line of the Community list. The whole row opens the post. */
export function DiscussionRow({ post, needsReplyLabel }: { post: PostPreview; needsReplyLabel: string }) {
    const reactions = post.reactions_count ?? 0;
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
        <div className="gc-row-counts">
            <span title="Comments"><MessageCircle aria-hidden="true"/>{post.comments_count}<span className="sr-only"> comments</span></span>
            <span title="Reactions"><ThumbsUp aria-hidden="true"/>{reactions}<span className="sr-only"> reactions</span></span>
        </div>
    </article>;
}
