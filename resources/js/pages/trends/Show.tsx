import { applicationUrl } from '@/lib/application-url';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Head, Link, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { HomePhoto } from '@/components/home/v2/HomePhoto';
import { TrendCoverImage } from '@/components/trends/TrendShared';
import { trendArticleHref, type TrendArticle } from '@/data/pm-trends';
import type { TrendDetailSettings } from '@/types/public-content';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { CommentThreadEntry, CommentThreadHeading } from '@/components/community/CommentThreadEntry';
import { CommentComposer } from '@/components/community/CommentComposer';
import { ArrowLeft, Bookmark, BookmarkCheck, ChevronRight, MessageCircle, Share2 } from 'lucide-react';
import '../../../css/pm-trends-public.css';
import '../../../css/pm-trends-detail.css';

type ReportComment = {
    id: number;
    text: string;
    created_at: string;
    author: { name: string; avatar_path?: string | null };
    mentions?: { id: number; start: number }[];
};

const commentsKey = (slug: string) => `pm-trend-comments-${slug}`;

function readComments(slug: string): ReportComment[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw: unknown = JSON.parse(window.localStorage.getItem(commentsKey(slug)) ?? '[]');
        return Array.isArray(raw)
            ? raw.filter((item): item is ReportComment => item !== null
                && typeof item === 'object'
                && typeof (item as ReportComment).text === 'string'
                && (item as ReportComment).text.trim().length > 0
                && (item as ReportComment).text.length <= 2000
                && typeof (item as ReportComment).created_at === 'string'
                && typeof (item as ReportComment).author?.name === 'string')
                .slice(-100)
            : [];
    } catch {
        return [];
    }
}

type Props = { article: TrendArticle; related: {slug: string; title: string}[]; settings: TrendDetailSettings; pageTitle: string };
type PageAuth = { auth?: { user?: { id: number; name?: string; avatar_path?: string | null } | null } };

function ReportDetail({ article, related, settings, member = false }: Omit<Props, 'pageTitle'> & { member?: boolean }) {
    const { auth } = usePage<PageAuth>().props;
    const slug = article.slug;
    const isSample = Boolean(article.sample);
    const editorialTemplate = Boolean(article.articleType && !isSample);
    const hasCover = Boolean(article.hero || article.thumbnail);
    const sidebarSources = !editorialTemplate && Boolean(article.sources?.length);
    const title = article.articleTitle || article.title;
    const lead = article.articleLead || article.summary;
    const [bookmarked, setBookmarked] = useState(() => {
        if (typeof window === 'undefined') return false;
        try { return window.localStorage.getItem(`pm-trend-bookmark-${slug}`) === 'true'; }
        catch { return false; }
    });
    const [actionStatus, setActionStatus] = useState('');
    const [comments, setComments] = useState<ReportComment[]>(() => readComments(slug));
    const fallback = article.category === 'Career Paths' ? 'stakeholder' : article.category === 'Skills' ? 'scrum' : 'tutor';
    const currentUser = auth?.user ?? null;
    const commentCountLabel = useMemo(() => comments.length > 99 ? '99+' : String(comments.length), [comments.length]);

    function toggleBookmark() {
        try {
            window.localStorage.setItem(`pm-trend-bookmark-${slug}`, String(!bookmarked));
            setBookmarked(!bookmarked);
            setActionStatus(bookmarked ? 'Removed from saved reports.' : 'Saved report.');
        } catch {
            setActionStatus('Could not update saved reports. Browser storage may be unavailable.');
        }
    }

    async function share() {
        setActionStatus('');
        try {
            const url = window.location.href.split('#')[0];
            if (navigator.share) await navigator.share({ title, url });
            else {
                await navigator.clipboard.writeText(url);
                setActionStatus('Link copied.');
            }
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return;
            setActionStatus('Could not share this report. You can copy the address from your browser.');
        }
    }

    function saveComments(next: ReportComment[]) {
        window.localStorage.setItem(commentsKey(slug), JSON.stringify(next.slice(-100)));
        setComments(next.slice(-100));
    }

    async function submitComment(body: string, mentions: { id: number; start: number }[]) {
        if (!currentUser) return;
        const next: ReportComment[] = [...readComments(slug), {
            id: Date.now(),
            text: body,
            mentions,
            created_at: new Date().toISOString(),
            author: {
                name: currentUser.name || 'Member',
                avatar_path: currentUser.avatar_path ?? null,
            },
        }];
        saveComments(next);
    }


    const actions = ((settings.saveEnabled || settings.shareEnabled || settings.commentsEnabled) && <div className="pm-report-actions" aria-label="Report actions">
                        {settings.saveEnabled && <button type="button" className="pm-report-action-button" aria-pressed={bookmarked} aria-label={bookmarked ? 'Saved report' : 'Save report'} title={bookmarked ? 'Saved report' : 'Save report'} onClick={toggleBookmark}>
                            {bookmarked ? <BookmarkCheck size={18} aria-hidden="true"/> : <Bookmark size={18} aria-hidden="true"/>}
                        </button>}
                        {settings.shareEnabled && <button type="button" className="pm-report-action-button" aria-label="Share report" title="Share report" onClick={() => void share()}><Share2 size={18} aria-hidden="true"/></button>}
                        {settings.commentsEnabled && <a href="#report-comments" className="pm-report-action-button pm-report-action-link" aria-label={`Go to comments (${comments.length})`} title="Comments">
                            <MessageCircle size={18} aria-hidden="true"/><span>{commentCountLabel}</span>
                        </a>}
                    </div>);
    const sourceList = (article.sources?.length ? <section className="pm-report-section"><h2>{settings.sourceTitle}</h2>{article.sources.map(source => <div key={source.url}><p><a href={applicationUrl(source.url)} target="_blank" rel="noopener noreferrer">{source.sourceId && `[${source.sourceId}] `}{source.reportTitle ? `${source.title} — ${source.reportTitle}` : source.title}</a></p>{source.description && <p>{source.description}</p>}</div>)}</section> : null);
    const commentsSection = (settings.commentsEnabled && <section className={member ? 'pm-report-comments pm-post-comments-panel pm-scenario-discussion-panel' : 'pm-report-comments pm-post-comments-panel'} id="report-comments" aria-labelledby="report-comments-title">
        <CommentThreadHeading count={comments.length} id="report-comments-title"/>
        {currentUser ? <>
            <CommentComposer key={`trend-comment-${slug}`} avatarName={currentUser.name || 'Member'} avatarSrc={currentUser.avatar_path ?? null}
                canInteract onJoin={() => {}} allowMedia={false} maxLength={2000} onSubmitText={submitComment}/>
            {[...comments].reverse().map(comment => <CommentThreadEntry key={comment.id}
                authorName={comment.author.name} avatarSrc={comment.author.avatar_path} createdAt={comment.created_at} body={comment.text}/>)}
            {!comments.length && <p className="pm-empty">No comments yet. Start the conversation.</p>}
        </> : <div className="pm-report-comment-login"><Link href={applicationUrl("/login")} className="pm-guide-button is-outline">Log in to comment</Link></div>}
    </section>);
    const relatedSection = (settings.relatedEnabled && <nav className="pm-report-related" aria-labelledby="report-related-title">
                    <h2 id="report-related-title">{settings.relatedTitle}</h2>
                    <ul>{related.map(report => <li key={report.slug}><Link href={applicationUrl(trendArticleHref(report.slug))}>{report.title}</Link></li>)}</ul>
                    <Link href={applicationUrl("/pm-trends")}>{settings.allReportsLabel}</Link>
                </nav>);
    const reportContent = <>
                {member && <div className="pm-member-report-heading"><p className="pm-scenario-detail-kicker">Career Trends</p><h1 className="pm-scenario-detail-title">{title}</h1><p className="pm-member-report-lead">{lead}</p></div>}
                {editorialTemplate && hasCover && <TrendCoverImage source={article.hero ?? article.thumbnail} alt={article.imageAlt ?? "Editorial illustration"} className="pm-report-photo pm-editorial-cover" eager omitOnError/>}
                <p className="pm-public-trends-meta"><strong>{article.articleCategoryLabel || article.category}</strong> · {isSample ? 'Sample report' : (article.articleType ? `${article.articleType} · ${article.classification}` : article.classification)}{article.geography?.length ? ` · ${article.geography.join(', ')}` : ''} · {article.readMinutes} min read</p>
                <div className="pm-report-head-row">
                    <p className="pm-public-trends-meta pm-report-publication">Published on PMwaypoint {article.date}{editorialTemplate && article.eventDate && <> · Original event / report: {article.eventDate}</>}{!editorialTemplate && !member && article.sources?.length ? <> · Source: {article.sources.map((source, index) => <span key={source.url}>{index ? ', ' : ''}<a href={applicationUrl(source.url)} target="_blank" rel="noopener noreferrer">{source.title}</a></span>)}</> : null}</p>
                    {!member && actions}
                </div>
                {!member && actionStatus && <p className="pm-public-trends-meta" role="status">{actionStatus}</p>}
                {editorialTemplate && !!article.tags?.length && <div className="pm-trend-badges" aria-label="Article tags">{article.tags.map(tag => <span key={tag} className="pm-trend-badge is-muted">{tag}</span>)}</div>}
                {!editorialTemplate && (article.classification==='AI Analysis'&&!article.sample?<TrendCoverImage source={article.hero ?? article.thumbnail} alt={article.imageAlt ?? "Project management report illustration"} className="pm-report-photo" eager/>:<HomePhoto photo={fallback} source={article.hero ?? article.thumbnail} alt="Project management report illustration" className="pm-report-photo" eager/>)}
                <div className="pm-report-body">
                    {!editorialTemplate && article.intro && <p>{article.intro}</p>}
                    {!editorialTemplate && article.sections?.map((section, index) => <section className="pm-report-section" key={index}>
                        {section.title && <h2>{section.title}</h2>}
                        {section.text && <p>{section.text}</p>}
                        {section.image && <HomePhoto photo={fallback} source={section.image} alt={section.imageAlt ?? ''} className="pm-report-photo"/>}
                        {section.chart && <img className="pm-report-chart" src={applicationUrl(section.chart)} alt={section.imageAlt || section.title || 'Report chart'} loading="lazy"/>}
                        {section.bullets && <ul>{section.bullets.map((item, i) => <li key={i}>{item}</li>)}</ul>}
                    </section>)}
                    {!editorialTemplate && article.eventDate && <p className="pm-public-trends-meta">Original event / report date: {article.eventDate}</p>}
                    {article.bodyHtml && <div className="pm-report-markdown" dangerouslySetInnerHTML={{__html: article.bodyHtml}}/>}
                    {(!member || editorialTemplate) && sourceList}
                    {!editorialTemplate && !!article.tags?.length && <div className="pm-trend-badges" aria-label="Article tags">{article.tags.map(tag => <span key={tag} className="pm-trend-badge is-muted">{tag}</span>)}</div>}
                </div>
                <aside className="pm-report-notice">
                    <strong>{isSample ? settings.sampleNoticeTitle : settings.noticeTitle}</strong>
                    <p>{isSample ? settings.sampleNoticeText : settings.noticeText}</p>
                </aside>
                {member && actions}
                {member && actionStatus && <p className="pm-public-trends-meta" role="status">{actionStatus}</p>}
    </>;

    if (member) return <div className="pm-member-report-workspace">
        <Link href={applicationUrl("/pm-trends")} className="pm-back pm-member-report-back"><ArrowLeft size={17} aria-hidden="true"/> All reports</Link>
        <div className={`pm-two-column pm-scenario-detail-layout pm-member-report-layout${!sidebarSources && !settings.relatedEnabled ? ' is-single-column' : ''}`}>
            <div className="pm-scenario-main-col pm-post-discussion pm-scenario-discussion">
                <article className="pm-panel pm-scenario-detail-article pm-report-reading">{reportContent}</article>
                {commentsSection}
            </div>
            {(sidebarSources || settings.relatedEnabled) && <aside className="pm-scenario-sidebar-col" aria-label="Report information">
                {sidebarSources ? <section className="pm-sidebar-card pm-member-report-sources"><h3>{settings.sourceTitle}</h3><nav className="pm-topics-nav-list" aria-label="Report sources">{article.sources?.map(source => <div key={source.url}><a className="pm-topic-nav-item" href={applicationUrl(source.url)} target="_blank" rel="noopener noreferrer"><span>{source.reportTitle || source.title}{source.reportTitle && <> · {source.title}</>}</span><ChevronRight size={16} aria-hidden="true"/></a>{source.description && <p className="pm-member-report-source-note">{source.description}</p>}</div>)}</nav></section> : null}
                {settings.relatedEnabled && <section className="pm-sidebar-card pm-scenario-related-card"><h3>{settings.relatedTitle}</h3><nav className="pm-topics-nav-list" aria-label="Related reports">{related.map(report => <Link className="pm-topic-nav-item" key={report.slug} href={applicationUrl(trendArticleHref(report.slug))}><span>{report.title}</span><ChevronRight size={16} aria-hidden="true"/></Link>)}</nav><Link href={applicationUrl("/pm-trends")} className="pm-member-report-all">{settings.allReportsLabel}</Link></section>}
            </aside>}
        </div>
    </div>;

    return <>
        <Head title={title}><meta name="description" content={lead}/></Head>
        <div className="pm-public-trends-wrap pm-report-main">
            <article className="pm-report-reading">
                {reportContent}
                {!member && commentsSection}
                {!member && relatedSection}
            </article>
        </div>
    </>;
}

export default function Show({ article, related, settings, pageTitle }: Props) {
    const { memberShell } = usePage<{ memberShell?: import('@/types/dashboard').DashboardShellData | null }>().props;
    if (memberShell) return <MemberDashboardLayout dashboard={memberShell}>
        <Head title={article.articleTitle || article.title}><meta name="description" content={article.articleLead || article.summary}/></Head>
        <div className="pm-member-trends pm-member-public-content pm-public-trends-page pm-public-trends-detail">
            <ReportDetail key={article.slug} article={article} related={related} settings={settings} member/>
        </div>
    </MemberDashboardLayout>;
    return <PublicLayout siteLayout homePrototype guideLayout active="/pm-trends" banner={{title: article.articleTitle || article.title, description: article.articleLead || article.summary, parents: [{label: pageTitle, href: '/pm-trends'}], currentLabel: 'Report', titleId: 'pm-report-title'}}>
        <div className="pm-public-trends-page pm-public-trends-detail pm-guide-public-shell">
            <LegacyPageHeading><section className="pm-terms-banner" aria-labelledby="pm-report-title"><div className="pm-public-trends-wrap"><nav className="pm-terms-breadcrumb" aria-label="Breadcrumb"><Link href={applicationUrl("/")}>Home</Link><span aria-hidden="true">/</span><Link href={applicationUrl("/pm-trends")}>{pageTitle}</Link><span aria-hidden="true">/</span><span aria-current="page">Report</span></nav><h1 id="pm-report-title">{article.articleTitle || article.title}</h1><p>{article.articleLead || article.summary}</p></div></section></LegacyPageHeading>
            <ReportDetail key={article.slug} article={article} related={related} settings={settings}/></div>
    </PublicLayout>;
}
