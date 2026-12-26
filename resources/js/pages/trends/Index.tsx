import { PMDropdown } from '@/components/pm/PMDropdown';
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

import type insightCopy from '@/data/insights-public.json';
import { PublicPageCover } from '@/components/pm/PublicPageCover';

type Filters = { search: string; topic: string; saved?: boolean; sort: 'newest' | 'oldest' };
type Props = { content: typeof insightCopy.banner; feedCopy: typeof insightCopy.feed; listing: TrendListingSettings; settings: TrendDetailSettings; reports: PageResult<TrendArticle>; topics: string[]; filters: Filters };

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

function Feed({ content, feedCopy: c, listing, settings, reports, topics, filters }: Props) {
    const [search, setSearch] = useState(filters.search);
    const user = useInsightUser();
    function apply(saved = Boolean(filters.saved), topic = filters.topic, sort = filters.sort) {
        router.get(applicationUrl('/insights'), { search, topic, sort, ...(saved ? { saved: 1 } : {}) }, { preserveScroll: true, replace: true, only: ['reports', 'filters', 'topics'] });
    }
    const featured = !filters.saved && !filters.search && filters.topic === 'all' && filters.sort === 'newest' ? reports.data[0] : undefined;
    const cards = featured ? reports.data.slice(1) : reports.data;
    // The selected page shell already owns the main landmark.
    return <div className="pm-container pm-insights-reader"><div className="pm-insights-reader-heading"><div><p className="pm-insights-reader-crumb">PMwaypoint / {content.title}</p><h1>{content.title}</h1><p>{content.description}</p><PublicPageCover image={content.image} alt={content.imageAlt}/></div></div>
        <nav className="pm-insights-reader-tabs" aria-label="Insights feed views"><button type="button" aria-current={!filters.saved ? 'page' : undefined} onClick={() => apply(false)}>{c.latestTab}</button><button type="button" disabled title="Article family classification is not available from the current feed endpoint">{c.newsTab}</button><button type="button" disabled title="Article family classification is not available from the current feed endpoint">{c.careerTab}</button>{settings.saveEnabled && <button type="button" aria-current={filters.saved ? 'page' : undefined} onClick={() => apply(true)}>{c.savedTab}</button>}</nav>
        <form className="pm-insights-reader-filters" role="search" onSubmit={event => { event.preventDefault(); apply(); }}><label className="sr-only" htmlFor="insights-reader-search">{listing.searchLabel}</label><input id="insights-reader-search" type="search" maxLength={120} placeholder={listing.searchPlaceholder} value={search} onChange={event => setSearch(event.target.value)}/><label className="sr-only" htmlFor="insights-reader-topic">{listing.topicLabel}</label><PMDropdown id="insights-reader-topic" className="pm-editorial-filter" value={filters.topic} required placeholder={listing.allTopics} options={[{value:'all',label:listing.allTopics},...topics.filter(topic=>topic!=='all').map(topic=>({value:topic,label:topic}))]} onValueChange={value=>apply(Boolean(filters.saved),value)}/>
            {([
                ['region','Region',c.allRegions,'Region filtering is not configured for published articles'],
                ['type','Content type',c.allTypes,'Content type filtering is not configured for published articles'],
                ['access','Access',c.allAccess,'Access filtering is not configured for published articles'],
            ] as const).map(([key,label,text,reason])=><span className="pm-editorial-disabled-filter" key={key} title={reason}><PMDropdown id={'insights-reader-'+key} className="pm-editorial-filter" aria-label={label} disabled required placeholder={text} value="all" options={[{value:'all',label:text}]} onValueChange={()=>{}}/></span>)}<button type="submit">{listing.searchAction}</button>{(filters.search || filters.topic !== 'all') && <Link href={applicationUrl(filters.saved ? '/insights?saved=1' : '/insights')}>{listing.clearAction}</Link>}</form>
        {featured && <section className="pm-insights-reader-featured" aria-label={c.featured}><div className="pm-insights-reader-featured-media">{featured.thumbnail && <img src={applicationUrl(featured.thumbnail)} alt={featured.imageAlt ?? ''}/>}</div><div className="pm-insights-reader-featured-copy"><span>{c.featured} · {featured.category}</span><h2>{featured.title}</h2><p>{featured.summary}</p><div>{new Date(featured.date).toLocaleDateString()} · {featured.readMinutes} min read</div><Link href={applicationUrl(`/insights/${encodeURIComponent(featured.slug)}`)}>{c.read}</Link></div></section>}
        <div className="pm-insights-reader-section-head"><div><h2>{filters.saved ? c.savedTitle : c.latestTitle}</h2><p>{reports.total} {reports.total === 1 ? 'article' : 'articles'}</p></div><PMDropdown id="insights-reader-sort" className="pm-editorial-sort" aria-label="Sort articles" value={filters.sort} required placeholder={c.newest} options={[{value:'newest',label:c.newest},{value:'oldest',label:c.oldest}]} onValueChange={value=>apply(Boolean(filters.saved),filters.topic,value as Filters['sort'])}/></div>
        <div className="pm-insights-reader-cards">{cards.map(article => <FeedCard key={article.slug} article={article} settings={settings} onBookmarkChanged={saved => { if (!saved && filters.saved) router.reload({ only: ['reports'] }); }}/>)}</div>
        {!reports.data.length && <p className="pm-insights-reader-empty">{filters.saved ? user ? c.emptySaved : <Link href={applicationUrl('/login')}>{c.guestEmpty}</Link> : listing.emptyText}</p>}
        <LinkedPagination links={reports.links} label="Insight pages"/>
    </div>;
}

export default function Index(props: Props) {
    const { memberShell } = usePage<{ memberShell?: import('@/types/dashboard').DashboardShellData | null }>().props;
    const content = <><Head title={props.content.title}><meta name="description" content={props.content.description}/></Head><Feed key={`${props.filters.search}:${props.filters.topic}:${Boolean(props.filters.saved)}`} {...props}/></>;
    if (memberShell) return <MemberDashboardLayout dashboard={memberShell}>{content}</MemberDashboardLayout>;
    return <PublicLayout siteLayout homePrototype guideLayout active="/insights">{content}</PublicLayout>;
}
