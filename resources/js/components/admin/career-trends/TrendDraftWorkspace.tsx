import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { aiFailureMessage } from '@/lib/ai-failure-message';
import { requestKey } from '@/lib/request-key';
import { TrendReportTabs } from './TrendReportTabs';

type Content = { article_meta?: { category: string; articleType: string; geography: string[]; tags: string[]; eventDate: string; readMinutes: number; articleLength: string }; title: string; summary: string; body_markdown: string; source_urls: string[] };
type ResearchDiagnostics = {eligible?:number;minimum?:number;lookback_days?:number;returned_urls?:number;reported_candidates?:number;unmatched_urls?:number;outside_date_window?:number;missing_date?:number;missing_summary?:number;duplicates?:number;domain_filtered?:number;invalid_url?:number;stored_source_unavailable?:number;carried?:number;search_calls?:number;output_limit?:number;output_tokens?:number;truncated?:boolean;format_recovered?:boolean;format_mode?:string};
type GenerationDiagnostics = {template_rule?:string;template_feedback?:string;observed_words?:number;requested_size?:string;returned_size?:string|null;aspect_ratio?:string;stage?:string;reason?:string|null;output_tokens?:number|null;output_limit?:number|null};
type Draft = { optional_cover?: boolean; generation_attempts?:number;generation_diagnostics?:GenerationDiagnostics|null; trend_research_diagnostics?:ResearchDiagnostics|null; trend_quality?:Quality|null;trend_research_attempts?:number;trend_search_calls?:number;trend_research_due_at?:string|null; id: number; status: string; slot_key?: string; title?: string | null; publication_at?: string | null; created_at: string; completed_at?: string | null; error_code?: string | null; cover_status?: string | null; cover_error_code?: string | null; request_status?: string | null; has_payload?: boolean; can_retry?: boolean; retry_at?: string | null; subject_id?: number; subject_type?:string; model?: string; provider?: string };
type Quality = {score:number;minimum:number;notes:string;accuracy:number;credibility:number;relevance:number;originality:number;usefulness:number};
type Detail = {request_status?: string|null; decision_reason?: string | null; duplicate_fields?:string[]; generation_attempts?:number;generation_diagnostics?:GenerationDiagnostics|null; trend_research_diagnostics?:ResearchDiagnostics|null; trend_sources?:Array<{canonical_url:string;publisher:string;published_at:string|null;research_page_date:string|null;rights_status:string}>; trend_quality?:Quality|null; publication_at?: string | null; id: number; status: string; content: Content | null; cover_status?: string | null; error_code?: string | null };
type Page<T> = { data: T[]; next_page_url: string | null; prev_page_url: string | null };
type View = 'drafts' | 'failed' | 'history';
const base = '/admin/ai/career-trends/drafts';
const editorial = '/admin/ai/editorial';
const date = (value: string) => new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
const correcting = (row: Draft) => row.status==='queued' && ['failed','completed'].includes(row.request_status??'');
const qualityHeld = (q?:Quality|null) => !!q && q.score<q.minimum;
const active = (row: Draft) => correcting(row) || row.status==='research_queued' || ['queued','running','researching'].includes(row.request_status ?? row.status) || ['queued','running'].includes(row.cover_status ?? '');
const statusLabel = (status: string) => ({research_queued:'Research queued',researching:'Researching sources',retry_waiting:'Improving research',correcting:'Improving report',quality_review:'Needs quality review',originality_review:'Needs originality review',pending_review:'Ready for review', provider_status_unknown:'Awaiting confirmation',skipped:'No cover', running:'Generating', queued:'Queued', approved:'Approved', failed:'Failed', completed:'Completed', cancelled:'Cancelled', published:'Published', ready:'Ready', unknown:'Awaiting confirmation'} as Record<string,string>)[status] ?? status.replaceAll('_',' ');
const researchErrors:Record<string,string> = {TREND_RESEARCH_ENRICHING:'Gathering additional independent evidence before writing the report.',TREND_RESEARCH_REFRESH:'Refreshing expired or ineligible evidence before writing the report.',PROVIDER_QUOTA_EXHAUSTED:'The assigned provider quota is exhausted. Restore access and test the connection before retrying.',OUTPUT_TRUNCATED:'Report generation reached its output limit. Retry uses a larger allowance and reuses saved evidence.',TREND_SAFETY_TRUNCATED:'The AI safety check reached its output limit. The report remains private until checks pass.',INCOMPLETE_AI_RESPONSE:'Report generation or safety screening ended early. Retry uses saved research; see generation diagnostics when available.',TREND_RESEARCH_PROVIDER_UNSUPPORTED:'Native research currently supports the configured OpenAI Responses connection; Gemini can use manual evidence.',TREND_RESEARCH_MODEL_UNSUPPORTED:'The configured model or credential rejected native web search. Select a compatible model in AI & fallback.',TREND_RESEARCH_PRICE_REQUIRED:'The central AI search tariff is invalid. Ask the administrator to check the AI configuration.',TREND_RESEARCH_OUTCOME_UNKNOWN:'The provider outcome is unknown. Review AI usage before retrying.',TREND_SEARCH_NOT_CONFIGURED:'Web research is not configured. Check the saved AI connection.', TREND_SEARCH_DOMAINS_REQUIRED:'Configure approved publisher domains in Topics & content.', TREND_SEARCH_AUTH_FAILED:'Web search rejected its credential. Check the assigned AI credential and Responses permissions.', TREND_SEARCH_RATE_LIMITED:'Web search rate limited. Research will retry if eligible.', TREND_SEARCH_DAILY_LIMIT:'Daily research request limit reached.', TREND_SEARCH_UNAVAILABLE:'Web research temporarily unavailable.', TREND_RESEARCH_INTERRUPTED:'Research worker was interrupted. Retry the draft.', TREND_RESEARCH_FAILED:'Research failed. Check application logs.', TREND_SEARCH_INCOMPLETE:'The AI search response ended early. Retry uses a larger bounded research allowance.', TREND_SEARCH_NOT_EXECUTED:'The AI did not perform a web search. Check native search compatibility.', TREND_SEARCH_TOOL_LIMIT:'The provider exceeded the configured search call limit. Review the research limits.', TREND_SEARCH_INVALID_OUTPUT:'The AI returned no usable structured evidence. Saved eligible sources are retained for a bounded retry.',TREND_SEARCH_SCHEMA_UNSUPPORTED:'The configured provider rejected strict schema mode. The next eligible retry uses JSON mode with the same source validation.',TREND_SEARCH_CONTENT_REJECTED:'The AI safety system declined the research. Review the saved topic, guidance and source restrictions before requesting a new attempt.', TREND_QUALITY_BELOW_MINIMUM:'The report is below the configured quality threshold. Corrections reuse eligible evidence and address assessment feedback; more research is requested only when needed. Approval remains blocked until the report passes.', TREND_REPEATED_CONTENT:'A headline or summary matched recent content. Review the draft to see what needs correction.', INSUFFICIENT_SOURCES:'Not enough eligible sources yet. Research can retry without publishing unsupported claims.'};
const trendFailure = (code?: string | null) => code === 'TREND_NEWS_STALE' ? 'This news is outside the configured freshness window. Generate a new story before publication.' : code === 'TREND_FALLBACK_NOT_CONFIGURED' ? 'No eligible fallback model is configured. Check the Trend AI connection before retrying.' : code === 'TREND_TEMPLATE_MISMATCH' ? 'The article did not meet the template. Check the headline, summary, required sections, source dates and word limits.' : code === 'TREND_NO_PUBLISH' ? 'Skipped: no credible publishable story was found.' : code === 'TREND_NEEDS_REVIEW' ? 'Editorial review needed: the evidence was incomplete or uncertain.' : code && researchErrors[code] ? researchErrors[code] : code === 'EDITORIAL_NOT_CONFIGURED' ? 'Career Trends generation is not configured. Check the published prompt, approved model pricing and assigned connection.' : aiFailureMessage(code);
const duplicateMessage = (fields: string[]) => `The ${fields.includes('title') && fields.includes('summary') ? 'title and summary match' : fields.includes('title') ? 'title matches' : 'summary matches'} recent approved or published content. Revise the matching content and save the draft, or improve it with AI if available.`;
async function api<T>(path: string, body?: Record<string, unknown>, method = 'POST', signal?: AbortSignal): Promise<T> {
    const response = await fetch(applicationUrl(path), { credentials:'same-origin', cache:'no-store', signal, headers:{Accept:'application/json', ...(body ? {'Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ''} : {})}, ...(body ? {method,body:JSON.stringify(body)} : {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && data.code === 'TREND_REPEATED_CONTENT' && Array.isArray(data.duplicate_fields) && data.duplicate_fields.length) throw new Error(duplicateMessage(data.duplicate_fields));
    if (!response.ok) throw new Error(data.code === 'INSUFFICIENT_SOURCES' && Number.isInteger(data.available) && Number.isInteger(data.minimum) ? `Only ${data.available} eligible verified source(s) available; ${data.minimum} required. Verify more sources or review the saved source policy.` : data.code ? trendFailure(data.code) : response.status >= 500 ? 'Request failed. Check the application logs.' : (Object.values(data.errors ?? {}).flat().join(' · ') || data.message || `Request failed (${response.status}).`));
    return data as T;
}
function ResearchSummary({stats}:{stats:ResearchDiagnostics}) {
    const reasons = ([['unmatched_urls','Unmatched source URLs'],['missing_date','Missing or invalid dates'],['outside_date_window','Outside freshness window'],['domain_filtered','Filtered publishers'],['duplicates','Duplicate URLs'],['missing_summary','Missing evidence summaries'],['invalid_url','Invalid URLs'],['stored_source_unavailable','Stored evidence no longer eligible']] as const).filter(([key])=>(stats[key]??0)>0);
    return <div className="pm-trend-research-summary"><strong>{stats.eligible??0} / {stats.minimum??'—'} required sources collected</strong><small>{stats.returned_urls!==undefined?`${stats.returned_urls} web links returned. `:''}{stats.carried?`${stats.carried} sources reused from earlier attempts. `:''}{stats.lookback_days?`Freshness: ${stats.lookback_days} days.`:''}</small>{stats.reported_candidates!==undefined&&<small>{stats.reported_candidates} structured source candidates returned.</small>}{stats.output_limit!==undefined&&<small>Research output: {stats.output_tokens??0} / {stats.output_limit} tokens.{stats.truncated?' Response truncated; complete eligible sources are retained.':''}{stats.format_recovered?' Complete evidence rows recovered and checked against the source policy.':''}</small>}{reasons.length>0&&<ul>{reasons.map(([key,label])=><li key={key}>{label}: {stats[key]}</li>)}</ul>}</div>;
}
function Countdown({at, timezone, approved}:{at:string;timezone:string;approved:boolean}) {
    const [now,setNow] = useState(Date.now);
    useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()),1000); return () => window.clearInterval(timer);},[]);
    const seconds = Math.max(0,Math.ceil((date(at).getTime()-now)/1000));
    const duration = [Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':');
    return <div className="pm-dc-publication-clock"><small>{date(at).toLocaleString('en-GB',{timeZone:timezone})} ({timezone})</small><strong>{seconds ? `${approved?'Scheduled in':'Approval due in'} ${duration}` : approved?'Publication due':'Awaiting approval'}</strong></div>;
}
function Pill({value}:{value:string}) {return <span className={`pm-daily-state ${['approved','ready','published','completed'].includes(value)?'is-success':['failed','cancelled'].includes(value)?'is-error':'is-info'}`}>{statusLabel(value)}</span>;}

export function TrendDraftWorkspace({coverEnabled,timezone,history=false,initialView='drafts'}:{automaticResearch?:boolean;researchConfigured?:boolean;minimum:number;coverEnabled:boolean;timezone:string;history?:boolean;initialView?:'drafts'|'failed'}) {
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
    const dialog = useRef<HTMLDialogElement>(null);
    const stamp = (value?:string|null) => value ? date(value).toLocaleString('en-GB',{timeZone:timezone}) : '—';

    // One bounded list request at a time; no background polling on inactive tabs.
    useEffect(() => {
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
                timer = window.setTimeout(load,next.data.some(active)?4000:20000);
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
    },[view,page,refresh]);
    async function run(action:()=>Promise<void>) {
        if(locked.current)return;
        locked.current=true;setBusy(true);setError('');setNotice('');
        try {await action();} catch(e){setError(e instanceof Error?e.message:'Request failed.');} finally {locked.current=false;setBusy(false);}
    }
    const reload = () => setRefresh(v=>v+1);
    function changePage(value:number){setRows(null);setPage(value);}
    async function openDraft(id:number){
        const result=await api<Detail>(`${editorial}/${id}`);
        setDraft(result);setContent(result.content);setReason('');if (!dialog.current?.open) dialog.current?.showModal();
    }
    function generate(){void run(async()=>{
        setQueuing(true);
        const key=slot.current??`trend:${requestKey()}`;slot.current=key;
        setPending({key,createdAt:new Date().toISOString()});
        setPage(1);
        try {
            const result = await api<{draft_id:number;status?:string}>(base,{slot_key:key});
            setPending(previous => previous?.key === key ? {...previous,id:result.draft_id,accepted:true} : previous);
            slot.current=null;reload();
            setNotice('Draft queued. The cover will be generated automatically after the report is ready.');
        } catch (failure) {
            setPending(null);reload();throw failure;
        } finally {setQueuing(false);}
    });}
    function action(row:Draft,kind:'retry'|'cover'){void run(async()=>{await api(`${base}/${row.id}/${kind}`,{});reload();setNotice(kind==='cover'?'Cover generation queued.':'Retry queued. Open Drafts to follow generation.');});}
    function releaseRow(row:Draft){
        const auditReason='Administrator released the approved report immediately';
        void run(async()=>{
            await api(`${base}/${row.id}/release`,{reason:auditReason});
            if(draft?.id===row.id) dialog.current?.close();
            reload();
            setNotice('Report released. Open Published & saved reports to view it.');
        });
    }
    function review(kind:'save'|'approve'){
        if(!draft)return;
        const auditReason=reason.trim()||({save:'Administrator edited the Career Trends draft',approve:'Administrator reviewed the report and its evidence'}[kind]);
        void run(async()=>{
            if(kind==='save')await api(`${editorial}/${draft.id}`,{content,reason:auditReason},'PATCH');
            else await api(`${editorial}/${draft.id}/approve`,{reason:auditReason});
            if(kind==='approve') {dialog.current?.close();setDraft(null);setContent(null);setReason('');setNotice('Draft approved. Release is available when the cover is ready or unavailable.');}
            else {await openDraft(draft.id);setNotice('Draft saved. Approval is required again.');}
            reload();
        });
    }
    const current = history ? undefined : rows?.data.find(row=>row.id===draft?.id);
    const dirty = JSON.stringify(content)!==JSON.stringify(draft?.content);
    const liveDraft = current && (['queued','research_queued','researching'].includes(current.status) || (current.generation_attempts??0) > (draft?.generation_attempts??0)) ? current : draft;
    const detailStatus = liveDraft?.status;
    const detailCode = liveDraft?.error_code;
    const duplicateFields = draft?.duplicate_fields ?? [];
    const duplicateBlocked = duplicateFields.length > 0;
    const detailQuality = liveDraft?.trend_quality;
    // Fetch details once when the list signals newly generated content. Never overwrite an edited draft.
    const readyDraftId = draft && !dirty && current?.has_payload && current.status==='pending_review' && (draft.status!==current.status || draft.generation_attempts!==current.generation_attempts || !draft.content) ? draft.id : null;
    useEffect(()=>{
        if(!readyDraftId||!dialog.current?.open)return;
        const controller=new AbortController();
        void api<Detail>(`${editorial}/${readyDraftId}`,undefined,'GET',controller.signal).then(result=>{
            if(controller.signal.aborted||!dialog.current?.open)return;
            setDraft(result);setContent(result.content);setReason('');
        }).catch(()=>{}); // Manual refresh remains available on a failed fetch.
        return ()=>controller.abort();
    },[readyDraftId]);
    const button = (label:string,handler:()=>void,disabled=false,primary=false) => <button type="button" className={`pm-admin-button ${primary?'pm-admin-button-primary':''}`} disabled={busy||disabled} onClick={handler}>{label}</button>;
    return <section className="pm-admin-panel pm-dc-table-panel">
        {history ? <div className="pm-dc-section-heading"><div><h2>Generation run history</h2><p>Research and report-generation attempts, including retries.</p></div></div> : <>
            <TrendReportTabs current={view === 'failed' ? 'failed' : 'drafts'}/>
            <div className="pm-dc-filter-toolbar pm-dc-list-toolbar"><div className="pm-dc-list-actions">{view==='drafts'&&button(queuing?'Queuing…':'Generate test draft',generate,false,true)}<Link className="pm-admin-button" href={applicationUrl("/admin/trend-reports/create")}>Create report</Link>{button('Refresh',reload)}</div></div>
        </>}
        {pollError&&<p role="status" className="pm-admin-error">Live refresh unavailable: {pollError}</p>}
        {error&&!dialog.current?.open&&<p role="alert" className="pm-admin-error">{error}</p>}{notice&&<p role="status" className="pm-admin-notice pm-admin-notice-success">{notice}</p>}
        {!rows&&!pending?<p role="status">Loading reports…</p>:<><div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>{history?'Run':'Report'}</th><th>{history?'Model':'Status'}</th><th>{history?'Status':'Cover'}</th><th>Activity</th><th>Actions</th></tr></thead><tbody>{pending&&!rows?.data.some(row=>row.slot_key===pending.key)&&<tr key={pending.key} aria-busy="true"><td data-label="Report"><strong>Generating report…</strong><small>{pending.id?`#${pending.id} · `:''}Test draft</small></td><td data-label="Status"><span className="pm-dc-generating" role="status">Generating…</span></td><td data-label="Cover"><small>{coverEnabled?'Waiting for report':'Disabled'}</small></td><td data-label="Activity"><small>Created: {stamp(pending.createdAt)}</small><small>Generating…</small></td><td data-label="Actions"><small>Generating…</small></td></tr>}{(rows?.data??[]).map(row=><tr key={row.id}>
            <td data-label={history?'Run':'Report'}><strong>{history?`${row.subject_type==='trend_web_research'?'Research':row.subject_type==='trend_image'?'Image':'Generation'} #${row.id}`:(['researching','research_queued','queued'].includes(row.status)&&!row.has_payload)?'Generating report…':correcting(row)?'Improving report…':row.title??(active(row)?'Generating report…':`Draft #${row.id}`)}</strong><small>{history?`Draft #${row.subject_id}`:`#${row.id} · ${row.slot_key?.startsWith('trend-scheduled:')?'Scheduled':'Test draft'}`}</small>{row.error_code&&<small className={(!history&&(correcting(row)||row.status==='research_queued'||row.status==='pending_review'))?'pm-admin-hint':'pm-admin-error'}>{!history&&correcting(row)?'Automatically improving the report…':!history&&row.status==='research_queued'?'Automatically gathering additional sources…':trendFailure(row.error_code)}</small>}{row.generation_diagnostics?.template_feedback&&<small>{row.generation_diagnostics.template_feedback}</small>}{history&&row.generation_diagnostics&&<small>{row.generation_diagnostics.stage??'Unknown stage'}{row.generation_diagnostics.reason?` · ${row.generation_diagnostics.reason}`:''}</small>}{history&&row.subject_type==='trend_image'&&row.generation_diagnostics?.requested_size&&<small>Requested: {row.generation_diagnostics.requested_size.replace('x',' × ')} px · {row.generation_diagnostics.aspect_ratio}{row.generation_diagnostics.returned_size&&<> · Returned: {row.generation_diagnostics.returned_size.replace('x',' × ')} px</>}</small>}{row.trend_research_diagnostics&&<small>{row.trend_research_diagnostics.eligible??0} / {row.trend_research_diagnostics.minimum??'—'} sources collected</small>}{!!row.trend_research_attempts&&<small>Research attempt {row.trend_research_attempts} · {row.trend_search_calls??0} research requests</small>}{!!row.generation_attempts&&<small>Report generation attempt {row.generation_attempts}</small>}{row.trend_research_due_at&&row.error_code&&<small>Retry after {stamp(row.trend_research_due_at)}</small>}{row.trend_quality&&<small>AI quality: {row.trend_quality.score}/100</small>}</td>
            <td data-label={history?'Model':'Status'}>{history?<><strong>{row.model}</strong><small>{row.provider}</small></>:<Pill value={row.request_status==='provider_status_unknown'?'provider_status_unknown':row.request_status==='running'?'running':correcting(row)?'correcting':['researching','research_queued','queued'].includes(row.status)?'running':row.status==='pending_review'&&qualityHeld(row.trend_quality)?'quality_review':row.status==='pending_review'&&row.error_code==='TREND_REPEATED_CONTENT'?'originality_review':row.status}/>}</td>
            <td data-label={history?'Status':'Cover'}>{history?<Pill value={row.status}/>:<>{coverEnabled||row.cover_status?<Pill value={row.cover_status??(!row.has_payload?'Waiting for report':'Not generated')}/>:<small>Disabled</small>}{row.cover_error_code&&<small className="pm-admin-error">{aiFailureMessage(row.cover_error_code)}</small>}</>}</td>
            <td data-label="Activity"><small>Created: {stamp(row.created_at)}</small>{row.completed_at&&<small>Finished: {stamp(row.completed_at)}</small>}{row.publication_at&&!['failed','cancelled','published'].includes(row.status)&&<Countdown at={row.publication_at} timezone={timezone} approved={row.status==='approved'}/>}</td>
            <td data-label="Actions"><div className="pm-dc-row-actions">{button(history?'View draft':row.has_payload&&row.status==='pending_review'?(qualityHeld(row.trend_quality)||row.error_code==='TREND_REPEATED_CONTENT'?'Review draft':'Review & approve'):row.has_payload&&row.status==='approved'&&(!coverEnabled||row.cover_status==='ready'||(row.optional_cover&&['failed','unknown','skipped'].includes(row.cover_status??'')))?(coverEnabled&&row.cover_status!=='ready'?'Release without cover':'Release'):'Details',()=>history?void run(()=>openDraft(row.subject_id!)):row.has_payload&&row.status==='approved'&&(!coverEnabled||row.cover_status==='ready'||(row.optional_cover&&['failed','unknown','skipped'].includes(row.cover_status??'')))?releaseRow(row):void run(()=>openDraft(row.id)),false,row.has_payload&&row.status==='approved'&&(!coverEnabled||row.cover_status==='ready'||(row.optional_cover&&['failed','unknown','skipped'].includes(row.cover_status??''))))}{!history&&coverEnabled&&row.has_payload&&!qualityHeld(row.trend_quality)&&['pending_review','approved'].includes(row.status)&&(!row.cover_status||row.cover_status==='failed')&&button(row.cover_status==='failed'?'Retry image':'Generate cover',()=>action(row,'cover'))}{!history&&row.can_retry&&button(row.status==='research_queued'?'Retry now':'Retry',()=>action(row,'retry'),!!row.retry_at&&date(row.retry_at).getTime()>Date.now(),true)}</div></td>
        </tr>)}</tbody></table></div>{!pending&&!rows?.data.length&&<p>No {history?'runs':view==='failed'?'failed drafts':'drafts'} found.</p>}{!history&&<div className="pm-dc-actions pm-dc-actions-end">{button('Previous',()=>changePage(page-1),!rows?.prev_page_url)}<span>Page {page}</span>{button('Next',()=>changePage(page+1),!rows?.next_page_url)}</div>}</>}
        {history&&<div className="pm-trend-setup-savebar pm-dc-actions pm-dc-actions-end">{button('Refresh',reload)}{rows&&<>{button('Previous',()=>changePage(page-1),!rows?.prev_page_url)}<span>Page {page}</span>{button('Next',()=>changePage(page+1),!rows?.next_page_url)}</>}</div>}
        <dialog ref={dialog} className="pm-career-settings-dialog pm-dc-editor pm-trend-workspace-dialog" aria-labelledby="trend-dialog-title" onCancel={e=>{if(busy)e.preventDefault();}} onClose={()=>{setError('');setDraft(null);setContent(null);}}><div className="pm-career-settings-dialog-head"><h2 id="trend-dialog-title">{`Report draft #${draft?.id??''}`}</h2>{button('Close',()=>dialog.current?.close())}</div><div className="pm-dc-dialog-body pm-dc-form">
            {error&&<p role="alert" className="pm-admin-error">{error}</p>}
            {draft&&<><Pill value={liveDraft?.request_status==='provider_status_unknown'?'provider_status_unknown':liveDraft?.request_status==='running'?'running':current&&correcting(current)?'correcting':detailStatus==='research_queued'&&detailCode?'retry_waiting':detailStatus==='pending_review'&&qualityHeld(detailQuality)?'quality_review':detailStatus==='pending_review'&&duplicateBlocked?'originality_review':detailStatus??draft.status}/>{(detailCode||duplicateBlocked)&&<p className={detailStatus==='pending_review'||detailStatus==='research_queued'||(current&&correcting(current))?'pm-admin-hint':'pm-admin-error'}>{current&&correcting(current)?'Automatically improving the report…':detailStatus==='research_queued'?'Automatically gathering additional sources…':duplicateBlocked?duplicateMessage(duplicateFields):detailCode==='TREND_REPEATED_CONTENT'&&detailStatus==='pending_review'?'The generation flagged a match in recent drafts. No matching approved or published report currently blocks approval. Review the evidence and originality before approving.':trendFailure(detailCode)}</p>}{(current?current.trend_research_diagnostics:draft.trend_research_diagnostics)&&<ResearchSummary stats={(current?current.trend_research_diagnostics:draft.trend_research_diagnostics)!}/>}{(current?.generation_diagnostics??draft.generation_diagnostics)&&<div className="pm-trend-research-summary"><strong>Report generation diagnostics</strong>{(current?.generation_diagnostics??draft.generation_diagnostics)?.template_feedback&&<p>{(current?.generation_diagnostics??draft.generation_diagnostics)?.template_feedback}</p>}{(current?.generation_diagnostics??draft.generation_diagnostics)?.observed_words!=null&&<small>Previous article body: {(current?.generation_diagnostics??draft.generation_diagnostics)?.observed_words} words</small>}<small>Stage: {(current?.generation_diagnostics??draft.generation_diagnostics)?.stage??'unknown'}{(current?.generation_diagnostics??draft.generation_diagnostics)?.reason?` · ${(current?.generation_diagnostics??draft.generation_diagnostics)?.reason}`:''}</small>{(current?.generation_diagnostics??draft.generation_diagnostics)?.output_tokens!=null&&<small>Stage output: {(current?.generation_diagnostics??draft.generation_diagnostics)?.output_tokens} / {(current?.generation_diagnostics??draft.generation_diagnostics)?.output_limit??'—'} tokens</small>}</div>}{(current?current.trend_quality:draft.trend_quality)&&<p className="pm-admin-hint">AI self-assessment: {(current?current.trend_quality:draft.trend_quality)?.score}/100 (minimum {(current?current.trend_quality:draft.trend_quality)?.minimum}). {(current?current.trend_quality:draft.trend_quality)?.notes}</p>}{draft.decision_reason && <p className="pm-admin-hint">{draft.decision_reason}</p>}{!content?<>{button('Refresh details',()=>void run(()=>openDraft(draft.id)))}{current?.can_retry&&button('Retry now',()=>{dialog.current?.close();action(current,'retry');},false,true)}<p>{current&&active(current)?'Research and generation are continuing automatically. The draft will appear here when ready.':'No generated content is available yet. Review and release become available after generation succeeds.'}</p></>:<>
                {content.article_meta && <p className="pm-admin-hint">{content.article_meta.category} · {content.article_meta.articleType} · {content.article_meta.geography.join(', ')} · {content.article_meta.readMinutes} min read<br/>Event date: {content.article_meta.eventDate} · Tags: {content.article_meta.tags.join(', ')}<br/>Keep the section and citation blocks intact when editing the article.</p>}<fieldset disabled={busy||!!readyDraftId||!['pending_review','approved'].includes(detailStatus??draft.status)} className="pm-dc-form" style={{border:0,padding:0,margin:0,minWidth:0}}><label className="pm-admin-field"><span>Title</span><input aria-invalid={!dirty&&duplicateFields.includes('title')} value={content.title} onChange={e=>setContent({...content,title:e.target.value})}/></label><label className="pm-admin-field"><span>Summary</span><textarea aria-invalid={!dirty&&duplicateFields.includes('summary')} value={content.summary} onChange={e=>setContent({...content,summary:e.target.value})}/></label><label className="pm-admin-field"><span>Report (Markdown)</span><textarea rows={12} value={content.body_markdown} onChange={e=>setContent({...content,body_markdown:e.target.value})}/></label></fieldset>{detailStatus==='pending_review'&&detailCode==='TREND_REPEATED_CONTENT'&&current?.can_retry&&button('Improve with AI',()=>{dialog.current?.close();action(current,'retry');},dirty,true)}{duplicateBlocked&&button('Refresh details',()=>void run(()=>openDraft(draft.id)),dirty)}{qualityHeld(detailQuality)&&<p className="pm-admin-hint">Saved privately. Approval is blocked until the configured assessment threshold is met. {current?.can_retry&&button('Improve report',()=>{dialog.current?.close();action(current,'retry');},false,true)}</p>}<h3>Evidence citations — review before approval</h3>{content.source_urls.map(url=>{const evidence=draft.trend_sources?.find(s=>s.canonical_url===url);return <div key={url}><small style={{overflowWrap:'anywhere'}}><a href={applicationUrl(/^https:\/\//i.test(url)?url:undefined)} target="_blank" rel="noopener noreferrer">{url}</a></small>{evidence&&<small>{evidence.rights_status==='research'?'Automatically discovered · reported publication '+(evidence.published_at?.slice(0,10)??'unknown; check source'):'Manually verified · publication '+(evidence.published_at?.slice(0,10)??'unknown')}</small>}</div>;})}
                {readyDraftId&&button('Refresh details',()=>void run(()=>openDraft(draft.id)))}{!readyDraftId&&['pending_review','approved'].includes(detailStatus??draft.status)&&<>{(detailStatus??draft.status)==='approved'&&coverEnabled&&(current?.cover_status??draft.cover_status)!=='ready'&&!(content.article_meta&&['failed','unknown','skipped'].includes(current?.cover_status??draft.cover_status??''))&&<p className="pm-admin-hint">The report is approved. The cover image is being prepared automatically and the Release button will appear in the table when it is ready.</p>}{(detailStatus??draft.status)==='approved'&&(!coverEnabled||(current?.cover_status??draft.cover_status)==='ready'||(content.article_meta&&['failed','unknown','skipped'].includes(current?.cover_status??draft.cover_status??'')))&&<p className="pm-admin-hint">The report is approved. Close this window and use the Release button from the table to publish it.</p>}{(detailStatus??draft.status)==='pending_review'&&<><label className="pm-admin-field"><span>Review note (optional)</span><input maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><div className="pm-dc-actions pm-dc-actions-end">{button('Save draft',()=>review('save'),!dirty||(reason.trim().length>0&&reason.trim().length<8))}{button('Approve draft',()=>review('approve'),qualityHeld(detailQuality)||duplicateBlocked||dirty||(reason.trim().length>0&&reason.trim().length<8),true)}</div></>}</>}
            </>}</>}
        </div></dialog>
    </section>;
}
