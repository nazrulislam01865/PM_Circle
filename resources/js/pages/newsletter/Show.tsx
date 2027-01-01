import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Printer, Share2, Sparkles } from 'lucide-react';
import type { Article } from '@/components/admin/newsletter/ArticleView';
import { InsightActions, useInsightBookmark, type EngagedArticle } from '@/components/trends/InsightActions';
import { GrowthNewsDiscussion, type NewsComments } from '@/components/newsroom/GrowthNewsDiscussion';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { readerTopic, readerTag, publicEditorialLabel } from '@/lib/public-editorial-label';
import {
    BookmarkButton,
    GrowthNewsCard,
    shortDate,
    StoryArt,
    storyPath,
    type NewsStory,
} from '@/components/newsroom/GrowthNewsCard';
import '../../../css/pm-growth-news.css';
import '../../../css/pm-article-flow.css';

type Issue = Article &
    EngagedArticle & {
        kind: string;
        geography: string | null;
        meta_description: string;
        readMinutes: number;
        reviewed: boolean;
    };
import { SectionIcon } from '@/components/pm/EditorialSectionIcon';
import type newsroomCopy from '@/data/newsroom.json';

type Props = { pageCopy: typeof newsroomCopy; issue: Issue; comments: NewsComments; related: NewsStory[] };
/** Keep the public reader indicator; the member toolbar must not acquire a scroll stripe. */
function PublicReadingProgress() {
    const bar = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const track = () => {
            const end = document.documentElement.scrollHeight - window.innerHeight;
            if (bar.current) bar.current.style.width = `${end > 0 ? Math.min(100, Math.max(0, 100 * window.scrollY / end)) : 100}%`;
        };
        track();
        window.addEventListener('scroll', track, { passive: true });
        window.addEventListener('resize', track);
        return () => { window.removeEventListener('scroll', track); window.removeEventListener('resize', track); };
    }, []);
    return <div className="progressline" ref={bar} aria-hidden="true" />;
}
/** Sources carry a plain date; anything else is shown as it was supplied. */
const sourceDate = (date: string) =>
    shortDate(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date, true) || date;
function SourceLink({ url, children }: { url?: string | null; children: string }) {
    return url && /^https?:\/\//i.test(url) ? (
        <a href={url} target="_blank" rel="noopener noreferrer nofollow">
            {children}
            <ArrowUpRight size={15} aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
        </a>
    ) : (
        <strong>{children}</strong>
    );
}
function Reader({ issue, comments, related, pageCopy: c }: Props) {
    const href = storyPath(issue.slug);
    const bookmark = useInsightBookmark(issue, undefined, href);
    const [count, setCount] = useState(issue.commentCount ?? 0);
    const signedIn = Boolean(usePage<{auth?: {user?: {id: number} | null}}>().props.auth?.user);
    const topic = readerTopic(issue.category, issue.tags);
    const tag = readerTag(issue.tags, topic ?? undefined) ?? publicEditorialLabel(issue.kind);
    const { available } = usePageVisibility();
    const blocks = issue.presentation.blocks;
    const standard = issue.presentation.layout === 'standard';
    const lead = blocks[0] === 'summary';
    const hero = <StoryArt story={issue} index={1} />;
    const summary = <p data-reader-block="summary" className="growth-news-summary">{issue.summary}</p>;
    const contents = issue.contents.length > 1 && (
        <details className="card">
            <summary>{c.reader.contents}</summary>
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
        hero,
        takeaways: issue.takeaways.length > 0 && (
            <div className="card subtle">
                <h3>{c.reader.glance}</h3>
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
                <h3>{c.reader.takeaway}</h3>
                <p>{issue.presentation.highlight}</p>
            </aside>
        ),
        body: <div className="growth-news-body" dangerouslySetInnerHTML={{ __html: issue.html }} />,
    };
    const tags = issue.tags.filter((tag) => publicEditorialLabel(tag));
    return (
        <>
            <Head title={issue.title}>
                <meta name="description" content={issue.meta_description} />
            </Head>
            {!signedIn && <PublicReadingProgress/>}
            <Link className="link" href={applicationUrl('/newsroom')}>
                {c.banner.title}{topic && ` / ${topic}`}
            </Link>
            <div className="spacer" />
            <div className="between">
                <div className="chiprow">
                    {topic && <span className="tag">{topic}</span>}
                    {tag && <span className="tag ink">{tag}</span>}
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
                    <button type="button" className="icon" aria-label="Print article" onClick={() => window.print()}>
                        <Printer className="ico" />
                    </button>
                </div>
            </div>
            {bookmark.error && <p role="alert">{bookmark.error}</p>}
            <h1>{issue.title}</h1>
            {lead && summary}
            <div className="meta growth-news-byline">
                {c.reader.author}
                {issue.published_at && (
                    <>
                        {' '}
                        · <time dateTime={issue.published_at}>{shortDate(issue.published_at, true)}</time>
                    </>
                )}{' '}
                · {issue.readMinutes} min read
            </div>
            <div className="notice">
                <SectionIcon icon={c.reader.disclosureIcon} fallback={<Sparkles className="ico" />} /> {c.reader.disclosure}
                {issue.reviewed ? ' · ' + c.reader.reviewed : '.'}
            </div>
            {standard && <div data-reader-block="hero">{hero}</div>}
            <article className="growth-news-prose">
                {(lead ? blocks.slice(1) : blocks)
                    .filter((k) => (!standard || k !== 'hero') && Boolean(parts[k]))
                    .map((k) => (
                        <div key={k} data-reader-block={k === 'summary' ? undefined : k}>
                            {parts[k]}
                            {standard && k === 'takeaways' &&
                                issue.readMinutes >= 6 &&
                                !blocks.includes('contents') &&
                                contents}
                        </div>
                    ))}
                <footer className="growth-news-sources">
                    <h2>{c.reader.sources}</h2>
                    {issue.sources.length > 0 ? (
                        <ul className="growth-news-source-list">
                            {issue.sources.map((src, i) => (
                                <li key={i}>
                                    <SourceLink url={src.url}>{src.title}</SourceLink>
                                    <small>
                                        {[src.publisher, src.date && sourceDate(src.date)].filter(Boolean).join(' · ')}
                                    </small>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p>{c.reader.empty}</p>
                    )}
                    {issue.references.length > 0 && (
                        <>
                            <h3>{c.reader.references}</h3>
                            <ul className="growth-news-reference-list">
                                {issue.references.map((r) => (
                                    <li key={r.key}>
                                        <SourceLink url={r.url}>{r.label}</SourceLink>
                                        <small>{r.publisher}</small>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                    {tags.length > 0 && (
                        <>
                            <h3>Topics</h3>
                            <div className="chiprow">
                                {tags.map((t) => (
                                    <span className="tag ink" key={t}>
                                        {t}
                                    </span>
                                ))}
                            </div>
                        </>
                    )}
                </footer>
            </article>
            <div className="growth-news-engagement">
                <InsightActions
                    article={issue}
                    settings={{ saveEnabled: true, shareEnabled: true, commentsEnabled: true }}
                    bookmark={bookmark}
                    href={href}
                    subject="article"
                    count={count}
                    detail
                    print={c.reader.print}
                />
            </div>
            <GrowthNewsDiscussion title={c.reader.discussion} empty={c.reader.discussionEmpty} href={href} initial={comments} onCount={setCount} />
            {related.length > 0 && (
                <>
                    <h2>{c.reader.related}</h2>
                    <div className="grid g2 growth-news-related">
                        {related.map((s, i) => (
                            <GrowthNewsCard key={s.slug} story={s} index={i} publicDetails={!signedIn} />
                        ))}
                    </div>
                </>
            )}
            {available('/daily-challenge') && (
                <div className="card mintcard">
                    <h3>{c['reader-practice'].title}</h3>
                    <p>{c['reader-practice'].description}</p>
                    <Link className="link" href={applicationUrl('/daily-challenge')}>
                        {c['reader-practice'].action}
                    </Link>
                </div>
            )}
        </>
    );
}
export default function NewsletterShow(props: Props) {
    return (
        <GrowthLayout mainClassName={`reader growth-news growth-news-reader-${props.issue.presentation.layout}`}>
            <Reader key={props.issue.slug} {...props} />
        </GrowthLayout>
    );
}
