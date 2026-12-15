import { applicationUrl } from '@/lib/application-url';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { TrendCoverImage } from '@/components/trends/TrendShared';
import { type TrendArticle } from '@/data/pm-trends';
import type { TrendDetailSettings } from '@/types/public-content';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { InsightActions, InsightLabels, InsightPublication, useInsightBookmark } from '@/components/trends/InsightActions';
import { InsightDiscussion, type InsightCommentPage } from '@/components/trends/InsightDiscussion';
import { InsightSidebar, type RelatedInsight } from '@/components/trends/InsightSidebar';
import '../../../css/pm-trends-public.css';
import '../../../css/pm-trends-detail.css';
import '../../../css/pm-insights.css';

type Props = {article:TrendArticle;related:RelatedInsight[];recommended:RelatedInsight[];trending:string[];comments:InsightCommentPage;subscribed:boolean;settings:TrendDetailSettings;pageTitle:string};
function ReportDetail({article,related,recommended,trending,comments,subscribed,settings,member}:Props & {member: boolean}) {
    const title=article.articleTitle||article.title; const lead=article.articleLead||article.summary;
    const bookmark=useInsightBookmark(article); const [count,setCount]=useState(article.commentCount??0);
    const editorial=Boolean(article.articleType&&!article.sample);
    return <div className={member ? "pm-insight-detail" : "pm-container pm-page pm-insight-detail"}>
        {!member && <nav className="pm-crumbs pm-insight-breadcrumb" aria-label="Breadcrumb">
            <Link href={applicationUrl("/")}>Home</Link><span aria-hidden="true">/</span>
            <Link href={applicationUrl("/insights")}>Insights</Link><span aria-hidden="true">/</span>
            <span aria-current="page">Article</span>
        </nav>}
        <Link className="pm-insight-back" href={applicationUrl('/insights')}><ArrowLeft size={16}/>Back to Insights</Link>
        <header className="pm-insight-article-header"><InsightLabels article={article}/><h1>{title}</h1><p>{lead}</p>
            <div className="pm-insight-byline"><InsightPublication article={article} detail/><InsightActions article={article} settings={settings} bookmark={bookmark} detail top count={count}/></div>
        </header>
        <div className="pm-insight-detail-grid"><div className="pm-insight-main"><article className="pm-insight-article">
            {(article.hero||article.thumbnail)&&<figure className="pm-insight-cover"><TrendCoverImage source={article.hero||article.thumbnail} alt={article.imageAlt??''} eager omitOnError/>{article.imageAlt&&<figcaption>{article.imageAlt}</figcaption>}</figure>}
            <div className="pm-insight-prose">
                {!editorial&&article.intro&&<p>{article.intro}</p>}
                {!editorial&&article.sections?.map((section,i)=><section key={i}>{section.title&&<h2>{section.title}</h2>}{section.text&&<p>{section.text}</p>}{section.image&&<img src={applicationUrl(section.image)} alt={section.imageAlt??''} loading="lazy"/>}{section.chart&&<img src={applicationUrl(section.chart)} alt={section.imageAlt??section.title} loading="lazy"/>}{section.bullets&&<ul>{section.bullets.map((item,j)=><li key={j}>{item}</li>)}</ul>}</section>)}
                {article.eventDate&&<p className="pm-insight-publication">Original event / report date: {article.eventDate}</p>}
                {article.bodyHtml&&<div className="pm-report-markdown" dangerouslySetInnerHTML={{__html:article.bodyHtml}}/>}
                {article.classification==='AI Analysis'&&article.keyTakeaway!==null&&<aside className="pm-insight-takeaway"><Sparkles size={17}/><p><strong>AI Key Takeaway: </strong>{article.keyTakeaway??article.summary}</p></aside>}
                {!!article.sources?.length&&<section><h2>{settings.sourceTitle}</h2><ul>{article.sources.map(source=><li key={source.url}><a href={applicationUrl(source.url)} target="_blank" rel="noopener noreferrer">{source.reportTitle?`${source.title} — ${source.reportTitle}`:source.title}</a>{source.description&&<> · {source.description}</>}</li>)}</ul></section>}
                {article.tags?.length? <div className="pm-insight-tags"><span>Topics:</span>{article.tags.map(tag=><span key={tag}>{tag}</span>)}</div>:null}
                <p className="pm-insight-disclaimer"><strong>{article.sample?settings.sampleNoticeTitle:settings.noticeTitle}: </strong>{article.sample?settings.sampleNoticeText:settings.noticeText}</p>
            </div><div className="pm-insight-bottom-actions"><InsightActions article={article} settings={settings} bookmark={bookmark} detail count={count}/></div>
        </article>{settings.commentsEnabled&&<InsightDiscussion slug={article.slug} initial={comments} count={count} onCount={setCount}/>}</div>
        <InsightSidebar article={article} related={related} recommended={recommended} trending={trending} subscribed={subscribed} showRelated={settings.relatedEnabled} relatedTitle={settings.relatedTitle}/></div>
    </div>;
}
export default function Show(props:Props) {
    const {article}=props;const {memberShell}=usePage<{memberShell?:import('@/types/dashboard').DashboardShellData|null}>().props;
    const content=<><Head title={article.articleTitle||article.title}><meta name="description" content={article.articleLead||article.summary}/></Head><div className={`pm-insights pm-public-trends-page pm-insights-detail-page${memberShell ? ' pm-member-trends' : ''}`}><ReportDetail key={article.slug} {...props} member={Boolean(memberShell)}/></div></>;
    if(memberShell)return <MemberDashboardLayout dashboard={memberShell} breadcrumbFallback={{title:"Insights", currentLabel:"Article"}}>{content}</MemberDashboardLayout>;
    return <PublicLayout siteLayout homePrototype guideLayout active="/insights">{content}</PublicLayout>;
}
