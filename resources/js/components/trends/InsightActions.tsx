import { readerTopic } from '@/lib/public-editorial-label';
import { applicationUrl } from '@/lib/application-url';
import { Link, usePage } from '@inertiajs/react';
import { Clock3, MessageCircle, Printer, Share2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AiBadge } from '@/components/pm/AiBadge';
import { SaveContentAction } from '@/components/community/SaveContentAction';
import { EngagementActionBar } from '@/components/community/EngagementActionBar';
import { ReactionPicker } from '@/components/home/HomeEngagement';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';
import { trendArticleHref, type TrendArticle } from '@/data/pm-trends';
import type { TrendDetailSettings } from '@/types/public-content';

export type InsightUser = { id: number; name: string; email?: string; avatar_path?: string | null };
export function useInsightUser() { return usePage<{auth?: {user?: InsightUser | null}}>().props.auth?.user ?? null; }
export function insightLogin() { window.location.assign(applicationUrl('/login')); }
export async function insightRequest<T>(path: string, method = 'GET', body?: object): Promise<T> {
    const response = await fetch(applicationUrl(path), {method, credentials:'same-origin', headers: {Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '', 'X-Requested-With':'XMLHttpRequest'}, ...(body ? {body: JSON.stringify(body)} : {})});
    if (!response.ok) {
        const details = response.status === 422 ? await response.json().catch(() => ({})) as {errors?: Record<string,string[]>;message?:string} : {};
        throw new Error(response.status === 422 ? (Object.values(details.errors ?? {})[0]?.[0] ?? details.message ?? 'Please check your information and try again.') : response.status === 429 ? 'Too many requests. Try again shortly.' : response.status === 403 ? 'Not available for your account. Administrators need a member account to save, react or comment.' : response.status === 401 || response.status === 419 ? 'Please sign in again.' : 'Unable to complete this action. Please try again.');
    }
    return response.json() as Promise<T>;
}
export function InsightBadge({label='AI Generated'}: {label?:string}) { return <AiBadge label={label} variant="editorial"/>; }
export function InsightLabels({article}: {article:TrendArticle; publicDetails?:boolean}) {
    const label = readerTopic(article.category, article.tags) ?? readerTopic(article.articleCategoryLabel);
    return <div className="pm-insight-labels">{label && <span className="pm-insight-category">{label}</span>}{article.classification === 'AI Analysis' && <InsightBadge/>}{article.sample && <span>Sample report</span>}</div>; }
export function InsightSources({article}: {article:TrendArticle}) { const titles = [...new Set(article.sources?.map(s=>{try{return new URL(s.url).hostname.replace(/^www\./,'') || s.title;}catch{return s.title;}}) ?? [])]; return <>{titles.length ? titles.join(', ') : 'Not specified'}</>; }
export function formatLocalDate(iso: string, withTime = false): string {
    try {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return withTime
            ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
            : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    } catch { return iso; }
}
export function InsightPublication({article, detail=false}: {article:TrendArticle; detail?:boolean}) {
    if (detail) return <div className="pm-insight-publication pm-insight-publication-detail">
        <span>By {article.classification === 'AI Analysis' ? 'PMwaypoint AI Newsroom' : 'PMwaypoint'}</span>
        <span className="pm-insight-source"><span>Source: <InsightSources article={article}/></span></span>
        <span><Clock3 size={14} aria-hidden="true"/><span>Published {formatLocalDate(article.publishedAt ?? article.date, true)}</span></span>
        <span><Clock3 size={14} aria-hidden="true"/>{article.readMinutes} min read</span>
    </div>;
    return <div className="pm-insight-publication"><span><Clock3 size={14} aria-hidden="true"/>Published: {formatLocalDate(article.date)}</span><span>Source: <InsightSources article={article}/></span></div>;
}
/** The engagement fields shared by Insights and Newsroom articles. `href` is the article's path, which also hosts its endpoints. */
export type EngagedArticle = Pick<TrendArticle,'slug'|'title'|'saved'|'viewerReaction'|'reactionCount'|'commentCount'>;
export function InsightByline({name,date,readMinutes,note,children}: {name:string;date:string;readMinutes:number;note:string;children:ReactNode}) {
    return <div className="pm-insight-reader-byline">
        <div className="pm-insight-reader-author"><span className="pm-insight-reader-avatar" aria-hidden="true">PM</span><span><strong>{name}</strong><small>{formatLocalDate(date)} · {readMinutes} min read · {note}</small></span></div>
        {children}
    </div>;
}
export function useInsightBookmark(article:EngagedArticle, onChanged?: (saved: boolean) => void, href = trendArticleHref(article.slug)) {
    const user=useInsightUser(); const [saved,setSaved]=useState(Boolean(article.saved)); const [busy,setBusy]=useState(false); const [error,setError]=useState('');
    async function toggle() { if (!user) return insightLogin(); if (busy) return; setBusy(true); setError(''); try {const result=await insightRequest<{saved:boolean}>(`${href}/bookmark`,saved?'DELETE':'POST');setSaved(result.saved);onChanged?.(result.saved);} catch(e){setError(e instanceof Error?e.message:'Unable to save.');} finally{setBusy(false);} }
    return {saved,busy,error,toggle};
}
export function InsightActions({article,settings,bookmark,detail=false,top=false,count,href=trendArticleHref(article.slug),subject='insight',print}: {article:EngagedArticle;settings:Pick<TrendDetailSettings,'saveEnabled'|'shareEnabled'|'commentsEnabled'>;bookmark:ReturnType<typeof useInsightBookmark>;detail?:boolean;top?:boolean;count?:number;href?:string;subject?:string;/** Adds a print action with this label. */print?:string}) {
    const user=useInsightUser(); const n=count??article.commentCount??0;
    const save=settings.saveEnabled && <SaveContentAction saved={bookmark.saved} busy={bookmark.busy} onToggle={bookmark.toggle} subject={subject} iconSize={detail?19:15}/>;
    const share=settings.shareEnabled && <SocialShareDialog href={href} title={article.title} trigger={<button type="button" className="pm-home-action"><Share2 size={16}/>{detail&&!top?'Share Article':'Share'}</button>}/>;
    const commentLabel=<><MessageCircle size={16}/>{n} {n===1?'comment':'comments'}</>;
    const comments=settings.commentsEnabled && (detail ? <a className="pm-home-action" href="#report-comments">{commentLabel}</a> : <Link className="pm-home-action" href={applicationUrl(`${href}#report-comments`)}>{commentLabel}</Link>);
    return <><EngagementActionBar className={`pm-insight-actions${top?' is-top':''}`}>
        {top ? <>{save}{share}<button type="button" className="pm-home-action" onClick={()=>window.print()}><Printer size={16}/>Print</button>{comments}</> : <><ReactionPicker endpoint={`${href}/reaction`} initial={article.viewerReaction} total={article.reactionCount??0} canInteract={Boolean(user)} onJoin={insightLogin} label="article"/>{comments}{!detail&&share}{save}{detail&&share}{print&&<button type="button" className="pm-home-action" onClick={()=>window.print()}><Printer size={16}/>{print}</button>}</>}
    </EngagementActionBar>{bookmark.error&&<p className="pm-insight-error" role="alert">{bookmark.error}</p>}</>;
}
