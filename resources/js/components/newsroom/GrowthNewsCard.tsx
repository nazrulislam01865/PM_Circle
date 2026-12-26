import { readerTopic } from '@/lib/public-editorial-label';
import { Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Bookmark, Newspaper } from 'lucide-react';
import { useInsightBookmark } from '@/components/trends/InsightActions';
import { applicationUrl } from '@/lib/application-url';

export type NewsStory = {
    slug: string;
    title: string;
    summary: string;
    kind: string;
    category: string;
    geography: string | null;
    published_at: string;
    cover: string | null;
    hero_alt: string;
    tags: string[];
    readMinutes: number;
    saved: boolean;
};
const clock = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Dhaka' });
export function shortDate(value: string, full = false) {
    const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : value.replace(' ', 'T') + 'Z';
    const time = new Date(iso);
    return Number.isNaN(time.getTime())
        ? ''
        : full
          ? time.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                timeZone: 'Asia/Dhaka',
            })
          : clock.format(time);
}
export const storyPath = (slug: string) => '/newsroom/' + encodeURIComponent(slug);
export function StoryArt({
    story,
    index = 0,
}: {
    story: Pick<NewsStory, 'category' | 'cover' | 'hero_alt'> & Partial<Pick<NewsStory, 'tags'>>;
    index?: number;
}) {
    const [failed, setFailed] = useState<string | null>(null);
    const illustration = story.cover?.includes('/images/growth/newsroom/');
    // The bundled fallback is also available as an image for legacy previews;
    // here the same artwork is responsive and carries the story's actual topic.
    return (
        <div className={'art m' + (index % 5)}>
            {story.cover && !illustration && story.cover !== failed ? (
                <img
                    onError={() => setFailed(story.cover)}
                    src={applicationUrl(story.cover)}
                    alt={story.hero_alt || ''}
                    loading="lazy"
                    className="growth-news-cover"
                />
            ) : (
                <span>
                    <Newspaper className="ico" aria-hidden="true" />
                    {readerTopic(story.category, story.tags) ?? 'Newsroom'}
                </span>
            )}
        </div>
    );
}
export function BookmarkButton({
    bookmark,
    title,
}: {
    bookmark: ReturnType<typeof useInsightBookmark>;
    title: string;
}) {
    const isAdmin = usePage<{ auth?: { user?: { is_admin?: boolean } } }>().props.auth?.user?.is_admin;
    return (
        <button
            type="button"
            disabled={bookmark.busy || isAdmin}
            title={isAdmin ? 'Saving requires a member account' : undefined}
            className={'icon' + (bookmark.saved ? ' on' : '')}
            aria-pressed={bookmark.saved}
            aria-label={(bookmark.saved ? 'Unsave ' : 'Save ') + title}
            onClick={bookmark.toggle}
        >
            <Bookmark className="ico" aria-hidden="true" fill={bookmark.saved ? 'currentColor' : 'none'} />
        </button>
    );
}
export function GrowthNewsCard({
    story,
    compact = false,
    index = 0,
    onSaved,
}: {
    story: NewsStory;
    compact?: boolean;
    publicDetails?: boolean;
    index?: number;
    onSaved?: (saved: boolean) => void;
}) {
    const topic = readerTopic(story.category, story.tags);
    const path = storyPath(story.slug);
    const bookmark = useInsightBookmark(story, onSaved, path);
    const href = applicationUrl(path);
    const art = (
        <Link href={href} tabIndex={-1} aria-hidden="true">
            <StoryArt story={story} index={index} />
        </Link>
    );
    const title = (
        <Link href={href}>
            <h3>{story.title}</h3>
        </Link>
    );
    const date = <time dateTime={story.published_at}>{shortDate(story.published_at)}</time>;
    if (compact)
        return (
            <article className="compactarticle">
                {art}
                <div>
                    <div className="meta">
                        {topic && <span className="tag">{topic}</span>}
                        {story.geography && <span>{story.geography}</span>}
                    </div>
                    {title}
                    <div className="meta">
                        {date} · {story.readMinutes} min read
                    </div>
                </div>
            </article>
        );
    return (
        <article className="article">
            {art}
            <div className="between">
                <div className="chiprow">
                    {topic && <span className="tag">{topic}</span>}
                    {story.geography && <span className="tag ink">{story.geography}</span>}
                </div>
                <BookmarkButton bookmark={bookmark} title={story.title} />
            </div>
            {bookmark.error && <p role="alert">{bookmark.error}</p>}
            {title}
            <p>{story.summary}</p>
            <div className="meta">
                {date} · {story.readMinutes} min read
            </div>
        </article>
    );
}
