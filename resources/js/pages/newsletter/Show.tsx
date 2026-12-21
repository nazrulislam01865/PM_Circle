import { Head, Link } from '@inertiajs/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Share2, Sparkles } from 'lucide-react';
import type { Article } from '@/components/admin/newsletter/ArticleView';
import { InsightActions, useInsightBookmark, type EngagedArticle } from '@/components/trends/InsightActions';
import { GrowthNewsDiscussion, type NewsComments } from '@/components/newsroom/GrowthNewsDiscussion';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import {
    BookmarkButton,
    GrowthNewsCard,
    shortDate,
    StoryArt,
    storyPath,
    type NewsStory,
} from '@/components/newsroom/GrowthNewsCard';
import '../../../css/pm-growth-news.css';

type Issue = Article &
    EngagedArticle & {
        kind: string;
        geography: string | null;
        meta_description: string;
        readMinutes: number;
        reviewed: boolean;
    };
type Props = { issue: Issue; comments: NewsComments; related: NewsStory[] };
function Reader({ issue, comments, related }: Props) {
    const href = storyPath(issue.slug);
    const bookmark = useInsightBookmark(issue, undefined, href);
    const [count, setCount] = useState(issue.commentCount ?? 0);
    const bar = useRef<HTMLDivElement>(null);
    const { available } = usePageVisibility();
    useEffect(() => {
        const track = () => {
            const end = document.documentElement.scrollHeight - innerHeight;
            if (bar.current)
                bar.current.style.width = `${end > 0 ? Math.min(100, Math.max(0, (100 * scrollY) / end)) : 100}%`;
        };
        track();
        window.addEventListener('scroll', track, { passive: true });
        window.addEventListener('resize', track);
        return () => {
            window.removeEventListener('scroll', track);
            window.removeEventListener('resize', track);
        };
    }, [issue.slug]);
    const blocks = issue.presentation.blocks;
    const summary = <p className="growth-news-summary">{issue.summary}</p>;
    const contents = issue.contents.length > 0 && (
        <details className="card">
            <summary>In this article</summary>
            <ol>
                {issue.contents.map((s) => (
                    <li key={s.id}>
                        <a href={'#' + s.id}>{s.text}</a>
                    </li>
                ))}
            </ol>
        </details>
    );
    const parts: Record<string, ReactNode> = {
        summary,
        takeaways: issue.takeaways.length > 0 && (
            <div className="card subtle">
                <h3>At a glance</h3>
                <ul>
                    {issue.takeaways.map((t, i) => (
                        <li key={i}>{t}</li>
                    ))}
                </ul>
            </div>
        ),
        contents,
        highlight: issue.presentation.highlight && (
            <aside className="card mintcard">
                <h3>Key takeaway</h3>
                <p>{issue.presentation.highlight}</p>
            </aside>
        ),
        body: <div className="growth-news-body" dangerouslySetInnerHTML={{ __html: issue.html }} />,
    };
    return (
        <>
            <Head title={issue.title}>
                <meta name="description" content={issue.meta_description} />
            </Head>
            <div className="progressline" ref={bar} aria-hidden="true" />
            <Link className="link" href={applicationUrl('/newsroom')}>
                News &amp; Insights / {issue.kind}
            </Link>
            <div className="spacer" />
            <div className="between">
                <div className="chiprow">
                    <span className="tag">{issue.kind}</span>
                    <span className="tag ink">{issue.category}</span>
                    {issue.geography && <span className="tag green">{issue.geography}</span>}
                </div>
                <div className="row">
                    <BookmarkButton title={issue.title} bookmark={bookmark} />
                    <SocialShareDialog
                        href={href}
                        title={issue.title}
                        trigger={
                            <button type="button" className="icon" aria-label="Share article">
                                <Share2 className="ico" />
                            </button>
                        }
                    />
                </div>
            </div>
            {bookmark.error && <p role="alert">{bookmark.error}</p>}
            <h1>{issue.title}</h1>
            {summary}
            <div className="meta growth-news-byline">
                PMwaypoint Editorial
                {issue.published_at && (
                    <>
                        {' '}
                        · <time dateTime={issue.published_at}>{shortDate(issue.published_at, true)}</time>
                    </>
                )}{' '}
                · {issue.readMinutes} min read
            </div>
            <div className="notice">
                <Sparkles className="ico" /> AI-assisted editorial content
                {issue.reviewed ? ' · Reviewed by an editor.' : '.'}
            </div>
            <StoryArt story={issue} index={1} />
            <article className="growth-news-prose">
                {blocks
                    .filter((k) => k !== 'summary' && k !== 'hero')
                    .map((k) => (
                        <div key={k}>
                            {parts[k]}
                            {k === 'takeaways' &&
                                issue.readMinutes >= 6 &&
                                !blocks.includes('contents') &&
                                contents}
                        </div>
                    ))}
                <h2>Sources &amp; editorial transparency</h2>
                {issue.sources.length > 0 ? (
                    <ul>
                        {issue.sources.map((src, i) => (
                            <li key={i}>
                                {/^https?:\/\//i.test(src.url) ? (
                                    <a href={src.url} target="_blank" rel="noopener noreferrer nofollow">
                                        {src.title}
                                    </a>
                                ) : (
                                    src.title
                                )}
                                {src.publisher && ' · ' + src.publisher}
                                {src.date && ' · ' + src.date}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p>No source links were supplied for this article.</p>
                )}
                {issue.references.length > 0 && (
                    <>
                        <h3>References</h3>
                        <ul>
                            {issue.references.map((r) => (
                                <li key={r.key}>
                                    {r.label} · {r.publisher}
                                </li>
                            ))}
                        </ul>
                    </>
                )}
                {issue.tags.length > 0 && (
                    <div className="chiprow">
                        {issue.tags.map((t) => (
                            <span className="tag ink" key={t}>
                                {t}
                            </span>
                        ))}
                    </div>
                )}
            </article>
            <div className="card growth-news-discussion">
                <GrowthNewsDiscussion href={href} initial={comments} onCount={setCount} />
                <details className="growth-news-more-actions">
                    <summary>More article actions</summary>
                    <InsightActions
                        article={issue}
                        settings={{ saveEnabled: true, shareEnabled: true, commentsEnabled: true }}
                        bookmark={bookmark}
                        href={href}
                        subject="article"
                        count={count}
                        detail
                    />
                    <button type="button" onClick={() => window.print()}>
                        Print article
                    </button>
                </details>
            </div>
            {related.length > 0 && (
                <>
                    <h2>Related reading</h2>
                    <div className="grid g2 growth-news-related">
                        {related.map((s, i) => (
                            <GrowthNewsCard key={s.slug} story={s} index={i} />
                        ))}
                    </div>
                </>
            )}
            {available('/daily-challenge') && (
                <div className="card mintcard">
                    <h3>Try a real scenario</h3>
                    <p>Put your learning into practice with today’s challenge.</p>
                    <Link className="link" href={applicationUrl('/daily-challenge')}>
                        Take today’s challenge
                    </Link>
                </div>
            )}
        </>
    );
}
export default function NewsletterShow(props: Props) {
    return (
        <GrowthLayout mainClassName="reader growth-news">
            <Reader key={props.issue.slug} {...props} />
        </GrowthLayout>
    );
}
