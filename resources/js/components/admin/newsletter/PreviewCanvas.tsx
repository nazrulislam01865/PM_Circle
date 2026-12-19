import { Heart, MessageSquare, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { ArticleView, type Article } from './ArticleView';
import { shortTime } from './api';

export type Device = 'desktop' | 'mobile';
export type FeedItem = {
    id: number;
    slug: string;
    title: string;
    summary: string;
    category: string;
    published_at: string | null;
    cover: string | null;
    hero_alt: string;
};

export function Segments<T extends string>({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: T;
    options: readonly (readonly [T, string])[];
    onChange: (value: T) => void;
}) {
    return (
        <div className="nl-segmented is-soft" role="group" aria-label={label}>
            {options.map(([key, text]) => (
                <button
                    key={key}
                    type="button"
                    aria-pressed={value === key}
                    onClick={() => onChange(key)}
                >
                    {text}
                </button>
            ))}
        </div>
    );
}

export const deviceOptions = [
    ['desktop', 'Desktop'],
    ['mobile', 'Mobile (390px)'],
] as const;

/** The reader-facing surface. Its own width, not the window, decides the layout, so 390px is a real mobile layout. */
export function PreviewCanvas({
    device,
    timezone,
    children,
}: {
    device: Device;
    timezone: string;
    children: ReactNode;
}) {
    const now = new Date();
    const part = (options: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone });
    const offset = part({ timeZoneName: 'shortOffset' })
        .formatToParts(now)
        .find((item) => item.type === 'timeZoneName')
        ?.value.replace('GMT', 'UTC');
    return (
        <div className={`nl-canvas is-${device}`} data-device={device}>
            <div className="nl-masthead">
                <div>
                    <strong>PMwaypoint</strong>
                    <span>
                        <Sparkles size={11} aria-hidden="true" /> Newsroom
                    </span>
                </div>
                <time dateTime={now.toISOString()}>
                    {part({
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                    }).format(now)}{' '}
                    • {timezone} ({offset})
                </time>
            </div>
            {children}
        </div>
    );
}

export function CanvasArticle({ article }: { article: Article }) {
    return (
        <div className="nl-canvas-detail">
            <ArticleView article={article} heading="h2" />
        </div>
    );
}

const Cover = ({ cover, alt }: { cover: string | null; alt: string }) => (
    <div className="nl-media">
        {cover ? (
            <img src={applicationUrl(cover)} alt={alt} loading="lazy" />
        ) : (
            <span>No hero visual</span>
        )}
    </div>
);

export function CanvasFeed({
    lead,
    verifiedSources,
    items,
    timezone,
    publicPages,
    onOpen,
}: {
    lead: FeedItem & { isDraft: boolean; isPrivate: boolean };
    verifiedSources: number;
    items: FeedItem[];
    timezone: string;
    publicPages: boolean;
    onOpen: (id: number) => void;
}) {
    // Published stories open on their public page. Anything else opens here, so no private text gets a public address.
    const read = (item: FeedItem, isPublic: boolean) =>
        isPublic && publicPages ? (
            <a
                className="nl-link"
                href={applicationUrl(`/newsletter/${item.slug}`)}
                target="_blank"
                rel="noopener"
                aria-label={`Read full story: ${item.title}`}
            >
                Read full story →
            </a>
        ) : (
            <button
                type="button"
                className="nl-link"
                aria-label={`Read full story: ${item.title}`}
                onClick={() => onOpen(item.id)}
            >
                Read full story →
            </button>
        );
    const heading = (item: FeedItem) => (
        <button
            type="button"
            className="nl-feed-title"
            onClick={() => onOpen(item.id)}
        >
            {item.title}
        </button>
    );
    return (
        <div className="nl-feed">
            <article className="nl-lead">
                <Cover cover={lead.cover} alt={lead.hero_alt} />
                <div>
                    <p className="nl-feed-meta">
                        <b>{lead.category}</b>
                        <i aria-hidden="true">•</i>
                        <span className="is-ai">
                            <Sparkles size={11} aria-hidden="true" />{' '}
                            AI-assisted
                        </span>
                    </p>
                    <h2>{heading(lead)}</h2>
                    <p>{lead.summary}</p>
                    <footer>
                        <span>
                            {lead.isDraft
                                ? 'Not published'
                                : shortTime(lead.published_at, timezone)}{' '}
                            • {verifiedSources} verified{' '}
                            {verifiedSources === 1 ? 'source' : 'sources'}
                        </span>
                        {read(lead, !lead.isPrivate)}
                    </footer>
                </div>
            </article>
            <h3 className="nl-overline">
                Published articles &amp; intelligence
            </h3>
            {items.length ? (
                <div className="nl-feed-grid">
                    {items.map((item) => (
                        <article key={item.id}>
                            <Cover cover={item.cover} alt={item.hero_alt} />
                            <div>
                                <p className="nl-feed-meta">
                                    <b>{item.category}</b>
                                    <i aria-hidden="true">•</i>
                                    <span>
                                        {shortTime(item.published_at, timezone)}
                                    </span>
                                </p>
                                <h4>{heading(item)}</h4>
                                <p>{item.summary}</p>
                            </div>
                            <footer>
                                <span
                                    title="Newsletter articles do not collect likes or comments yet."
                                    aria-label="Likes and comments are not collected"
                                    role="img"
                                >
                                    <Heart size={11} aria-hidden="true" /> –
                                    <MessageSquare
                                        size={11}
                                        aria-hidden="true"
                                    />{' '}
                                    –
                                </span>
                                {read(item, true)}
                            </footer>
                        </article>
                    ))}
                </div>
            ) : (
                <p>Nothing is published yet.</p>
            )}
        </div>
    );
}
