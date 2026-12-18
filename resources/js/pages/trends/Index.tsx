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

type Filters = { search: string; topic: string; saved?: boolean; sort: 'newest' | 'oldest' };
type Props = { content: { title: string; description: string }; listing: TrendListingSettings; settings: TrendDetailSettings; reports: PageResult<TrendArticle>; topics: string[]; filters: Filters };

function FeedCard({ article, settings, onBookmarkChanged }: { article: TrendArticle; settings: TrendDetailSettings; onBookmarkChanged: (saved: boolean) => void }) {
    const bookmark = useInsightBookmark(article, onBookmarkChanged);
    const [imageFailed, setImageFailed] = useState(false);
    return <article className="pm-insights-reader-card">
        <Link className="pm-insights-reader-cover" href={applicationUrl(`/insights/${encodeURIComponent(article.slug)}`)} aria-label={`Read ${article.title}`}>
            {article.thumbnail && !imageFailed ? <img src={applicationUrl(article.thumbnail)} alt={article.imageAlt ?? ''} loading="lazy" onError={() => setImageFailed(true)}/> : <span>INSIGHT</span>}
        </Link>
        <div className="pm-insights-reader-card-body"><div className="pm-insights-reader-card-meta"><span>{article.classification}</span><span>{article.category}</span></div><h2><Link href={applicationUrl(`/insights/${encodeURIComponent(article.slug)}`)}>{article.title}</Link></h2><p>{article.summary}</p><div className="pm-insights-reader-card-actions"><span className="pm-insights-reader-card-date">{new Date(article.date).toLocaleDateString()} · {article.readMinutes} min read</span>{settings.saveEnabled && <button type="button" disabled={bookmark.busy} onClick={() => void bookmark.toggle()} aria-label={`${bookmark.saved ? 'Remove saved' : 'Save'} ${article.title}`}>{bookmark.saved ? 'Saved' : 'Save'}</button>}</div>{bookmark.error && <p role="alert" className="pm-insights-reader-error">{bookmark.error}</p>}</div>
    </article>;
}

function Feed({ content, listing, settings, reports, topics, filters }: Props) {
    const [search, setSearch] = useState(filters.search);
    const user = useInsightUser();
    function apply(saved = Boolean(filters.saved), topic = filters.topic, sort = filters.sort) {
        router.get(applicationUrl('/insights'), { search, topic, sort, ...(saved ? { saved: 1 } : {}) }, { preserveScroll: true, replace: true, only: ['reports', 'filters', 'topics'] });
    }
    const featured = !filters.saved && !filters.search && filters.topic === 'all' && filters.sort === 'newest' ? reports.data[0] : undefined;
    const cards = featured ? reports.data.slice(1) : reports.data;
    return <main className="pm-container pm-insights-reader"><div className="pm-insights-reader-heading"><div><p className="pm-insights-reader-crumb">PMwaypoint / Insights &amp; News</p><h1>Insights &amp; News</h1><p>Understand what is changing in your profession, explore industry developments and build the skills that matter.</p></div></div>
        <nav className="pm-insights-reader-tabs" aria-label="Insights feed views"><button type="button" aria-current={!filters.saved ? 'page' : undefined} onClick={() => apply(false)}>Latest</button><button type="button" disabled title="Article family classification is not available from the current feed endpoint">News &amp; trends</button><button type="button" disabled title="Article family classification is not available from the current feed endpoint">Career &amp; learning</button>{settings.saveEnabled && <button type="button" aria-current={filters.saved ? 'page' : undefined} onClick={() => apply(true)}>Saved</button>}</nav>
        <form className="pm-insights-reader-filters" role="search" onSubmit={event => { event.preventDefault(); apply(); }}><label className="sr-only" htmlFor="insights-reader-search">Search articles or topics</label><input id="insights-reader-search" type="search" maxLength={120} placeholder="Search insights…" value={search} onChange={event => setSearch(event.target.value)}/><label className="sr-only" htmlFor="insights-reader-topic">Topic</label><select id="insights-reader-topic" value={filters.topic} onChange={event => apply(Boolean(filters.saved), event.target.value)}><option value="all">{listing.allTopics}</option>{topics.map(topic => <option key={topic} value={topic}>{topic}</option>)}</select><select aria-label="Region" disabled title="Region filtering is not configured for published articles"><option>All regions</option></select><select aria-label="Content type" disabled title="Content type filtering is not configured for published articles"><option>All types</option></select><select aria-label="Access" disabled title="Access filtering is not configured for published articles"><option>All access</option></select><button type="submit">Search</button></form>
        {featured && <section className="pm-insights-reader-featured" aria-label="Featured insight"><div className="pm-insights-reader-featured-media">{featured.thumbnail && <img src={applicationUrl(featured.thumbnail)} alt={featured.imageAlt ?? ''}/>}</div><div className="pm-insights-reader-featured-copy"><span>Featured insight · {featured.category}</span><h2>{featured.title}</h2><p>{featured.summary}</p><div>{new Date(featured.date).toLocaleDateString()} · {featured.readMinutes} min read</div><Link href={applicationUrl(`/insights/${encodeURIComponent(featured.slug)}`)}>Read the insight</Link></div></section>}
        <div className="pm-insights-reader-section-head"><div><h2>{filters.saved ? 'Saved articles' : 'Latest stories'}</h2><p>{reports.total} {reports.total === 1 ? 'article' : 'articles'}</p></div><select aria-label="Sort articles" value={filters.sort} onChange={event => apply(Boolean(filters.saved), filters.topic, event.target.value as Filters['sort'])}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
        <div className="pm-insights-reader-cards">{cards.map(article => <FeedCard key={article.slug} article={article} settings={settings} onBookmarkChanged={saved => { if (!saved && filters.saved) router.reload({ only: ['reports'] }); }}/>)}</div>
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
