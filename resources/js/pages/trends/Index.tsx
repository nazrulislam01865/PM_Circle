import { applicationUrl } from '@/lib/application-url';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Bookmark, List, Search } from 'lucide-react';
import { TrendReportRow } from '@/components/trends/TrendShared';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { LinkedPagination } from '@/components/pm/Pagination';
import type { TrendArticle } from '@/data/pm-trends';
import type { PageResult, TrendListingSettings, TrendDetailSettings } from '@/types/public-content';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import '../../../css/pm-trends-public.css';
import '../../../css/pm-insights.css';
import { AiBadge } from '@/components/pm/AiBadge';
import { useInsightUser } from '@/components/trends/InsightActions';

type Filters = { search: string; topic: string; saved?: boolean };
type Props = { content: { title: string; description: string }; listing: TrendListingSettings; settings: TrendDetailSettings; reports: PageResult<TrendArticle>; topics: string[]; filters: Filters };

function ReportListing({ listing, settings, reports, topics, filters, member = false }: Omit<Props, 'content'> & { member?: boolean }) {
    const [search, setSearch] = useState(filters.search);
    const user = useInsightUser();
    const changeView = (saved: boolean) => router.get(applicationUrl('/insights'), {search, topic:filters.topic, ...(saved ? {saved:1} : {})}, {preserveScroll:true, only:['reports','filters','topics']});
    function apply(topic: string) {
        router.get(applicationUrl('/insights'), { search, topic, ...(filters.saved ? {saved:1} : {}) }, { preserveScroll: true, replace: true, only: ['reports', 'filters', 'topics'] });
    }
    return <div className="pm-public-trends-wrap pm-public-trends-list">
        <div className="pm-workspace-tabs pm-insight-tabs" role="group" aria-label="Insights views">{[{saved:false,label:'All insights',Icon:List},{saved:true,label:'Saved insights',Icon:Bookmark}].filter(view=>!view.saved||settings.saveEnabled).map(({saved,label,Icon})=><button key={label} type="button" className={`pm-workspace-tab${Boolean(filters.saved)===saved?' is-active':''}`} aria-pressed={Boolean(filters.saved)===saved} onClick={()=>changeView(saved)}><Icon aria-hidden="true"/>{label}</button>)}</div>
        <form className="pm-public-trends-filters" role="search" aria-label="Filter insights" onSubmit={event => { event.preventDefault(); apply(filters.topic); }}>
            <label className="pm-guide-field-label">{listing.searchLabel}<input className="pm-input" type="search" maxLength={120} placeholder={listing.searchPlaceholder} value={search} onChange={event => setSearch(event.target.value)}/></label>
            <div><label htmlFor="trend-topic" className="pm-guide-field-label">{listing.topicLabel}</label><PMDropdown id="trend-topic" value={filters.topic} required placeholder={listing.allTopics} options={[{value: 'all', label: listing.allTopics}, ...topics.map(topic => ({value: topic, label: topic}))]} onValueChange={apply}/></div>
            <button type="submit" className="pm-button"><Search size={17} aria-hidden="true"/>{listing.searchAction}</button>
        </form>
        <div className="pm-public-trends-results-meta"><p className="pm-public-trends-count sr-only" role="status" aria-live="polite">{reports.total} {reports.total === 1 ? 'report' : 'reports'}</p>{(filters.search || filters.topic !== 'all') && <button className={member ? 'pm-button pm-button-outline' : 'pm-guide-button is-outline'} type="button" onClick={() => router.get(applicationUrl('/insights'), filters.saved ? {saved:1} : {}, {preserveScroll: true, replace: true, only: ['reports', 'filters', 'topics']})}>{listing.clearAction}</button>}</div>
        <div className="pm-public-trends-rows">{reports.data.length ? reports.data.map(report => <TrendReportRow key={report.slug} article={report} settings={settings} onBookmarkChanged={filters.saved ? saved=>{if(!saved){if(reports.data.length===1)changeView(true);else router.reload({only:['reports']});}} : undefined}/>) : <p className="pm-public-trends-empty">{filters.saved ? (!user ? <Link href={applicationUrl('/login')}>Log in to view saved insights</Link> : filters.search || filters.topic !== 'all' ? listing.emptyText : 'No saved insights yet. Save an article to read it later.') : listing.emptyText}</p>}</div>
        <LinkedPagination links={reports.links} label="Insight pages"/>
    </div>;
}

export default function Index({ content, ...props }: Props) {
    const { memberShell } = usePage<{ memberShell?: import('@/types/dashboard').DashboardShellData | null }>().props;
    if (memberShell) return <MemberDashboardLayout dashboard={memberShell}>
        <Head title={content.title}/>
        <div className="pm-member-trends pm-public-trends-page pm-insights">
            <header className="pm-member-workspace-heading"><h1>{content.title} <AiBadge/></h1><p>{content.description}</p></header>
            <ReportListing key={`${props.filters.search}:${props.filters.topic}:${Boolean(props.filters.saved)}`} {...props} member/>
        </div>
    </MemberDashboardLayout>;
    return <PublicLayout siteLayout homePrototype guideLayout active="/insights">
        <Head title={content.title}><meta name="description" content={content.description}/></Head>
        <div className="pm-public-trends-page pm-guide-public-shell pm-insights">
            <section className="pm-terms-banner" aria-labelledby="pm-public-trends-title"><div className="pm-public-trends-wrap"><nav className="pm-terms-breadcrumb" aria-label="Breadcrumb"><Link href={applicationUrl("/")}>Home</Link><span aria-hidden="true">/</span><span aria-current="page">{content.title}</span></nav><h1 id="pm-public-trends-title">{content.title} <AiBadge/></h1><p>{content.description}</p></div></section>
            <ReportListing key={`${props.filters.search}:${props.filters.topic}:${Boolean(props.filters.saved)}`} {...props}/></div>
    </PublicLayout>;
}
