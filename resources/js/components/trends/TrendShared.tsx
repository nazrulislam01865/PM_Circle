import { readerTopic, publicEditorialLabel } from '@/lib/public-editorial-label';
import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { ArrowRight, CalendarDays, Clock3, ExternalLink, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { InsightActions, InsightLabels, InsightPublication, useInsightBookmark } from './InsightActions';
import type { TrendDetailSettings } from '@/types/public-content';
import { type TrendArticle, trendArticleHref } from '@/data/pm-trends';

/** A generated cover must never be silently replaced with a prototype photograph. */
export function TrendCoverImage({source, className='', eager=false, alt='', omitOnError=false}:{source?:string|null;className?:string;eager?:boolean;alt?:string;omitOnError?:boolean}) {
    const [failed,setFailed] = useState<string|null>(null);
    if ((!source || failed===source) && omitOnError) return null;
    if (!source || failed===source) return <div className={`pm-trend-cover-missing ${className}`} role="img" aria-label="Cover image unavailable"><ImageOff size={24} aria-hidden="true"/></div>;
    return <img src={applicationUrl(source)} className={`pm-trend-generated-cover ${className}`} alt={alt} loading={eager?'eager':'lazy'} fetchPriority={eager?'high':undefined} decoding="async" onError={()=>setFailed(source)}/>;
}

export function TrendBadges({ article, articlePage = false }: { article: TrendArticle; articlePage?: boolean }) {
    const topic = readerTopic(article.category, article.tags) ?? readerTopic(article.articleCategoryLabel);
    const classification = publicEditorialLabel(article.classification);
    return <div className="pm-trend-badges">
        {topic && <span className="pm-trend-badge is-blue">{topic}</span>}
        {classification && <span className={`pm-trend-badge ${article.classification === 'AI Analysis' ? 'is-purple' : 'is-muted'}`}>{articlePage && article.classification === 'AI Analysis' ? 'AI Insight' : classification}</span>}
    </div>;
}

export function TrendCard({ article }: { article: TrendArticle }) {
    return <article className="pm-trend-card">
        <Link className="pm-trend-image-link" href={applicationUrl(trendArticleHref(article.slug))} aria-label={`Read ${article.title}`}>
            <TrendCoverImage source={article.thumbnail} alt={article.imageAlt ?? ""}/>
        </Link>
        <div className="pm-trend-card-content">
            <TrendBadges article={article}/>
            <h2><Link href={applicationUrl(trendArticleHref(article.slug))}>{article.title}</Link></h2>
            <p>{article.summary}</p>
            <div className="pm-trend-meta">
                <span><CalendarDays aria-hidden="true"/>{article.listingDate ?? article.date}</span>
                <span><Clock3 aria-hidden="true"/>{article.readMinutes} min read</span>
                <span className={article.classification === 'AI Analysis' ? 'is-ai' : 'is-source'}>
                    {article.classification === 'AI Analysis' ? <Sparkles aria-hidden="true"/> : <ExternalLink aria-hidden="true"/>}
                    {article.attribution}
                </span>
            </div>
        </div>
        <Link className="btn small pm-trend-read" href={applicationUrl(trendArticleHref(article.slug))}>Read More <ArrowRight size={17}/></Link>
    </article>;
}

/** Shared public report row, deliberately independent of the legacy detail/card styling. */
export function TrendReportRow({ article, settings, onBookmarkChanged }: { article: TrendArticle; settings: TrendDetailSettings; onBookmarkChanged?: (saved:boolean)=>void }) {
    const bookmark=useInsightBookmark(article,onBookmarkChanged);
    return <article className="pm-public-trends-row pm-insight-row">
        <Link className="pm-public-trends-image" href={applicationUrl(trendArticleHref(article.slug))} aria-label={`Read ${article.title}`}>
            <TrendCoverImage source={article.thumbnail} alt={article.imageAlt ?? ''}/>
        </Link>
        <div className="pm-public-trends-copy">
            <InsightLabels article={article}/>
            <InsightPublication article={article}/>
            <h2><Link href={applicationUrl(trendArticleHref(article.slug))}>{article.title}</Link></h2>
            <p className="pm-public-trends-summary">{article.summary}</p>
            <div className="pm-insight-row-footer"><InsightActions article={article} settings={settings} bookmark={bookmark}/><Link className="pm-insight-read" href={applicationUrl(trendArticleHref(article.slug))}>Read full story <ArrowRight size={16}/></Link></div>
        </div>
    </article>;
}
