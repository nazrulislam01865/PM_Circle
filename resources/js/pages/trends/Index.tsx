import { applicationUrl } from '@/lib/application-url';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { LinkedPagination } from '@/components/pm/Pagination';
import { useInsightBookmark, useInsightUser } from '@/components/trends/InsightActions';
import type { TrendArticle } from '@/data/pm-trends';
import type { PageResult, TrendListingSettings, TrendDetailSettings } from '@/types/public-content';
import '../../../css/pm-insights-reader-v2.css';

type Filters = { search: string; topic: string; saved?: boolean };
type Props = { content: { title: string; description: string }; listing: TrendListingSettings; settings: TrendDetailSettings; reports: PageResult<TrendArticle>; topics: string[]; filters: Filters };

function FeedCard({ article, settings, onBookmarkChanged }: { article: TrendArticle; settings: TrendDetailSettings; onBookmarkChanged: (saved: boolean) => void }) {
    const bookmark = useInsightBookmark(article, onBookmarkChanged);
    const [imageFailed, setImageFailed] = useState(false);
    return <article className="pm-insights-reader-card">
        <Link className="pm-insights-reader-cover" href={applicationUrl(`/insights/${encodeURIComponent(article.slug)}`)} aria-label={`Read ${article.title}`}>
            {article.thumbnail && !imageFailed ? <img src={applicationUrl(article.thumbnail)} alt={article.imageAlt ?? ''} loading="lazy" onError={() => setImageFailed(true)}/> : <span>INSIGHT</span>}
        </Link>
        <div className="pm-insights-reader-card-body"><div className="pm-insights-reader-card-meta"><span>{article.classification}</span><span>{article.category}</span></div><h2><Link href={applicationUrl(`/insights/${encodeURIComponent(article.slug)}`)}>{article.title}</Link></h2><p>{article.summary}</p><div className="pm-insights-reader-card-actions"><Link className="pm-insights-reader-primary" href={applicationUrl(`/insights/${encodeURIComponent(article.slug)}`)}>Read article</Link>{settings.saveEnabled && <button type="button" disabled={bookmark.busy} onClick={() => void bookmark.toggle()}>{bookmark.saved ? 'Saved' : 'Save'}</button>}</div>{bookmark.error && <p role="alert" className="pm-insights-reader-error">{bookmark.error}</p>}</div>
    </article>;
}

function Feed({ content, listing, settings, reports, topics, filters }: Props) {
    const [search, setSearch] = useState(filters.search);
    const user = useInsightUser();
    function apply(saved = Boolean(filters.saved), topic = filters.topic) {
        router.get(applicationUrl('/insights'), { search, topic, ...(saved ? { saved: 1 } : {}) }, { preserveScroll: true, replace: true, only: ['reports', 'filters', 'topics'] });
    }
    return <main className="pm-container pm-insights-reader"><div className="pm-insights-reader-heading"><div><h1>Insights</h1><p>News, industry trends and practical professional learning.</p></div></div>
        <nav className="pm-insights-reader-tabs" aria-label="Insights feed views"><button type="button" aria-current={!filters.saved ? 'page' : undefined} onClick={() => apply(false)}>Latest</button><button type="button" disabled title="Article family classification is not available from the current feed endpoint">News &amp; trends</button><button type="button" disabled title="Article family classification is not available from the current feed endpoint">Career &amp; learning</button>{settings.saveEnabled && <button type="button" aria-current={filters.saved ? 'page' : undefined} onClick={() => apply(true)}>Saved</button>}</nav>
        <form className="pm-insights-reader-filters" role="search" onSubmit={event => { event.preventDefault(); apply(); }}><label className="sr-only" htmlFor="insights-reader-search">Search articles or topics</label><input id="insights-reader-search" type="search" maxLength={120} placeholder="Search articles or topics" value={search} onChange={event => setSearch(event.target.value)}/><label className="sr-only" htmlFor="insights-reader-topic">Topic</label><select id="insights-reader-topic" value={filters.topic} onChange={event => apply(Boolean(filters.saved), event.target.value)}><option value="all">{listing.allTopics}</option>{topics.map(topic => <option key={topic} value={topic}>{topic}</option>)}</select><button type="submit">Search</button><button type="button" disabled title="Topic following has no production preference endpoint">Follow topics</button></form>
        <div className="pm-insights-reader-cards">{reports.data.map(article => <FeedCard key={article.slug} article={article} settings={settings} onBookmarkChanged={saved => { if (!saved && filters.saved) router.reload({ only: ['reports'] }); }}/>)}</div>
        {!reports.data.length && <p className="pm-insights-reader-empty">{filters.saved ? user ? 'No saved insights match these filters.' : <Link href={applicationUrl('/login')}>Sign in to view saved insights.</Link> : listing.emptyText}</p>}
        <LinkedPagination links={reports.links} label="Insight pages"/>
    </main>;
}

export default function Index(props: Props) {
    const { memberShell } = usePage<{ memberShell?: import('@/types/dashboard').DashboardShellData | null }>().props;
    const content = <><Head title={props.content.title}><meta name="description" content={props.content.description}/></Head><Feed key={`${props.filters.search}:${props.filters.topic}:${Boolean(props.filters.saved)}`} {...props}/></>;
    if (memberShell) return <MemberDashboardLayout dashboard={memberShell}>{content}</MemberDashboardLayout>;
    return <PublicLayout siteLayout homePrototype guideLayout active="/insights">{content}</PublicLayout>;
}
