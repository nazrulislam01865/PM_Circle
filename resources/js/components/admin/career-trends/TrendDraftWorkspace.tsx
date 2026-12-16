import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { aiFailureMessage } from '@/lib/ai-failure-message';
import { requestKey } from '@/lib/request-key';
import { ReviewChecklist } from './ReviewChecklist';
import { TrendReportTabs } from './TrendReportTabs';
import { publicationTimestamp } from './schedule';
import { Pencil, RefreshCw, CheckCircle2, Trash2, Eye, ImagePlus, Send, CalendarClock, FlaskConical, ClipboardCheck } from 'lucide-react';
import { ReportRowAction, ReportRowActions } from './ReportRowActions';
import { canReviewInsight, insightReviewListPath, isProviderUnconfirmed } from './reviewState';

type Content = { article_meta?: { category: string; articleType: string; geography: string[]; tags: string[]; eventDate: string; readMinutes: number; articleLength: string; coverEnabled?: boolean }; title: string; summary: string; body_markdown: string; source_urls: string[] };
type ResearchDiagnostics = {eligible?:number;minimum?:number;lookback_days?:number;returned_urls?:number;reported_candidates?:number;unmatched_urls?:number;outside_date_window?:number;missing_date?:number;missing_summary?:number;duplicates?:number;domain_filtered?:number;invalid_url?:number;stored_source_unavailable?:number;previously_unsuitable?:number;carried?:number;search_calls?:number;output_limit?:number;output_tokens?:number;truncated?:boolean;format_recovered?:boolean;format_mode?:string;evidence_mode?:string;stored_added?:number;new_evidence?:number};
type GenerationDiagnostics = {template_rule?:string;template_feedback?:string;observed_words?:number;requested_size?:string;returned_size?:string|null;aspect_ratio?:string;stage?:string;reason?:string|null;cause?:string|null;timeout_seconds?:number|null;http_status?:number|null;output_tokens?:number|null;output_limit?:number|null};
type Draft = { decision_reason?:string|null; optional_cover?: boolean; cover_required?: boolean; generation_attempts?:number;generation_diagnostics?:GenerationDiagnostics|null; trend_research_diagnostics?:ResearchDiagnostics|null; trend_quality?:Quality|null;trend_research_attempts?:number;trend_search_calls?:number;trend_research_due_at?:string|null; id: number; status: string; slot_key?: string; title?: string | null; publication_at?: string | null; created_at: string; completed_at?: string | null; error_code?: string | null; cover_status?: string | null; cover_error_code?: string | null; request_status?: string | null; has_payload?: boolean; can_retry?: boolean; can_delete?: boolean; retry_at?: string | null; subject_id?: number; subject_type?:string; model?: string; provider?: string };
type Quality = {score:number;minimum:number;notes:string;accuracy:number;credibility:number;relevance:number;originality:number;usefulness:number};
type Detail = {body_html?:string|null;can_retry?:boolean;can_delete?:boolean;feature?: string; request_status?: string|null; decision_reason?: string | null; duplicate_fields?:string[]; generation_attempts?:number;generation_diagnostics?:GenerationDiagnostics|null; trend_research_diagnostics?:ResearchDiagnostics|null; trend_sources?:Array<{canonical_url:string;publisher:string;published_at:string|null;research_page_date:string|null;rights_status:string}>; trend_quality?:Quality|null; publication_at?: string | null; id: number; status: string; content: Content | null; cover_status?: string | null; error_code?: string | null };
type Page<T> = { data: T[]; next_page_url: string | null; prev_page_url: string | null };
type View = 'drafts' | 'failed' | 'history';
const base = '/admin/ai/insights/drafts';
const editorial = '/admin/ai/editorial';
const reportList = insightReviewListPath;
const reviewPath = (id:number) => `${reportList}&draft=${id}`;
const date = (value: string) => new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
const correcting = (row: Draft) => row.status==='queued' && ['failed','completed'].includes(row.request_status??'');
const qualityHeld = (q?:Quality|null) => !!q && q.score<q.minimum;
const active = (row: Draft) => correcting(row) || row.status==='research_queued' || ['reserved','queued','running','researching','provider_status_unknown'].includes(row.request_status ?? row.status) || ['queued','running'].includes(row.cover_status ?? '');
const statusLabel = (status: string) => ({research_queued:'Research queued',researching:'Researching sources',retry_waiting:'Improving research',correcting:'Improving report',quality_review:'Needs quality review',originality_review:'Needs originality review',pending_review:'Ready for review', provider_status_unknown:'Awaiting confirmation',skipped:'No cover', running:'Generating', queued:'Queued', approved:'Approved', failed:'Failed', completed:'Completed', cancelled:'Cancelled',no_story:'No publishable story',insufficient_sources:'Insufficient evidence', published:'Published', ready:'Ready', unknown:'Awaiting confirmation'} as Record<string,string>)[status] ?? status.replaceAll('_',' ');
const researchErrors:Record<string,string> = {TOPIC_COOLDOWN:'All configured topics are cooling down. Wait or adjust the topic rotation settings.',TOPIC_POOL_EMPTY:'Add at least one topic or keyword in Insights setup.',TREND_RESEARCH_ENRICHING:'Gathering additional independent evidence before writing the report.',TREND_RESEARCH_REFRESH:'Refreshing expired or ineligible evidence before writing the report.',PROVIDER_QUOTA_EXHAUSTED:'The assigned provider quota is exhausted. Restore access and test the connection before retrying.',OUTPUT_TRUNCATED:'Report generation reached its output limit. Retry uses a larger allowance and reuses saved evidence.',TREND_SAFETY_TRUNCATED:'The AI safety check reached its output limit. The report remains private until checks pass.',INCOMPLETE_AI_RESPONSE:'Report generation or safety screening ended early. Retry uses saved research; see generation diagnostics when available.',TREND_RESEARCH_PROVIDER_UNSUPPORTED:'Live web research requires an OpenAI Responses web-search-compatible connection. Other writers can use eligible verified or configured-feed sources.',TREND_RESEARCH_MODEL_UNSUPPORTED:'The configured model or credential rejected native web search. Select a compatible model in AI & fallback.',TREND_RESEARCH_PRICE_REQUIRED:'The central AI search tariff is invalid. Ask the administrator to check the AI configuration.',TREND_RESEARCH_OUTCOME_UNKNOWN:'The provider outcome is unknown. Review AI usage before retrying.',TREND_SEARCH_NOT_CONFIGURED:'Web research is not configured. Check the saved AI connection.', TREND_SEARCH_DOMAINS_REQUIRED:'Check the global research connection and source settings.', TREND_SEARCH_AUTH_FAILED:'Web search rejected its credential. Check the assigned AI credential and Responses permissions.', TREND_SEARCH_RATE_LIMITED:'Web search rate limited. Research will retry if eligible.', TREND_SEARCH_DAILY_LIMIT:'Daily research request limit reached.', TREND_SEARCH_UNAVAILABLE:'Web research temporarily unavailable.', TREND_RESEARCH_INTERRUPTED:'Research worker was interrupted. Retry the draft.', TREND_RESEARCH_FAILED:'Research failed. Check application logs.', TREND_SEARCH_INCOMPLETE:'The AI search response ended early. Retry uses a larger bounded research allowance.', TREND_SEARCH_NOT_EXECUTED:'The AI did not perform a web search. Check native search compatibility.', TREND_SEARCH_TOOL_LIMIT:'The provider exceeded the configured search call limit. Review the research limits.', TREND_SEARCH_INVALID_OUTPUT:'The AI returned no usable structured evidence. Eligible sources are retained; the next bounded retry uses JSON mode.',TREND_SEARCH_SCHEMA_UNSUPPORTED:'The configured provider rejected strict schema mode. The next eligible retry uses JSON mode with the same source validation.',TREND_SEARCH_CONTENT_REJECTED:'The AI safety system declined the research. Review the saved topic, guidance and source restrictions before requesting a new attempt.', TREND_QUALITY_BELOW_MINIMUM:'The report is below the configured quality threshold. Corrections reuse eligible evidence and address assessment feedback; more research is requested only when needed. Approval remains blocked until the report passes.', TREND_REPEATED_CONTENT:'A headline or summary matched recent content. Review the draft to see what needs correction.', INSUFFICIENT_SOURCES:'Research did not find enough eligible evidence or new corroboration. Review the source count and diagnostics, then retry with fresh evidence.'};
const trendFailure = (code?: string | null) => code === 'INVALID_PUBLICATION_DATE' ? 'Select a future publication date and time.' : code === 'COVER_IMAGE_NOT_READY' ? 'The cover image is not ready. The article is approved but not yet published.' : code === 'PUBLICATION_NOT_DUE' ? 'The scheduled publication time has not arrived.' : code === 'TREND_NEWS_STALE' ? 'This news is outside the configured freshness window. Generate a new story before publication.' : code === 'TREND_FALLBACK_NOT_CONFIGURED' ? 'No eligible fallback model is configured. Check the Trend AI connection before retrying.' : code === 'TREND_TEMPLATE_MISMATCH' ? 'The article did not meet the template. Check the headline, summary, required sections, source dates and word limits.' : code === 'TREND_NO_PUBLISH' ? 'No publishable story was found with the available evidence. Retry with fresh sources if eligible.' : code === 'TREND_NEEDS_REVIEW' ? 'No article was generated because evidence was incomplete or uncertain. Retry with fresh sources if eligible.' : code && researchErrors[code] ? researchErrors[code] : code === 'EDITORIAL_NOT_CONFIGURED' ? 'Career Trends generation is not configured. Check the published prompt, approved model pricing and assigned connection.' : aiFailureMessage(code);
const publicationDue = (at?:string|null) => !at || date(at).getTime() <= Date.now();
const canRelease = (row: Draft, coverEnabled: boolean) => !!row.has_payload && row.status==='approved' && (!coverEnabled || row.cover_required===false || row.cover_status==='ready' || (!!row.optional_cover && ['failed','unknown'].includes(row.cover_status??'')));
const duplicateMessage = (fields: string[]) => `The ${fields.includes('title') && fields.includes('summary') ? 'title and summary match' : fields.includes('title') ? 'title matches' : 'summary matches'} recent approved or published content. Revise the matching content and save the draft, or improve it with AI if available.`;
async function api<T>(path: string, body?: Record<string, unknown>, method = 'POST', signal?: AbortSignal): Promise<T> {
    const response = await fetch(applicationUrl(path), { credentials:'same-origin', cache:'no-store', signal, headers:{Accept:'application/json', ...(body ? {'Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ''} : {})}, ...(body ? {method,body:JSON.stringify(body)} : {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && data.code === 'TREND_REPEATED_CONTENT' && Array.isArray(data.duplicate_fields) && data.duplicate_fields.length) throw new Error(duplicateMessage(data.duplicate_fields));
    if (!response.ok) throw new Error(data.code === 'INSUFFICIENT_SOURCES' && Number.isInteger(data.available) && Number.isInteger(data.minimum) ? `Only ${data.available} eligible verified source(s) available; ${data.minimum} required. Verify more sources or review the saved source policy.` : data.code ? trendFailure(data.code) : response.status >= 500 ? 'Request failed. Check the application logs.' : (Object.values(data.errors ?? {}).flat().join(' · ') || data.message || `Request failed (${response.status}).`));
    return data as T;
}
/** Shared, idempotent admission for test generation and the review workspace. */
export async function queueInsightDraft(slot: {current:string|null}) {
    const key=slot.current??`trend:${requestKey()}`;
    slot.current=key;
    const result=await api<{draft_id:number;status?:string}>(base,{slot_key:key});
    slot.current=null;
    return result;
}
function ResearchSummary({stats}:{stats:ResearchDiagnostics}) {
    const reasons = ([['unmatched_urls','Unmatched source URLs'],['missing_date','Missing or invalid dates'],['outside_date_window','Outside freshness window'],['domain_filtered','Filtered publishers'],['duplicates','Duplicate URLs'],['missing_summary','Missing evidence summaries'],['invalid_url','Invalid URLs'],['stored_source_unavailable','Stored evidence no longer eligible'],['previously_unsuitable','Previously unsuitable evidence excluded']] as const).filter(([key])=>(stats[key]??0)>0);
    return <div className="pm-trend-research-summary"><strong>{stats.eligible??0} / {stats.minimum??'—'} required sources collected</strong><small>{stats.returned_urls!==undefined?`${stats.returned_urls} web links returned. `:''}{stats.carried?`${stats.carried} sources reused from earlier attempts. `:''}{stats.lookback_days?`Freshness: ${stats.lookback_days} days.`:''}</small>{!!stats.stored_added&&<small>{stats.stored_added} relevant stored sources added.</small>}{stats.new_evidence!==undefined&&<small>{stats.new_evidence} new sources found for the evidence correction.</small>}{stats.evidence_mode==='stored'&&<small>Using verified or configured-feed evidence only (no live search).</small>}{stats.format_mode&&<small>Research format: {stats.format_mode}.</small>}{stats.reported_candidates!==undefined&&<small>{stats.reported_candidates} structured source candidates returned.</small>}{stats.output_limit!==undefined&&<small>Research output: {stats.output_tokens??0} / {stats.output_limit} tokens.{stats.truncated?' Response truncated; complete eligible sources are retained.':''}{stats.format_recovered?' Complete evidence rows recovered and checked against the source policy.':''}</small>}{reasons.length>0&&<ul>{reasons.map(([key,label])=><li key={key}>{label}: {stats[key]}</li>)}</ul>}</div>;
}
function Countdown({at, timezone, approved}:{at:string;timezone:string;approved:boolean}) {
    const [now,setNow] = useState(Date.now);
    useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()),1000); return () => window.clearInterval(timer);},[]);
    const seconds = Math.max(0,Math.ceil((date(at).getTime()-now)/1000));
    const duration = [Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':');
    return <div className="pm-dc-publication-clock"><small>{date(at).toLocaleString('en-GB',{timeZone:timezone})} ({timezone})</small><strong>{seconds ? `${approved?'Scheduled in':'Approval due in'} ${duration}` : approved?'Publication due':'Awaiting approval'}</strong></div>;
}
function Pill({value}:{value:string}) {return <span className={`pm-daily-state ${['approved','ready','published','completed'].includes(value)?'is-success':['failed','cancelled','no_story','insufficient_sources'].includes(value)?'is-error':'is-info'}`}>{statusLabel(value)}</span>;}

export function TrendDraftWorkspace({coverEnabled,timezone,history=false,initialView='drafts',reviewId=null}:{automaticResearch?:boolean;researchConfigured?:boolean;minimum:number;coverEnabled:boolean;timezone:string;history?:boolean;initialView?:'drafts'|'failed';reviewId?:number|null}) {
    const view: View = history?'history':initialView;
    const [page,setPage] = useState(1);
    const [rows,setRows] = useState<Page<Draft>|null>(null);
    const [refresh,setRefresh] = useState(0);
    const [busy,setBusy] = useState(false);
    const locked = useRef(false);
    const [error,setError] = useState('');
    const [pollError,setPollError] = useState('');
    const [notice,setNotice] = useState('');
    const slot = useRef<string|null>(null);
    const [queuing,setQueuing] = useState(false);
    const [pending,setPending] = useState<{key:string;createdAt:string;id?:number;accepted?:boolean}|null>(null);
    const [draft,setDraft] = useState<Detail|null>(null);
    const [content,setContent] = useState<Content|null>(null);
    const [reason,setReason] = useState('');
    const [checks,setChecks] = useState<string[]>([]);
    const [publicationMode,setPublicationMode] = useState<'immediate'|'schedule'>('immediate');
    const [publicationAt,setPublicationAt] = useState('');
    const [publicationTouched,setPublicationTouched] = useState(false);
    const [coverUnavailable,setCoverUnavailable] = useState(false);
    const [editing,setEditing] = useState(false);
    const editor = useRef<HTMLFieldSetElement>(null);
    useEffect(()=>{if(editing)editor.current?.scrollIntoView({block:'nearest'});},[editing]);
    const stamp = (value?:string|null) => value ? date(value).toLocaleString('en-GB',{timeZone:timezone}) : '—';

    // One bounded list request at a time; no background polling on inactive tabs.
    useEffect(() => {
        if (reviewId) return;
        let stopped = false;
        let timer: number | undefined;
        const controller = new AbortController();
        async function load() {
            if (document.visibilityState !== 'visible') { timer = window.setTimeout(load,20000); return; }
            try {
                const next = await api<Page<Draft>>(`${base}?view=${view}&page=${page}`,undefined,'GET',controller.signal);
                if (stopped) return;
                setRows(next);setPollError('');
                setPending(previous => previous && (next.data.some(row => row.slot_key === previous.key) || (previous.accepted && page === 1)) ? null : previous);
                // Slow idle refresh discovers scheduler activity; active work refreshes quickly.
                timer = window.setTimeout(load,next.data.some(row=>active(row)&&!isProviderUnconfirmed(row))?4000:20000);
            } catch(e) {
                if (stopped) return;
                setPollError(e instanceof Error ? e.message : 'Could not refresh status.');
                timer = window.setTimeout(load,30000);
            }
        }
        function resume() {if (document.visibilityState==='visible') {setRefresh(v=>v+1);}}
        function start() {if(document.visibilityState==='visible') void load(); else timer=window.setTimeout(start,20000);}
        document.addEventListener('visibilitychange',resume); start();
        return () => {stopped=true;controller.abort();window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
    },[view,page,refresh,reviewId]);
    async function run(action:()=>Promise<void>) {
        if(locked.current)return;
        locked.current=true;setBusy(true);setError('');setNotice('');
        try {await action();} catch(e){setError(e instanceof Error?e.message:'Request failed.');} finally {locked.current=false;setBusy(false);}
    }
    const reload = () => setRefresh(v=>v+1);
    function changePage(value:number){setRows(null);setPage(value);}
    async function openDraft(id:number){
        const result=await api<Detail>(`${editorial}/${id}`);
        if(result.feature!=='trend_draft') throw new Error('Insights draft is unavailable.');
        setDraft(result);setContent(result.content);setReason('');setChecks([]);setEditing(false);setCoverUnavailable(false);setPublicationTouched(false);
        const planned=result.publication_at?date(result.publication_at):null;
        const future=planned&&planned.getTime()>Date.now();
        setPublicationMode(future?'schedule':'immediate');
        const parts=planned?new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(planned):[];
        const part=(type:string)=>parts.find(p=>p.type===type)?.value??'';
        setPublicationAt(future?`${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`:'');
    }
    useEffect(()=>{if(reviewId)void run(()=>openDraft(reviewId));},[reviewId]);
    function goReview(id:number){router.visit(applicationUrl(reviewPath(id)));}
    function generate(){void run(async()=>{
        setQueuing(true);
        const key=slot.current??`trend:${requestKey()}`;slot.current=key;
        setPending({key,createdAt:new Date().toISOString()});
        setPage(1);
        try {
            const result = await queueInsightDraft(slot);
            setPending(previous => previous?.key === key ? {...previous,id:result.draft_id,accepted:true} : previous);
            slot.current=null;reload();
            if(reviewId){router.visit(applicationUrl(reportList));return;}
            setNotice('Draft queued. '+(coverEnabled?'The cover will be generated automatically after the report is ready.':'Review the report when generation finishes.'));
        } catch (failure) {
            setPending(null);reload();throw failure;
        } finally {setQueuing(false);}
    });}
    function deleteDraft(id:number) {
        if (!window.confirm('Delete this draft from the report lists? Planned publication will be cancelled. AI usage and any unresolved provider reservation will be retained.')) return;
        void run(async()=>{await api(`${base}/${id}`,{},'DELETE');if(reviewId){router.visit(applicationUrl(reportList));return;}reload();setNotice('Draft deleted.');});
    }
    function action(row:Pick<Draft,'id'>,kind:'retry'|'cover'){void run(async()=>{await api(`${base}/${row.id}/${kind}`,{});if(reviewId)await openDraft(row.id);reload();setNotice(kind==='cover'?'Cover generation queued.':'Retry queued. Open Review & publishing to follow generation.');});}
    function releaseRow(row:Pick<Draft,'id'>){
        const auditReason='Administrator released the approved report immediately';
        void run(async()=>{
            await api(`${base}/${row.id}/release`,{reason:auditReason});
            if(reviewId) await openDraft(row.id);
            reload();
            setNotice('Report released. Open Reports to view it.');
        });
    }
    function review(kind:'save'|'approve'){
        if(!draft || (kind==='approve' && (!canReviewInsight({...draft,has_payload:!!draft.content}) || checks.length!==4)))return;
        if(kind==='approve' && publicationMode==='schedule' && !(publicationTimestamp(publicationAt,timezone)>Date.now())){setError('Select a future publication date and time.');return;}
        const auditReason=reason.trim()||({save:'Administrator edited the Career Trends draft',approve:'Administrator reviewed the report and its evidence'}[kind]);
        void run(async()=>{
            if(kind==='save')await api(`${editorial}/${draft.id}`,{content,reason:auditReason},'PATCH');
            else {
                const result=await api<{status:string;release_code?:string}>(`${editorial}/${draft.id}/approve`,{reason: `${auditReason.slice(0,370)} | Editor confirmed: source links, headline, key takeaway (if present) and AI disclosure.`,editorial_checks:checks,publication_mode:publicationMode,...(publicationMode==='schedule'?{publication_at:publicationAt}:{})});
                if(result.release_code){await openDraft(draft.id);setError(`Draft approved but not published: ${trendFailure(result.release_code)}`);reload();return;}
                await openDraft(draft.id);setNotice(result.status==='published'?'Article published.':'Draft approved for scheduled publication.');
            }
            if(kind==='save') {await openDraft(draft.id);setNotice('Draft saved. Approval is required again.');}
            reload();
        });
    }
    const dirty = !!draft && JSON.stringify(content)!==JSON.stringify(draft.content);
    const canLeaveReview=()=>!(dirty||checks.length||publicationTouched||reason)||window.confirm('Discard unsaved review changes?');
    function cancelReview(){if(canLeaveReview())router.visit(applicationUrl(reportList));}
    useEffect(()=>{if(!dirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);
    const detailStatus = draft?.status;
    const reviewable = !!draft && canReviewInsight({...draft, has_payload: !!draft.content});
    const awaitingProvider = !!draft && isProviderUnconfirmed(draft);
    const detailCode = draft?.error_code;
    const duplicateFields = draft?.duplicate_fields ?? [];
    const duplicateBlocked = duplicateFields.length > 0;
    const detailQuality = draft?.trend_quality;
    const releaseReady = !!draft && (!coverEnabled||content?.article_meta?.coverEnabled===false||draft.cover_status==='ready'||(!!content?.article_meta&&['failed','unknown'].includes(draft.cover_status??'')));
    const reviewActive = !!draft && (['queued','research_queued','researching'].includes(draft.status)||['queued','running'].includes(draft.request_status??'')||['queued','running'].includes(draft.cover_status??''));
    // Only refresh an active review, never replace an editor's input or checklist.
    useEffect(()=>{
        if(!reviewId||!reviewActive||awaitingProvider||dirty||editing||checks.length||busy||reason||publicationTouched)return;
        const timer=window.setTimeout(()=>{if(document.visibilityState==='visible')void run(()=>openDraft(reviewId));else setRefresh(v=>v+1);},4000);
        return()=>window.clearTimeout(timer);
    },[reviewId,reviewActive,awaitingProvider,dirty,editing,checks.length,busy,reason,publicationTouched,draft,refresh]);
    const button = (label:string,handler:()=>void,disabled=false,primary=false) => <button type="button" className={`pm-admin-button ${primary?'pm-admin-button-primary':''}`} disabled={busy||disabled} onClick={handler}>{label}</button>;
    if(!reviewId)return <section className="pm-admin-panel pm-dc-table-panel pm-insight-report-list">
        {history ? <div className="pm-dc-section-heading"><div><h2>Generation run history</h2><p>Research and report-generation attempts, including retries.</p></div>{button('Refresh',reload)}</div> : <>
            <TrendReportTabs current={view === 'failed' ? 'failed' : 'drafts'}/>
            {view==='drafts'&&<p className="pm-admin-hint">New reports appear here automatically. When a report is ready, select the Review &amp; approve action to review its content and publish or schedule it.</p>}
            {view==='drafts'&&<div className="pm-insight-queue-toolbar"><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy} onClick={generate}><FlaskConical size={16}/>{queuing?'Queuing…':'Generate test report'}</button></div>}
        </>}
        {pollError&&<p role="status" className="pm-admin-error">Live refresh unavailable: {pollError}</p>}
        {error&&<p role="alert" className="pm-admin-error">{error}</p>}{notice&&<p role="status" className="pm-admin-notice pm-admin-notice-success">{notice}</p>}
        {!rows&&!pending?<p role="status">Loading reports…</p>:<><div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>{history?'Run':'Report'}</th><th>{history?'Model':'Status'}</th><th>{history?'Status':'Cover'}</th><th>Activity</th><th>Actions</th></tr></thead><tbody>{pending&&!rows?.data.some(row=>row.slot_key===pending.key)&&<tr key={pending.key} aria-busy="true"><td data-label="Report"><strong>Generating report…</strong><small>{pending.id?`#${pending.id} · `:''}Test draft</small></td><td data-label="Status"><span className="pm-dc-generating" role="status">Generating…</span></td><td data-label="Cover"><small>{coverEnabled?'Waiting for report':'Disabled'}</small></td><td data-label="Activity"><small>Created: {stamp(pending.createdAt)}</small><small>Generating…</small></td><td data-label="Actions"><small>Generating…</small></td></tr>}{(rows?.data??[]).map(row=><tr key={row.id}>
            <td data-label={history?'Run':'Report'}><strong>{history?`${row.subject_type==='trend_web_research'?'Research':row.subject_type==='trend_image'?'Image':'Generation'} #${row.id}`:isProviderUnconfirmed(row)?(row.title??`Draft #${row.id}`):(['researching','research_queued','queued'].includes(row.status)&&!row.has_payload)?'Generating report…':correcting(row)?'Improving report…':row.title??(active(row)?'Generating report…':`Draft #${row.id}`)}</strong><small>{history?`Draft #${row.subject_id}`:`#${row.id} · ${row.slot_key?.startsWith('trend-scheduled:')?'Scheduled':'Test draft'}`}</small>{row.error_code&&<small className={(!history&&(correcting(row)||row.status==='research_queued'||row.status==='pending_review'))?'pm-admin-hint':'pm-admin-error'}>{!history&&correcting(row)?'Automatically improving the report…':!history&&row.status==='research_queued'?'Automatically gathering additional sources…':trendFailure(row.error_code)}</small>}{row.decision_reason&&<small>{row.decision_reason}</small>}{row.generation_diagnostics?.template_feedback&&<small>{row.generation_diagnostics.template_feedback}</small>}{history&&row.generation_diagnostics&&<small>{row.generation_diagnostics.stage??'Unknown stage'}{row.generation_diagnostics.reason?` · ${row.generation_diagnostics.reason}`:''}{row.generation_diagnostics.cause?` · ${row.generation_diagnostics.cause.replaceAll('_',' ').toLowerCase()}`:''}</small>}{history&&row.subject_type==='trend_image'&&row.generation_diagnostics?.requested_size&&<small>Requested: {row.generation_diagnostics.requested_size.replace('x',' × ')} px · {row.generation_diagnostics.aspect_ratio}{row.generation_diagnostics.returned_size&&<> · Returned: {row.generation_diagnostics.returned_size.replace('x',' × ')} px</>}</small>}{row.trend_research_diagnostics&&<small>{row.trend_research_diagnostics.eligible??0} / {row.trend_research_diagnostics.minimum??'—'} sources collected</small>}{!!row.trend_research_attempts&&<small>Research attempt {row.trend_research_attempts} · {row.trend_search_calls??0} research requests</small>}{!!row.generation_attempts&&<small>Report generation attempt {row.generation_attempts}</small>}{row.trend_research_due_at&&row.error_code&&<small>Retry after {stamp(row.trend_research_due_at)}</small>}{row.trend_quality&&<small>AI quality: {row.trend_quality.score}/100</small>}</td>
            <td data-label={history?'Model':'Status'}>{history?<><strong>{row.model}</strong><small>{row.provider}</small></>:<Pill value={row.request_status==='provider_status_unknown'?'provider_status_unknown':row.request_status==='running'?'running':correcting(row)?'correcting':['researching','research_queued','queued'].includes(row.status)?'running':row.status==='pending_review'&&!row.has_payload?'failed':row.status==='pending_review'&&qualityHeld(row.trend_quality)?'quality_review':row.status==='pending_review'&&row.error_code==='TREND_REPEATED_CONTENT'?'originality_review':row.status==='cancelled'&&row.error_code==='INSUFFICIENT_SOURCES'?'insufficient_sources':row.status==='cancelled'&&row.error_code==='TREND_NO_PUBLISH'?'no_story':row.status}/>}</td>
            <td data-label={history?'Status':'Cover'}>{history?<Pill value={row.status}/>:<>{coverEnabled||row.cover_status?<Pill value={row.cover_status??(!row.has_payload&&active(row)?'Waiting for report':'Not generated')}/>:<small>Disabled</small>}{row.cover_error_code&&<small className="pm-admin-error">{aiFailureMessage(row.cover_error_code)}</small>}</>}</td>
            <td data-label="Activity"><small>Created: {stamp(row.created_at)}</small>{row.completed_at&&<small>Finished: {stamp(row.completed_at)}</small>}{row.publication_at&&!['failed','cancelled','published'].includes(row.status)&&<Countdown at={row.publication_at} timezone={timezone} approved={row.status==='approved'}/>}</td>
            <td data-label="Actions"><ReportRowActions>
                {history ? <ReportRowAction icon={Eye} label="View draft" onClick={()=>goReview(row.subject_id!)} disabled={busy||!row.subject_id}/> : <>
                    <ReportRowAction icon={canReviewInsight(row)?ClipboardCheck:row.status==='approved'&&!publicationDue(row.publication_at)?CalendarClock:Eye} label={canReviewInsight(row)?'Review & approve':row.status==='approved'&&!publicationDue(row.publication_at)?'View schedule':'Details'} onClick={()=>goReview(row.id)} disabled={busy}/>
                    {canRelease(row,coverEnabled)&&publicationDue(row.publication_at)&&<ReportRowAction icon={Send} label={coverEnabled&&row.cover_required!==false&&row.cover_status!=='ready'?'Release without cover':'Release'} onClick={()=>releaseRow(row)} disabled={busy}/>}
                    {coverEnabled&&row.cover_required!==false&&row.has_payload&&!qualityHeld(row.trend_quality)&&['pending_review','approved'].includes(row.status)&&(!row.cover_status||row.cover_status==='failed')&&<ReportRowAction icon={ImagePlus} label={row.cover_status==='failed'?'Retry image':'Generate cover'} onClick={()=>action(row,'cover')} disabled={busy}/>}
                    {row.can_retry&&<ReportRowAction icon={RefreshCw} label={['cancelled','failed'].includes(row.status)&&['TREND_NO_PUBLISH','TREND_NEEDS_REVIEW','INSUFFICIENT_SOURCES'].includes(row.error_code??'')?'Retry with fresh evidence':'Retry'} onClick={()=>action(row,'retry')} disabled={busy||(!!row.retry_at&&date(row.retry_at).getTime()>Date.now())}/>}
                    {row.can_delete&&<ReportRowAction icon={Trash2} label="Delete draft" danger disabled={busy} onClick={()=>deleteDraft(row.id)}/>}
                </>}
            </ReportRowActions></td>
        </tr>)}</tbody></table></div>{!pending&&!rows?.data.length&&<p>No {history?'runs':view==='failed'?'failed drafts':'drafts'} found.</p>}{!history&&<div className="pm-dc-actions pm-dc-actions-end">{button('Previous',()=>changePage(page-1),!rows?.prev_page_url)}<span>Page {page}</span>{button('Next',()=>changePage(page+1),!rows?.next_page_url)}</div>}</>}
        {history&&<div className="pm-trend-setup-savebar pm-dc-actions pm-dc-actions-end">{rows&&<>{button('Previous',()=>changePage(page-1),!rows?.prev_page_url)}<span>Page {page}</span>{button('Next',()=>changePage(page+1),!rows?.next_page_url)}</>}</div>}
    </section>;
    return <section className="pm-insight-review-page pm-dc-stack">
        <TrendReportTabs current="drafts" onNavigate={canLeaveReview}/>
        <div className="pm-dc-section-heading">
            <div><h2>{reviewable?'Review Pending AI Insights Draft':'Insights Draft Details'}</h2><p>Draft #{reviewId}</p></div>
            {button('Refresh details',()=>{if((checks.length||publicationTouched||reason)&&!window.confirm('Refresh and reset unsaved review selections?'))return;void run(()=>openDraft(reviewId));},dirty)}
        </div>
        <div className="pm-admin-panel pm-insight-review-body pm-dc-stack">
            {!draft&&!error&&<p role="status">Loading draft…</p>}
            {notice&&<p role="status" className="pm-admin-notice pm-admin-notice-success">{notice}</p>}
            {error&&<p role="alert" className="pm-admin-error">{error}</p>}
            {draft&&<>
                <section className="pm-admin-panel pm-insight-review-heading">
                    <strong>{draft.content?.title??`Draft #${draft.id}`}</strong>
                    <div className="pm-dc-actions"><Pill value={draft.request_status==='provider_status_unknown'?'provider_status_unknown':draft.request_status==='running'?'running':draft.status==='pending_review'&&qualityHeld(detailQuality)?'quality_review':duplicateBlocked?'originality_review':draft.status==='cancelled'&&detailCode==='INSUFFICIENT_SOURCES'?'insufficient_sources':draft.status==='cancelled'&&detailCode==='TREND_NO_PUBLISH'?'no_story':draft.status}/>{detailQuality&&<small>AI self-assessment: {detailQuality.score}/100 (minimum {detailQuality.minimum})</small>}</div>
                    {(detailCode||duplicateBlocked)&&<p className="pm-admin-hint">{duplicateBlocked?duplicateMessage(duplicateFields):trendFailure(detailCode)}</p>}
                    {draft.status==='deleted'&&<p className="pm-admin-hint">Deleted draft. Retained for audit history only; it cannot be published or edited.</p>}{draft.decision_reason&&<p className="pm-admin-hint">{draft.decision_reason}</p>}
                </section>
                {content?<>
                    {reviewable&&<ReviewChecklist checked={checks} onChange={setChecks} disabled={busy||dirty}/>}
                    <section className="pm-dc-stack"><h3>Content Preview</h3><div className="pm-admin-panel pm-insight-preview-content">
                        {draft.cover_status==='ready'&&!coverUnavailable?<img className="pm-insight-draft-cover" src={applicationUrl(`${base}/${draft.id}/cover-preview`)} alt="Draft cover" onError={()=>setCoverUnavailable(true)}/>:<div className="pm-insight-preview-placeholder">{coverUnavailable?'Cover unavailable':draft.cover_status==='queued'||draft.cover_status==='running'?'Preparing cover':'No cover preview'}</div>}
                        <div className="pm-insight-preview-text"><strong>{draft.content?.title}</strong><p className="pm-admin-hint">PMwaypoint AI Newsroom · AI Generated{content.article_meta?.readMinutes?` · ${content.article_meta.readMinutes} min read`:''}</p><p>{draft.content?.summary}</p><p className="pm-admin-hint">Cover: {draft.cover_status??'Not generated'}</p></div>
                    </div></section>
                    <section className="pm-insight-body-preview pm-dc-stack"><h3>Article body</h3>{draft.body_html?<div className="pm-insight-article-text" dangerouslySetInnerHTML={{__html:draft.body_html}}/>:<div className="pm-insight-article-text pm-insight-plain-text">{draft.content?.body_markdown||'No article body available.'}</div>}</section>
                    {content.article_meta&&<p className="pm-admin-hint">{content.article_meta.category} · {content.article_meta.articleType} · {content.article_meta.geography?.join(', ')} · {content.article_meta.readMinutes} min read<br/>Event date: {content.article_meta.eventDate} · Tags: {content.article_meta.tags?.join(', ')}</p>}
                    {editing&&<fieldset ref={editor} disabled={busy||!['pending_review','approved'].includes(draft.status)} className="pm-dc-form pm-insight-edit-fields"><legend>Edit draft</legend><p className="pm-admin-hint">Keep the section and citation blocks intact when editing the article.</p>
                        <label className="pm-admin-field"><span>Title</span><input aria-invalid={!dirty&&duplicateFields.includes('title')} value={content.title} onChange={e=>{setChecks([]);setContent({...content,title:e.target.value});}}/></label>
                        <label className="pm-admin-field"><span>Summary</span><textarea aria-invalid={!dirty&&duplicateFields.includes('summary')} value={content.summary} onChange={e=>{setChecks([]);setContent({...content,summary:e.target.value});}}/></label>
                        <label className="pm-admin-field"><span>Report (Markdown)</span><textarea rows={12} value={content.body_markdown} onChange={e=>{setChecks([]);setContent({...content,body_markdown:e.target.value});}}/></label>
                    </fieldset>}
                    <section className="pm-dc-stack"><h3>Evidence citations</h3>{content.source_urls.map(url=>{const evidence=draft.trend_sources?.find(s=>s.canonical_url===url);return <div key={url} className="pm-insight-evidence"><small>{/^https:\/\//i.test(url)?<a href={url} target="_blank" rel="noopener noreferrer">{url}</a>:url}</small>{evidence&&<small>{evidence.rights_status==='research'?'Automatically discovered · reported publication '+(evidence.published_at?.slice(0,10)??'unknown; check source'):'Manually verified · publication '+(evidence.published_at?.slice(0,10)??'unknown')}</small>}</div>;})}{!content.source_urls.length&&<p className="pm-admin-hint">No source links available.</p>}</section>
                    <section className="pm-dc-stack pm-insight-publishing"><h3>Publishing & Scheduling</h3>
                        {reviewable?<><fieldset className="pm-insight-publish-mode" disabled={busy}><legend>Publish Mode</legend><label className="pm-admin-check-row"><input type="radio" name="insight-publication-mode" checked={publicationMode==='immediate'} onChange={()=>{setPublicationMode('immediate');setPublicationTouched(true);}}/>Publish Immediately</label><label className="pm-admin-check-row"><input type="radio" name="insight-publication-mode" checked={publicationMode==='schedule'} onChange={()=>{setPublicationMode('schedule');setPublicationTouched(true);}}/>Schedule</label></fieldset>
                        {publicationMode==='schedule'&&<label className="pm-admin-field"><span>Schedule date ({timezone})</span><input type="datetime-local" value={publicationAt} onChange={e=>{setPublicationAt(e.target.value);setPublicationTouched(true);}} aria-invalid={!!publicationAt&&!(publicationTimestamp(publicationAt,timezone)>Date.now())} required/>{!!publicationAt&&!(publicationTimestamp(publicationAt,timezone)>Date.now())&&<small role="alert" className="pm-admin-error">Choose a future date and time.</small>}</label>}</>:<p>{draft.status==='deleted'?'Deleted — not scheduled for release':draft.status==='published'?'Published':draft.publication_at?`Scheduled publication: ${stamp(draft.publication_at)} (${timezone})`:'Manual release after approval'}</p>}
                        <p className="pm-admin-hint">Audience: All PMwaypoint users (public Insights). Existing evidence and cover checks apply.</p>
                        {reviewable&&<label className="pm-admin-field"><span>Review note (optional)</span><input maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
                        {detailStatus==='approved'&&<p className="pm-admin-hint">{draft.publication_at&&!publicationDue(draft.publication_at)?'Approved and scheduled. The scheduler will release the article when due and eligible.':releaseReady?'Approved and ready for release.':'Approved. The cover or other publication checks are not yet ready.'}</p>}
                        {reviewable&&checks.length!==4&&<p className="pm-admin-hint">Complete all four editorial checklist items to enable approval.</p>}
                        {qualityHeld(detailQuality)&&<p className="pm-admin-hint">Saved privately. Approval is blocked until the configured assessment threshold is met.</p>}
                    </section>
                </>:<p>{awaitingProvider?'The provider outcome is unconfirmed. Reconcile the existing request before retrying; no report is available for approval. You can delete this draft from the list without settling or resending the provider request.':reviewActive?'Research and generation are continuing automatically. The draft will appear here when ready.':'No generated content is available yet. Review becomes available after generation succeeds.'}</p>}
                {(draft.trend_research_diagnostics||draft.generation_diagnostics||detailQuality)&&<details className="pm-admin-panel pm-feature-disclosure"><summary>Generation diagnostics</summary><div className="pm-feature-disclosure-body">
                    {draft.trend_research_diagnostics&&<ResearchSummary stats={draft.trend_research_diagnostics}/>}
                    {draft.generation_diagnostics&&<div className="pm-trend-research-summary"><strong>Report generation diagnostics</strong>{draft.generation_diagnostics.template_feedback&&<p>{draft.generation_diagnostics.template_feedback}</p>}{draft.generation_diagnostics.observed_words!=null&&<small>Previous article body: {draft.generation_diagnostics.observed_words} words</small>}<small>Stage: {draft.generation_diagnostics.stage??'unknown'}{draft.generation_diagnostics.reason?` · ${draft.generation_diagnostics.reason}`:''}</small>{draft.generation_diagnostics.cause&&<small>Provider outcome: {({CONNECTION_TIMEOUT_OR_TRANSPORT:'Connection timed out or was interrupted',UPSTREAM_HTTP_ERROR:'Upstream HTTP error',MISSING_OR_INVALID_USAGE:'Provider usage could not be verified'} as Record<string,string>)[draft.generation_diagnostics.cause]??'Unknown'}{draft.generation_diagnostics.timeout_seconds?` · ${draft.generation_diagnostics.timeout_seconds}s timeout`:''}{draft.generation_diagnostics.http_status?` · HTTP ${draft.generation_diagnostics.http_status}`:''}</small>}{draft.generation_diagnostics.output_tokens!=null&&<small>Stage output: {draft.generation_diagnostics.output_tokens} / {draft.generation_diagnostics.output_limit??'—'} tokens</small>}</div>}
                    {detailQuality&&<p className="pm-admin-hint">AI self-assessment: {detailQuality.score}/100 (minimum {detailQuality.minimum}). {detailQuality.notes}</p>}
                </div></details>}
            </>}
        </div>
        <div className="pm-insight-sticky-actions pm-dc-actions pm-dc-actions-end">
            {button('Cancel',cancelReview)}
            {draft?.can_delete&&<button type="button" className="pm-admin-button" disabled={busy} onClick={()=>deleteDraft(draft.id)}><Trash2 size={16}/>Delete draft</button>}
            {draft?.can_retry&&!content&&button(['TREND_NO_PUBLISH','TREND_NEEDS_REVIEW','INSUFFICIENT_SOURCES'].includes(detailCode??'')?'Retry with fresh evidence':'Retry now',()=>action(draft,'retry'),false,true)}
            {draft&&content&&['pending_review','approved'].includes(draft.status)&&<>
                {coverEnabled&&content.article_meta?.coverEnabled!==false&&!qualityHeld(detailQuality)&&(!draft.cover_status||draft.cover_status==='failed')&&button(draft.cover_status==='failed'?'Retry image':'Generate cover',()=>action(draft,'cover'),dirty)}
                <button type="button" className="pm-admin-button" disabled={busy} onClick={()=>{if(editing&&dirty&&!window.confirm('Discard unsaved draft edits?'))return;if(editing){setContent(draft.content);setChecks([]);}setEditing(value=>!value);}}><Pencil size={16}/>{editing?'Discard edits':'Edit Draft'}</button>
                {editing&&button('Save draft',()=>review('save'),!dirty||(reason.trim().length>0&&reason.trim().length<8),true)}
                {reviewable&&<><button type="button" className="pm-admin-button" disabled={busy||dirty} onClick={()=>{if(draft.can_retry)action(draft,'retry');else generate();}}><RefreshCw size={16}/>Regenerate AI Draft</button><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy||checks.length!==4||qualityHeld(detailQuality)||duplicateBlocked||dirty||(publicationMode==='schedule'&&!(publicationTimestamp(publicationAt,timezone)>Date.now()))||(reason.trim().length>0&&reason.trim().length<8)} onClick={()=>review('approve')}><CheckCircle2 size={16}/>{publicationMode==='immediate'?'Approve & Publish Now':'Approve & Schedule'}</button></>}
                {draft.status==='approved'&&releaseReady&&publicationDue(draft.publication_at)&&button('Release',()=>releaseRow(draft),dirty,true)}
            </>}
        </div>
    </section>;
}
