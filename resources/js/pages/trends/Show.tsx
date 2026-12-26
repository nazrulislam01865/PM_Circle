import { publicEditorialLabel } from '@/lib/public-editorial-label';
import { applicationUrl } from '@/lib/application-url';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ArrowLeft, Sparkles, Lightbulb, ChartNoAxesCombined } from 'lucide-react';
import { TrendCoverImage } from '@/components/trends/TrendShared';
import { type TrendArticle, type ReaderBlock } from '@/data/pm-trends';
import type { TrendDetailSettings, TrendReaderSettings } from '@/types/public-content';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { InsightActions, InsightByline, InsightLabels, InsightPublication, formatLocalDate, useInsightBookmark } from '@/components/trends/InsightActions';
import { InsightDiscussion, type InsightCommentPage } from '@/components/trends/InsightDiscussion';
import { InsightSidebar, type RelatedInsight } from '@/components/trends/InsightSidebar';
import '../../../css/pm-trends-public.css';
import '../../../css/pm-trends-detail.css';
import '../../../css/pm-insights.css';
import '../../../css/pm-insights-reader-v2.css';
import '../../../css/pm-article-flow.css';

import { SectionIcon } from '@/components/pm/EditorialSectionIcon';
import type insightCopy from '@/data/insights-public.json';

type Props = {readerCopy: typeof insightCopy.reader;article:TrendArticle;related:RelatedInsight[];recommended:RelatedInsight[];trending:string[];comments:InsightCommentPage;subscribed:boolean;settings:TrendDetailSettings;readerSettings?:TrendReaderSettings;pageTitle:string};
type SourceEntry = NonNullable<TrendArticle['readerDocument']>['sources'][number];
const TYPOGRAPHY_MAP: Record<string, string> = {
    'Inter-style sans-serif': 'Inter, system-ui, -apple-system, sans-serif',
    'Humanist sans-serif': 'Optima, Candara, "Noto Sans", sans-serif',
    'Serif editorial': 'Georgia, "Times New Roman", serif',
    'High-readability serif': 'Palatino, "Book Antiqua", Georgia, serif',
};
function safeSourceUrl(value: string): string | null {
    try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
    catch { return null; }
}
function Citations({ids, index, sources, style}: {ids?: string[]; index: Map<string|undefined, number>; sources: Map<string|undefined, SourceEntry>; style?: string}) {
    if (!ids?.length) return null;
    const labelFor = (id: string) => {
        const src = sources.get(id);
        const num = index.get(id) ?? id;
        if (style === 'Clickable publisher attribution' && src?.publisher) return `[${src.publisher}]`;
        if (style === 'Clickable parenthetical author/date' && src?.publisher) {
            const year = src.published_date ? src.published_date.slice(0, 4) : '';
            return year ? `(${src.publisher}, ${year})` : `(${src.publisher})`;
        }
        return `[${num}]`;
    };
    return <span className="pm-insight-reader-citations">{ids.map(id => <a key={id} href={`#insight-source-${id}`} aria-label={`Source ${index.get(id) ?? id}`}>{labelFor(id)}</a>)}</span>;
}

function BlockRenderer({block, index, sourceIndex, sourceById, citationStyle, isFirst}: {block: ReaderBlock; index: number; sourceIndex: Map<string|undefined, number>; sourceById: Map<string|undefined, SourceEntry>; citationStyle?: string; isFirst: boolean}) {
    const ids = 'sourceIds' in block ? block.sourceIds : undefined;
    const cite = <Citations ids={ids} index={sourceIndex} sources={sourceById} style={citationStyle}/>;

    switch (block.type) {
        case 'heading': {
            const Tag = `h${Math.min(Math.max(block.level ?? 2, 2), 4)}` as 'h2'|'h3'|'h4';
            return <Tag id={`insight-block-${index}`}>{block.text}</Tag>;
        }
        case 'paragraph':
            if (block.html) return <div dangerouslySetInnerHTML={{__html: block.html}}/>;
            return <p className={isFirst ? 'pm-insight-introtext' : undefined}>{block.text} {cite}</p>;

        case 'list':
            if (block.ordered) return <><ol>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ol>{cite}</>;
            return <><ul>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>{cite}</>;

        case 'callout':
            return <aside className="pm-insight-reader-callout"><strong><Lightbulb size={18} aria-hidden="true"/> {block.title ?? 'Key takeaway'}</strong><div>{block.text} {cite}</div></aside>;

        case 'stats':
            return <figure className="pm-insight-reader-datafigure"><div className="pm-insight-reader-statgrid">{block.items.map(([value, label], i) =>
                <div key={i} className="pm-insight-reader-statbox"><ChartNoAxesCombined size={18} aria-hidden="true"/><b>{value}</b><span>{label} {cite}</span></div>
            )}</div><figcaption>{block.caption} {cite}</figcaption></figure>;

        case 'chart': {
            const unit = block.unit ?? '%';
            const maxVal = Math.max(unit === '%' ? 100 : 0, ...block.items.map(([, v]) => Math.abs(Number(v) || 0)), 1);
            const ariaLabel = block.items.map(([l, v]) => `${l}: ${v}${unit}`).join('; ');
            const dataTable = <details><summary>View data table</summary>
                <table><thead><tr><th>Measure</th><th>{unit === '$' ? 'Value' : (block.unit || 'Percent')}</th></tr></thead>
                <tbody>{block.items.map(([l, v], i) => <tr key={i}><td>{l}</td><td>{v}{unit}</td></tr>)}</tbody></table>
            </details>;
            const note = (block.note || block.caption) && <figcaption className="pm-insight-reader-small">{[block.note, block.caption].filter(Boolean).join(' ')} {cite}</figcaption>;
            if (block.chartType === 'table') {
                return <figure className="pm-insight-reader-chartbox">
                    <strong>{block.title}</strong>
                    <div className="pm-insight-reader-tablewrap"><table>
                        <thead><tr><th>Measure</th><th>{unit === '$' ? 'Value' : (block.unit || 'Percent')}</th></tr></thead>
                        <tbody>{block.items.map(([l, v], i) => <tr key={i}><td>{l}</td><td>{v}{unit}</td></tr>)}</tbody>
                    </table></div>
                    {note}
                </figure>;
            }
            if (block.chartType === 'pie') {
                const total = block.items.reduce((sum, [, value]) => sum + Number(value), 0);
                let offset = 0;
                return <figure className="pm-insight-reader-chartbox">
                    <strong>{block.title}</strong>
                    <div className="pm-insight-reader-pie" role="img" aria-label={ariaLabel}>
                        <svg viewBox="0 0 120 120" aria-hidden="true">{block.items.map(([,value], i) => {
                            const percent = 100 * Number(value) / total;
                            const start = offset; offset += percent;
                            return percent > 0 ? <circle key={i} className={`newsletter-slice-${i}`} cx="60" cy="60" r="39" fill="none" strokeWidth="36" pathLength="100" strokeDasharray={`${percent} ${100-percent}`} strokeDashoffset={-start} transform="rotate(-90 60 60)"/> : null;
                        })}</svg>
                        <ul>{block.items.map(([label, value],i)=><li className={`newsletter-slice-${i}`} key={i}><span>{label}</span><b>{value}%</b></li>)}</ul>
                    </div>{note}{dataTable}
                </figure>;
            }
            if (block.chartType === 'line' && block.items.length > 1) {
                const width = 600, height = 180, pad = 12;
                const points = block.items.map(([, v], i) => {
                    const x = pad + (i * (width - pad * 2)) / (block.items.length - 1);
                    const ratio = Math.min(1, Math.max(0, (Number(v) || 0) / maxVal));
                    return `${x.toFixed(1)},${(height - pad - ratio * (height - pad * 2)).toFixed(1)}`;
                }).join(' ');
                return <figure className="pm-insight-reader-chartbox">
                    <strong>{block.title}</strong>
                    <div role="img" aria-label={ariaLabel}>
                        <svg className="pm-insight-reader-linechart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
                            <polyline points={points} fill="none" strokeWidth="3"/>
                            {points.split(' ').map((pt, i) => { const [cx, cy] = pt.split(','); return <circle key={i} cx={cx} cy={cy} r="4"/>; })}
                        </svg>
                        <div className="pm-insight-reader-linelabels">{block.items.map(([l], i) => <span key={i}>{l}</span>)}</div>
                    </div>
                    {note}
                    {dataTable}
                </figure>;
            }
            return <figure className="pm-insight-reader-chartbox">
                <strong>{block.title}</strong>
                <div role="img" aria-label={ariaLabel}>
                    {block.items.map(([label, value], i) =>
                        <div key={i} className="pm-insight-reader-barrow">
                            <div className="pm-insight-reader-barlabel"><span>{label}</span><b>{value}{unit}</b></div>
                            <div className="pm-insight-reader-bartrack"><div className="pm-insight-reader-barfill" style={{width: `${Math.min(100, Math.max(0, ((Number(value) || 0) / maxVal) * 100))}%`}}/></div>
                        </div>
                    )}
                </div>
                {note}
                {dataTable}
            </figure>;
        }

        case 'table':
            return <figure className="pm-insight-reader-datafigure"><div className="pm-insight-reader-tablewrap">
                <table>
                    {block.title && <caption>{block.title}</caption>}
                    <thead><tr>{block.headers.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
                    <tbody>{block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
                </table>
            </div><figcaption>{block.caption} {cite}</figcaption></figure>;

        case 'quote':
            return <blockquote className="pm-insight-reader-quote">{block.text}{block.attribution && <cite>{block.attribution}</cite>}{cite}</blockquote>;

        case 'image':
            return <figure className="pm-insight-reader-figure">
                {block.photo && <img src={block.photo} alt={block.alt ?? ''} loading="lazy"/>}
                {block.caption && <figcaption className="pm-insight-reader-small">{block.caption}</figcaption>}
            </figure>;

        case 'code':
            if (block.html) return <div dangerouslySetInnerHTML={{__html: block.html}}/>;
            return <pre><code>{block.text}</code></pre>;

        default:
            return <div className="pm-insight-reader-unsupported">Unsupported content block — editorial review required.</div>;
    }
}

function ReaderBlocks({document, citationStyle}: {document: NonNullable<TrendArticle['readerDocument']>; citationStyle?: string}) {
    if (document.schemaVersion !== 1) return <p>Article content is unavailable. Please contact the editorial team.</p>;
    const sourceIndex = new Map(document.sources.map((source, index) => [source.id, index + 1]));
    const sourceById = new Map(document.sources.map(source => [source.id, source]));
    let isFirstParagraph = true;
    return <div className="pm-insight-reader-blocks">{document.blocks.map((block, index) => {
        const first = block.type === 'paragraph' && isFirstParagraph;
        if (block.type === 'paragraph') isFirstParagraph = false;
        return <div key={index} className={`pm-insight-reader-block pm-insight-reader-block-${block.type}`}>
            <BlockRenderer block={block} index={index} sourceIndex={sourceIndex} sourceById={sourceById} citationStyle={citationStyle} isFirst={first}/>
        </div>;
    })}</div>;
}
function StructuredReportDetail({article,related,comments,settings,readerSettings,readerCopy: c,member}: Props & {member:boolean}) {
    const bookmark = useInsightBookmark(article);
    const [count, setCount] = useState(article.commentCount ?? 0);
    const document = article.readerDocument!;
    const headings = document.blocks.map((block, index) => block.type === 'heading' ? {title:block.text, id:`insight-block-${index}`} : null).filter((item): item is {title:string;id:string} => item !== null);
    const proseStyle = {
        ...(readerSettings?.typography && TYPOGRAPHY_MAP[readerSettings.typography] ? {fontFamily: TYPOGRAPHY_MAP[readerSettings.typography]} : {}),
        ...(readerSettings?.fontSize ? {fontSize: `${Math.min(24, Math.max(14, readerSettings.fontSize))}px`} : {}),
    };
    return <main className={`pm-insight-reader-detail${member ? ' pm-insight-reader-member' : ''}`}>
        <Link className="pm-insight-reader-back" title={settings.allReportsLabel} href={applicationUrl('/insights')}><ArrowLeft size={18}/>{c.back}</Link>
        <header className="pm-insight-reader-head">
            <InsightLabels article={article} publicDetails={!member}/>
            <h1>{article.articleTitle || article.title}</h1>
            <p className="pm-insight-reader-deck">{article.articleLead || article.summary}</p>
            <InsightByline name={c.byline} date={article.publishedAt || article.date} readMinutes={article.readMinutes} note={c.bylineNote}>
                <InsightActions article={article} settings={settings} bookmark={bookmark} detail top count={count}/>
            </InsightByline>
        </header>
        {(article.hero || article.thumbnail) && <figure className="pm-insight-reader-hero"><TrendCoverImage source={article.hero || article.thumbnail} alt={article.imageAlt ?? ''} eager omitOnError/>{article.imageAlt && <figcaption>{article.imageAlt}</figcaption>}</figure>}
        <div className="pm-insight-reader-layout">
            <div className="pm-insight-reader-story">
                <article className="pm-insight-reader-body" style={proseStyle}>
                    <ReaderBlocks document={document} citationStyle={readerSettings?.inlineCitations}/>
                    {!!article.sources?.length && <section id="insight-sources" className="pm-insight-reader-sources"><h2>{settings.sourceTitle}</h2><ol>{article.sources.map(source => <li key={source.url} id={source.sourceId ? `insight-source-${source.sourceId}` : undefined}>{safeSourceUrl(source.url) ? <a href={safeSourceUrl(source.url)!} target="_blank" rel="noopener noreferrer">{source.reportTitle || source.title}</a> : <span>{source.reportTitle || source.title}</span>}{source.title && source.reportTitle && <span> · {source.title}</span>}{source.description && <small>{source.description}</small>}</li>)}</ol></section>}
                    <p className="pm-insight-reader-notice">{settings.noticeText}</p>
                </article>
                <div className="pm-insight-reader-engagement"><InsightActions article={article} settings={settings} bookmark={bookmark} detail count={count}/>{settings.commentsEnabled && <InsightDiscussion title={c.discussion} empty={c.discussionEmpty} slug={article.slug} initial={comments} count={count} onCount={setCount}/>}</div>
            </div>
            <nav className="pm-insight-reader-toc" aria-label="Article contents"><strong>{c.contents}</strong>{headings.map(heading => <a key={heading.id} href={`#${heading.id}`}>{heading.title}</a>)}{!!article.sources?.length && <a href="#insight-sources">{settings.sourceTitle}</a>}</nav>
        </div>
        {settings.relatedEnabled && related.length > 0 && <section className="pm-insight-reader-related"><h2>{settings.relatedTitle}</h2><div>{related.map(item => <Link key={item.slug} href={applicationUrl(`/insights/${encodeURIComponent(item.slug)}`)}><small>{c.relatedLabel} · {formatLocalDate(item.date)}</small><strong>{item.title}</strong><span>{item.readMinutes} min read →</span></Link>)}</div></section>}
    </main>;
}
function ReportDetail({article,related,recommended,trending,comments,subscribed,settings,readerSettings,readerCopy: c,pageTitle,member}:Props & {member: boolean}) {
    const title=article.articleTitle||article.title; const lead=article.articleLead||article.summary;
    const bookmark=useInsightBookmark(article); const [count,setCount]=useState(article.commentCount??0);
    const editorial=Boolean(article.articleType&&!article.sample);
    const proseStyle = {
        ...(readerSettings?.typography && TYPOGRAPHY_MAP[readerSettings.typography] ? { fontFamily: TYPOGRAPHY_MAP[readerSettings.typography] } : {}),
        ...(readerSettings?.fontSize ? { fontSize: `${Math.min(24, Math.max(14, readerSettings.fontSize))}px` } : {}),
    };
    const orderedSources = readerSettings?.sourceList === 'Ordered by publication date' && article.sources
        ? [...article.sources].sort((a, b) => (b.description ?? '').localeCompare(a.description ?? ''))
        : article.sources;
    const sections = editorial && article.readerDocument?.schemaVersion === 1
        ? article.readerDocument.blocks.map((block, index) => ({ title: block.type === 'heading' ? block.text : undefined, id: `insight-block-${index}` })).filter(section => section.title)
        : (article.sections ?? []).map((section, index) => ({ title: section.title, id: `insight-section-${index}` })).filter(section => section.title);
    return <div className={member ? "pm-insight-detail" : "pm-container pm-page pm-insight-detail"}>
        {!member && <nav className="pm-crumbs pm-insight-breadcrumb" aria-label="Breadcrumb">
            <Link href={applicationUrl("/")}>Home</Link><span aria-hidden="true">/</span>
            <Link href={applicationUrl("/insights")}>{pageTitle}</Link><span aria-hidden="true">/</span>
            <span aria-current="page">Article</span>
        </nav>}
        <Link className="pm-insight-back" title={settings.allReportsLabel} href={applicationUrl('/insights')}><ArrowLeft size={16}/>{c.back}</Link>
        <header className="pm-insight-article-header"><InsightLabels article={article} publicDetails={!member}/><h1>{title}</h1><p>{lead}</p>
            <div className="pm-insight-byline"><InsightPublication article={article} detail/><InsightActions article={article} settings={settings} bookmark={bookmark} detail top count={count}/></div>
        </header>
        <div className="pm-insight-detail-grid"><div className="pm-insight-main"><article className="pm-insight-article">
            {(article.hero||article.thumbnail)&&<figure className="pm-insight-cover"><TrendCoverImage source={article.hero||article.thumbnail} alt={article.imageAlt??''} eager omitOnError/>{article.imageAlt&&<figcaption>{article.imageAlt}</figcaption>}</figure>}
            <div className="pm-insight-prose" style={Object.keys(proseStyle).length ? proseStyle : undefined}>
                {!editorial&&article.intro&&<p>{article.intro}</p>}
                {!editorial&&article.sections?.map((section,i)=><section key={i} id={section.title ? `insight-section-${i}` : undefined}>{section.title&&<h2>{section.title}</h2>}{section.text&&<p>{section.text}</p>}{section.image&&<img src={applicationUrl(section.image)} alt={section.imageAlt??''} loading="lazy"/>}{section.chart&&<img src={applicationUrl(section.chart)} alt={section.imageAlt??section.title} loading="lazy"/>}{section.bullets&&<ul>{section.bullets.map((item,j)=><li key={j}>{item}</li>)}</ul>}</section>)}
                {article.eventDate&&<p className="pm-insight-publication">Original event / report date: {article.eventDate}</p>}
                {editorial && article.readerDocument ? <ReaderBlocks document={article.readerDocument} citationStyle={readerSettings?.inlineCitations}/> : article.bodyHtml && <div className="pm-report-markdown" dangerouslySetInnerHTML={{__html:article.bodyHtml}}/>}
                {article.classification==='AI Analysis'&&article.keyTakeaway!==null&&!article.readerDocument?.blocks.some(block => block.type === 'callout')&&<aside className="pm-insight-takeaway"><SectionIcon size={17} icon={c.takeawayIcon} fallback={<Sparkles size={17}/>}/><p><strong>{c.takeawayLabel} </strong>{article.keyTakeaway??article.summary}</p></aside>}
                {!!orderedSources?.length&&<section id="insight-sources"><h2>{settings.sourceTitle}</h2><ol>{orderedSources.map(source=><li key={source.url} id={source.sourceId ? `insight-source-${source.sourceId}` : undefined}>{safeSourceUrl(source.url) ? <a href={safeSourceUrl(source.url)!} target="_blank" rel="noopener noreferrer">{source.reportTitle?`${source.title} — ${source.reportTitle}`:source.title}</a> : <span>{source.reportTitle?`${source.title} — ${source.reportTitle}`:source.title}</span>}{source.description&&<> · {source.description}</>}</li>)}</ol></section>}
                {article.tags?.length? <div className="pm-insight-tags"><span>Topics:</span>{article.tags.filter(tag=>publicEditorialLabel(tag)).map(tag=><span key={tag}>{tag}</span>)}</div>:null}
                <p className="pm-insight-disclaimer"><strong>{article.sample?settings.sampleNoticeTitle:settings.noticeTitle}: </strong>{article.sample?settings.sampleNoticeText:settings.noticeText}</p>
            </div><div className="pm-insight-bottom-actions"><InsightActions article={article} settings={settings} bookmark={bookmark} detail count={count}/></div>
        </article>{settings.commentsEnabled&&<InsightDiscussion title={c.discussion} empty={c.discussionEmpty} slug={article.slug} initial={comments} count={count} onCount={setCount}/>}</div>
        <div className="pm-insight-reader-rail">{(sections.length > 0 || Boolean(article.sources?.length)) && <nav className="pm-insight-reader-contents" aria-label="Article contents"><strong>{c.contents}</strong>{sections.map(section => <a key={section.id} href={`#${section.id}`}>{section.title}</a>)}{Boolean(article.sources?.length) && <a href="#insight-sources">{settings.sourceTitle}</a>}</nav>}<InsightSidebar copy={c} article={article} related={related} recommended={recommended} trending={trending} subscribed={subscribed} showRelated={settings.relatedEnabled} relatedTitle={settings.relatedTitle}/></div></div>
    </div>;
}
export default function Show(props:Props) {
    const {article}=props;const {memberShell}=usePage<{memberShell?:import('@/types/dashboard').DashboardShellData|null}>().props;
    const canonicalPath = applicationUrl(`/insights/${encodeURIComponent(article.slug)}`);
    const canonical = typeof window === 'undefined' ? canonicalPath : new URL(canonicalPath, window.location.origin).href;
    const structuredData = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: article.articleTitle || article.title, description: article.articleLead || article.summary, datePublished: article.publishedAt || article.date, mainEntityOfPage: canonical, ...(article.hero ? { image: article.hero } : {}) }).replace(/</g, '\\u003c');
    const content=<><Head title={article.articleTitle||article.title}><meta name="description" content={article.articleLead||article.summary}/><link rel="canonical" href={canonical}/><meta property="og:type" content="article"/><meta property="og:title" content={article.articleTitle||article.title}/><meta property="og:description" content={article.articleLead||article.summary}/><meta property="og:url" content={canonical}/>{article.hero&&<meta property="og:image" content={article.hero}/>}<script type="application/ld+json" dangerouslySetInnerHTML={{__html:structuredData}}/></Head><div className={`pm-insights pm-public-trends-page pm-insights-detail-page${memberShell ? ' pm-member-trends' : ''}`}>{article.readerDocument?.schemaVersion === 1 && article.articleType && !article.sample ? <StructuredReportDetail key={article.slug} {...props} member={Boolean(memberShell)}/> : <ReportDetail key={article.slug} {...props} member={Boolean(memberShell)}/>}</div></>;
    if(memberShell)return <MemberDashboardLayout dashboard={memberShell} breadcrumbFallback={{title:props.pageTitle, currentLabel:"Article"}}>{content}</MemberDashboardLayout>;
    return <PublicLayout siteLayout homePrototype guideLayout active="/insights">{content}</PublicLayout>;
}
