import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { aiFailureMessage } from '@/lib/ai-failure-message';
import { requestKey } from '@/lib/request-key';
import { TrendReportTabs } from './TrendReportTabs';

type Source = { id: number; publisher: string; canonical_url: string; published_at: string | null };
type Content = { title: string; summary: string; body_markdown: string; source_urls: string[] };
type ResearchDiagnostics = {eligible?:number;minimum?:number;lookback_days?:number;returned_urls?:number;reported_candidates?:number;unmatched_urls?:number;outside_date_window?:number;missing_date?:number;missing_summary?:number;duplicates?:number;domain_filtered?:number;invalid_url?:number;stored_source_unavailable?:number;carried?:number;search_calls?:number;output_limit?:number;output_tokens?:number;truncated?:boolean};
type GenerationDiagnostics = {stage?:string;reason?:string|null;output_tokens?:number|null;output_limit?:number|null};
type Draft = { generation_attempts?:number;generation_diagnostics?:GenerationDiagnostics|null; trend_research_diagnostics?:ResearchDiagnostics|null; trend_quality?:Quality|null;trend_research_attempts?:number;trend_search_calls?:number;trend_research_due_at?:string|null; id: number; status: string; slot_key?: string; title?: string | null; publication_at?: string | null; created_at: string; completed_at?: string | null; error_code?: string | null; cover_status?: string | null; cover_error_code?: string | null; request_status?: string | null; has_payload?: boolean; can_retry?: boolean; retry_at?: string | null; subject_id?: number; subject_type?:string; model?: string; provider?: string };
type Quality = {score:number;minimum:number;notes:string;accuracy:number;credibility:number;relevance:number;originality:number;usefulness:number};
type Detail = { generation_attempts?:number;generation_diagnostics?:GenerationDiagnostics|null; trend_research_diagnostics?:ResearchDiagnostics|null; trend_sources?:Array<{canonical_url:string;publisher:string;published_at:string|null;research_page_date:string|null;rights_status:string}>; trend_quality?:Quality|null; publication_at?: string | null; id: number; status: string; content: Content | null; cover_status?: string | null; error_code?: string | null };
type Page<T> = { data: T[]; next_page_url: string | null; prev_page_url: string | null };
type View = 'drafts' | 'failed' | 'history';
const base = '/admin/ai/career-trends/drafts';
const editorial = '/admin/ai/editorial';
const date = (value: string) => new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
const active = (row: Draft) => (['queued','running','researching'].includes(row.request_status ?? row.status) || (row.status==='research_queued' && (!row.trend_research_due_at || date(row.trend_research_due_at).getTime()<=Date.now()))) || ['queued','running'].includes(row.cover_status ?? '');
const statusLabel = (status: string) => ({research_queued:'Research queued',researching:'Researching sources',retry_waiting:'Waiting to retry',pending_review:'Ready for review', provider_status_unknown:'Awaiting confirmation', running:'Generating', queued:'Queued', approved:'Approved', failed:'Failed', completed:'Completed', cancelled:'Cancelled', published:'Published', ready:'Ready', unknown:'Awaiting confirmation'} as Record<string,string>)[status] ?? status.replaceAll('_',' ');
const researchErrors:Record<string,string> = {OUTPUT_TRUNCATED:'Report generation reached its output limit. Retry uses a larger allowance and reuses saved evidence.',TREND_SAFETY_TRUNCATED:'The AI safety check reached its output limit. The report remains private until checks pass.',INCOMPLETE_AI_RESPONSE:'Report generation or safety screening ended early. Retry uses saved research; see generation diagnostics when available.',TREND_RESEARCH_PROVIDER_UNSUPPORTED:'Native research currently supports the configured OpenAI Responses connection; Gemini can use manual evidence.',TREND_RESEARCH_MODEL_UNSUPPORTED:'The configured model or credential rejected native web search. Select a compatible model in AI & fallback.',TREND_RESEARCH_PRICE_REQUIRED:'The central AI search tariff is invalid. Ask the administrator to check the AI configuration.',TREND_RESEARCH_OUTCOME_UNKNOWN:'The provider outcome is unknown. Review AI usage before retrying.',TREND_SEARCH_NOT_CONFIGURED:'Web research is not configured. Check the saved AI connection.', TREND_SEARCH_DOMAINS_REQUIRED:'Configure approved publisher domains in Topics & content.', TREND_SEARCH_AUTH_FAILED:'Web search rejected its credential. Check the assigned AI credential and Responses permissions.', TREND_SEARCH_RATE_LIMITED:'Web search rate limited. Research will retry if eligible.', TREND_SEARCH_DAILY_LIMIT:'Daily research request limit reached.', TREND_SEARCH_UNAVAILABLE:'Web research temporarily unavailable.', TREND_RESEARCH_INTERRUPTED:'Research worker was interrupted. Retry the draft.', TREND_RESEARCH_FAILED:'Research failed. Check application logs.', TREND_SEARCH_INCOMPLETE:'The AI search response ended early. Retry uses a larger bounded research allowance.', TREND_SEARCH_NOT_EXECUTED:'The AI did not perform a web search. Check native search compatibility.', TREND_SEARCH_TOOL_LIMIT:'The provider exceeded the configured search call limit. Review the research limits.', TREND_SEARCH_INVALID_OUTPUT:'The AI returned research in an invalid format. A retry can correct this.', TREND_QUALITY_BELOW_MINIMUM:'AI self-assessment did not reach the configured passing score.', TREND_REPEATED_CONTENT:'The generated headline or summary repeats a recent report.', INSUFFICIENT_SOURCES:'Not enough eligible sources yet. Research can retry without publishing unsupported claims.'};
const trendFailure = (code?: string | null) => code && researchErrors[code] ? researchErrors[code] : code === 'EDITORIAL_NOT_CONFIGURED' ? 'Career Trends generation is not configured. Check the published prompt, approved model pricing and assigned connection.' : aiFailureMessage(code);
const blankSource = () => ({canonical_url:'',publisher:'',excerpt:'',published_at:'',rights_confirmed:false,reason:''});
async function api<T>(path: string, body?: Record<string, unknown>, method = 'POST', signal?: AbortSignal): Promise<T> {
    const response = await fetch(path, { credentials:'same-origin', cache:'no-store', signal, headers:{Accept:'application/json', ...(body ? {'Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ''} : {})}, ...(body ? {method,body:JSON.stringify(body)} : {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.code === 'INSUFFICIENT_SOURCES' && Number.isInteger(data.available) && Number.isInteger(data.minimum) ? `Only ${data.available} eligible verified source(s) available; ${data.minimum} required. Verify more sources or review the saved source policy.` : data.code ? trendFailure(data.code) : response.status >= 500 ? 'Request failed. Check the application logs.' : (Object.values(data.errors ?? {}).flat().join(' · ') || data.message || `Request failed (${response.status}).`));
    return data as T;
}
function ResearchSummary({stats}:{stats:ResearchDiagnostics}) {
    const reasons = ([['unmatched_urls','Unmatched source URLs'],['missing_date','Missing or invalid dates'],['outside_date_window','Outside freshness window'],['domain_filtered','Filtered publishers'],['duplicates','Duplicate URLs'],['missing_summary','Missing evidence summaries'],['invalid_url','Invalid URLs'],['stored_source_unavailable','Stored evidence no longer eligible']] as const).filter(([key])=>(stats[key]??0)>0);
    return <div className="pm-trend-research-summary"><strong>{stats.eligible??0} / {stats.minimum??'—'} required sources collected</strong><small>{stats.returned_urls!==undefined?`${stats.returned_urls} web links returned. `:''}{stats.carried?`${stats.carried} sources reused from earlier attempts. `:''}{stats.lookback_days?`Freshness: ${stats.lookback_days} days.`:''}</small>{stats.output_limit!==undefined&&<small>Research output: {stats.output_tokens??0} / {stats.output_limit} tokens.{stats.truncated?' Response truncated; complete eligible sources are retained.':''}</small>}{reasons.length>0&&<ul>{reasons.map(([key,label])=><li key={key}>{label}: {stats[key]}</li>)}</ul>}</div>;
}
function Countdown({at, timezone, approved}:{at:string;timezone:string;approved:boolean}) {
    const [now,setNow] = useState(Date.now);
    useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()),1000); return () => window.clearInterval(timer);},[]);
    const seconds = Math.max(0,Math.ceil((date(at).getTime()-now)/1000));
    const duration = [Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':');
    return <div className="pm-dc-publication-clock"><small>{date(at).toLocaleString('en-GB',{timeZone:timezone})} ({timezone})</small><strong>{seconds ? `${approved?'Scheduled in':'Approval due in'} ${duration}` : approved?'Publication due':'Awaiting approval'}</strong></div>;
}
function Pill({value}:{value:string}) {return <span className={`pm-daily-state ${['approved','ready','published','completed'].includes(value)?'is-success':['failed','cancelled'].includes(value)?'is-error':'is-info'}`}>{statusLabel(value)}</span>;}

export function TrendDraftWorkspace({minimum,coverEnabled,timezone,history=false,initialView='drafts',automaticResearch=true,researchConfigured=false}:{automaticResearch?:boolean;researchConfigured?:boolean;minimum:number;coverEnabled:boolean;timezone:string;history?:boolean;initialView?:'drafts'|'failed'}) {
    const view: View = history?'history':initialView;
    const [page,setPage] = useState(1);
    const [rows,setRows] = useState<Page<Draft>|null>(null);
    const [refresh,setRefresh] = useState(0);
    const [busy,setBusy] = useState(false);
    const locked = useRef(false);
    const [error,setError] = useState('');
    const [pollError,setPollError] = useState('');
    const [notice,setNotice] = useState('');
    const [availability,setAvailability] = useState<{available:number;minimum:number;lookback_days:number}|null>(null);
    const [sourceOpen,setSourceOpen] = useState(false);
    const [sources,setSources] = useState<Source[]>([]);
    const [sourcePage,setSourcePage] = useState(1);
    const [moreSources,setMoreSources] = useState(false);
    const [selected,setSelected] = useState<number[]>([]);
    const [automatic,setAutomatic] = useState(true);
    const [advanced,setAdvanced] = useState(false);
    const [brief,setBrief] = useState('');
    const slot = useRef<string|null>(null);
    const [source,setSource] = useState(blankSource);
    const [draft,setDraft] = useState<Detail|null>(null);
    const [content,setContent] = useState<Content|null>(null);
    const [reason,setReason] = useState('');
    const dialog = useRef<HTMLDialogElement>(null);
    const [dialogMode,setDialogMode] = useState<'generate'|'review'>('generate');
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
    async function loadSources(next=1) {
        const result=await api<Page<Source>>(`${editorial}/trend-sources?page=${next}`);
        setSources(old=>next===1?result.data:[...old,...result.data]);setMoreSources(!!result.next_page_url);setSourcePage(next);
    }
    async function loadAvailability(){setAvailability(await api<{available:number;minimum:number;lookback_days:number}>(`${base}/source-readiness`));}
    function openGenerate(){setDialogMode('generate');setDraft(null);setError('');setAvailability(null);setAutomatic(true);setAdvanced(false);setSourceOpen(false);dialog.current?.showModal();if(!automaticResearch)void run(loadAvailability);}
    async function openDraft(id:number){
        const result=await api<Detail>(`${editorial}/${id}`);
        setDraft(result);setContent(result.content);setReason('');setDialogMode('review');if (!dialog.current?.open) dialog.current?.showModal();
    }
    function addSource(e:FormEvent){e.preventDefault();void run(async()=>{await api(`${editorial}/trend-sources`,{...source,published_at:source.published_at||null});setSource(blankSource());await loadSources();await loadAvailability();setNotice('Source verified.');});}
    function generate(e:FormEvent){e.preventDefault();void run(async()=>{
        const key=slot.current??`trend:${requestKey()}`;slot.current=key;
        await api(base,{slot_key:key,automatic,source_ids:automatic?[]:selected,brief});
        slot.current=null;setBrief('');setSelected([]);dialog.current?.close();setPage(1);reload();setNotice('Draft queued. The report will appear with live generation status.');
    });}
    function action(row:Draft,kind:'retry'|'cover'){void run(async()=>{await api(`${base}/${row.id}/${kind}`,{});reload();setNotice(kind==='cover'?'Cover generation queued.':'Retry queued. Open Drafts to follow generation.');});}
    function review(kind:'save'|'approve'|'release'){
        if(!draft)return;
        if(kind==='approve'&&!window.confirm('Approve this report after reviewing its content and evidence?'))return;
        if(kind==='release'&&!window.confirm('Release this approved report to the public now, regardless of its scheduled date?'))return;
        const auditReason=reason.trim()||({save:'Administrator edited the Career Trends draft',approve:'Administrator reviewed the report and its evidence',release:'Administrator released the approved report immediately'}[kind]);
        void run(async()=>{
            if(kind==='save')await api(`${editorial}/${draft.id}`,{content,reason:auditReason},'PATCH');
            else if(kind==='release')await api(`${base}/${draft.id}/release`,{reason:auditReason});
            else await api(`${editorial}/${draft.id}/approve`,{reason:auditReason});
            if(kind==='release') {dialog.current?.close();setNotice('Report released. Open Published & saved reports to view it.');}
            else {await openDraft(draft.id);setNotice(kind==='save'?'Draft saved. Approval is required again.':'Draft approved. Release now or wait for its scheduled publication.');}
            reload();
        });
    }
    const current = history ? undefined : rows?.data.find(row=>row.id===draft?.id);
    const dirty = JSON.stringify(content)!==JSON.stringify(draft?.content);
    // Fetch details once when the list signals newly generated content. Never overwrite an edited draft.
    const readyDraftId = draft && !draft.content && current?.has_payload ? draft.id : null;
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
            <div className="pm-dc-filter-toolbar pm-dc-list-toolbar"><div className="pm-dc-list-actions">{view==='drafts'&&button('Generate test draft',openGenerate,false,true)}<Link className="pm-admin-button" href="/admin/trend-reports/create">Create report</Link>{button('Refresh',reload)}</div></div>
        </>}
        {pollError&&<p role="status" className="pm-admin-error">Live refresh unavailable: {pollError}</p>}
        {error&&!dialog.current?.open&&<p role="alert" className="pm-admin-error">{error}</p>}{notice&&<p role="status" className="pm-admin-notice pm-admin-notice-success">{notice}</p>}
        {!rows?<p role="status">Loading reports…</p>:<><div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>{history?'Run':'Report'}</th><th>{history?'Model':'Status'}</th><th>{history?'Status':'Cover'}</th><th>Activity</th><th>Actions</th></tr></thead><tbody>{rows.data.map(row=><tr key={row.id}>
            <td data-label={history?'Run':'Report'}><strong>{history?`${row.subject_type==='trend_web_research'?'Research':'Generation'} #${row.id}`:row.title??(row.status==='researching'||row.status==='research_queued'?'Researching career trends…':active(row)?'Generating report…':`Draft #${row.id}`)}</strong><small>{history?`Draft #${row.subject_id}`:`#${row.id} · ${row.slot_key?.startsWith('trend-scheduled:')?'Scheduled':'Test draft'}`}</small>{row.error_code&&<small className="pm-admin-error">{trendFailure(row.error_code)}</small>}{history&&row.generation_diagnostics&&<small>{row.generation_diagnostics.stage??'Unknown stage'}{row.generation_diagnostics.reason?` · ${row.generation_diagnostics.reason}`:''}</small>}{row.trend_research_diagnostics&&<small>{row.trend_research_diagnostics.eligible??0} / {row.trend_research_diagnostics.minimum??'—'} sources collected</small>}{!!row.trend_research_attempts&&<small>Research attempt {row.trend_research_attempts} · {row.trend_search_calls??0} research requests</small>}{!!row.generation_attempts&&<small>Report generation attempt {row.generation_attempts}</small>}{row.trend_research_due_at&&row.error_code&&<small>Retry after {stamp(row.trend_research_due_at)}</small>}{row.trend_quality&&<small>AI quality: {row.trend_quality.score}/100</small>}</td>
            <td data-label={history?'Model':'Status'}>{history?<><strong>{row.model}</strong><small>{row.provider}</small></>:<Pill value={row.request_status==='provider_status_unknown'?'provider_status_unknown':row.request_status==='running'?'running':row.status==='research_queued'&&row.error_code?'retry_waiting':row.status}/>}</td>
            <td data-label={history?'Status':'Cover'}>{history?<Pill value={row.status}/>:<>{coverEnabled||row.cover_status?<Pill value={row.cover_status??'Not generated'}/>:<small>Disabled</small>}{row.cover_error_code&&<small className="pm-admin-error">{aiFailureMessage(row.cover_error_code)}</small>}</>}</td>
            <td data-label="Activity"><small>Created: {stamp(row.created_at)}</small>{row.completed_at&&<small>Finished: {stamp(row.completed_at)}</small>}{row.publication_at&&!['failed','cancelled','published'].includes(row.status)&&<Countdown at={row.publication_at} timezone={timezone} approved={row.status==='approved'}/>}</td>
            <td data-label="Actions"><div className="pm-dc-row-actions">{button(history?'View draft':row.has_payload&&row.status==='pending_review'?'Review & approve':row.has_payload&&row.status==='approved'?'Release':'Details',()=>void run(()=>openDraft(history?row.subject_id!:row.id)))}{!history&&coverEnabled&&row.has_payload&&['pending_review','approved'].includes(row.status)&&(!row.cover_status||row.cover_status==='failed')&&button(row.cover_status==='failed'?'Retry image':'Generate cover',()=>action(row,'cover'))}{!history&&row.can_retry&&button(row.status==='research_queued'?'Retry now':'Retry',()=>action(row,'retry'),!!row.retry_at&&date(row.retry_at).getTime()>Date.now(),true)}</div></td>
        </tr>)}</tbody></table></div>{!rows.data.length&&<p>No {history?'runs':view==='failed'?'failed drafts':'drafts'} found.</p>}{!history&&<div className="pm-dc-actions pm-dc-actions-end">{button('Previous',()=>changePage(page-1),!rows.prev_page_url)}<span>Page {page}</span>{button('Next',()=>changePage(page+1),!rows.next_page_url)}</div>}</>}
        {history&&<div className="pm-trend-setup-savebar pm-dc-actions pm-dc-actions-end">{button('Refresh',reload)}{rows&&<>{button('Previous',()=>changePage(page-1),!rows.prev_page_url)}<span>Page {page}</span>{button('Next',()=>changePage(page+1),!rows.next_page_url)}</>}</div>}
        <dialog ref={dialog} className="pm-career-settings-dialog pm-dc-editor pm-trend-workspace-dialog" aria-labelledby="trend-dialog-title" onCancel={e=>{if(busy)e.preventDefault();}} onClose={()=>{setError('');setDraft(null);setContent(null);}}><div className="pm-career-settings-dialog-head"><h2 id="trend-dialog-title">{dialogMode==='generate'?'Generate test draft':`Report draft #${draft?.id??''}`}</h2>{button('Close',()=>dialog.current?.close())}</div><div className="pm-dc-dialog-body pm-dc-form">
            {error&&<p role="alert" className="pm-admin-error">{error}</p>}
            {dialogMode==='generate'?<>
                <form className="pm-dc-form" onSubmit={generate}>{automaticResearch&&!advanced?<><p className="pm-admin-hint">Research, evidence selection and report generation use your saved setup automatically.</p>{!researchConfigured&&<p className="pm-admin-error">Web research connection is not configured. See Topics & content setup.</p>}</>:<><label className="pm-admin-check-row"><input type="checkbox" checked={automatic} disabled={busy} onChange={e=>{setAutomatic(e.target.checked);slot.current=null;if(!e.target.checked&&!sources.length)void run(()=>loadSources());}}/><span>{automaticResearch?'Automatically research web sources':'Automatically select recent verified sources'}</span></label><p className="pm-admin-hint">Uses the saved report template and source policy. At least {availability?.minimum ?? minimum} verified sources are required.</p>{automatic&&!automaticResearch&&availability&&<p role="status" className={availability.available<availability.minimum?'pm-admin-error':'pm-admin-hint'}>{availability.available} eligible source(s) available (last {availability.lookback_days} days). {availability.available<availability.minimum?'Verify additional dated sources below before generating.':'Source requirement met.'}</p>}
                {!automatic&&<><h3>Select sources ({selected.length}/8)</h3>{sources.map(s=><label className="pm-admin-check-row" key={s.id}><input type="checkbox" checked={selected.includes(s.id)} disabled={busy||(!selected.includes(s.id)&&selected.length>=8)} onChange={e=>{slot.current=null;setSelected(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id));}}/><span>{s.publisher} · {s.published_at?.slice(0,10)??'Undated'}<small style={{display:'block',overflowWrap:'anywhere'}}>{s.canonical_url}</small></span></label>)}{moreSources&&button('Load more sources',()=>void run(()=>loadSources(sourcePage+1)))}</>}</>}
                <label className="pm-admin-field"><span>Report focus (optional)</span><textarea maxLength={2000} value={brief} disabled={busy} onChange={e=>{setBrief(e.target.value);slot.current=null;}}/></label><div className="pm-dc-actions pm-dc-actions-end"><button className="pm-admin-button pm-admin-button-primary" disabled={busy||(automatic&&automaticResearch&&!researchConfigured)||(automatic&&!automaticResearch&&(!availability||availability.available<availability.minimum))||(!automatic&&selected.length<(availability?.minimum??minimum))}>{busy?'Queuing…':'Generate draft'}</button></div>
                </form>
                {automaticResearch&&button(advanced?'Hide manual source options':'Advanced: manual sources',()=>{setAdvanced(v=>!v);setAutomatic(true);slot.current=null;setSourceOpen(false);setSelected([]);if(!advanced)void run(loadAvailability);})}
                {(!automaticResearch||advanced)&&button(sourceOpen?'Hide source verification':'Verify a source',()=>setSourceOpen(v=>!v))}
                {sourceOpen&&(!automaticResearch||advanced)&&<form className="pm-dc-form" onSubmit={addSource}><label className="pm-admin-field"><span>Source URL</span><input type="url" required maxLength={500} value={source.canonical_url} onChange={e=>setSource({...source,canonical_url:e.target.value})}/></label><label className="pm-admin-field"><span>Publisher</span><input required maxLength={160} value={source.publisher} onChange={e=>setSource({...source,publisher:e.target.value})}/></label><label className="pm-admin-field"><span>Publication date (required for automatic selection)</span><input type="date" value={source.published_at} onChange={e=>setSource({...source,published_at:e.target.value})}/></label><label className="pm-admin-field"><span>Verified excerpt</span><textarea required minLength={80} maxLength={5000} value={source.excerpt} onChange={e=>setSource({...source,excerpt:e.target.value})}/></label><label className="pm-admin-field"><span>Verification reason</span><input required minLength={8} maxLength={500} value={source.reason} onChange={e=>setSource({...source,reason:e.target.value})}/></label><label className="pm-admin-check-row"><input type="checkbox" required checked={source.rights_confirmed} onChange={e=>setSource({...source,rights_confirmed:e.target.checked})}/><span>I verified the source and permission to use the excerpt.</span></label><button className="pm-admin-button pm-admin-button-primary" disabled={busy}>Verify source</button></form>}
                {notice&&<p role="status">{notice}</p>}
            </>:draft&&<><Pill value={(current?.status??draft.status)==='research_queued'&&(current?current.error_code:draft.error_code)?'retry_waiting':current?.status??draft.status}/>{(current?current.error_code:draft.error_code)&&<p className="pm-admin-error">{trendFailure(current?current.error_code:draft.error_code)}</p>}{(current?current.trend_research_diagnostics:draft.trend_research_diagnostics)&&<ResearchSummary stats={(current?current.trend_research_diagnostics:draft.trend_research_diagnostics)!}/>}{(current?.generation_diagnostics??draft.generation_diagnostics)&&<div className="pm-trend-research-summary"><strong>Report generation diagnostics</strong><small>Stage: {(current?.generation_diagnostics??draft.generation_diagnostics)?.stage??'unknown'}{(current?.generation_diagnostics??draft.generation_diagnostics)?.reason?` · ${(current?.generation_diagnostics??draft.generation_diagnostics)?.reason}`:''}</small>{(current?.generation_diagnostics??draft.generation_diagnostics)?.output_tokens!=null&&<small>Stage output: {(current?.generation_diagnostics??draft.generation_diagnostics)?.output_tokens} / {(current?.generation_diagnostics??draft.generation_diagnostics)?.output_limit??'—'} tokens</small>}</div>}{draft.trend_quality&&<p className="pm-admin-hint">AI self-assessment: {draft.trend_quality.score}/100 (minimum {draft.trend_quality.minimum}). {draft.trend_quality.notes}</p>}{!content?<>{button('Refresh details',()=>void run(()=>openDraft(draft.id)))}{current?.can_retry&&button('Retry now',()=>{dialog.current?.close();action(current,'retry');},false,true)}<p>No generated content is available yet. Review, approval and release become available after generation succeeds.</p></>:<>
                <fieldset disabled={busy||!['pending_review','approved'].includes(draft.status)} className="pm-dc-form" style={{border:0,padding:0,margin:0,minWidth:0}}><label className="pm-admin-field"><span>Title</span><input value={content.title} onChange={e=>setContent({...content,title:e.target.value})}/></label><label className="pm-admin-field"><span>Summary</span><textarea value={content.summary} onChange={e=>setContent({...content,summary:e.target.value})}/></label><label className="pm-admin-field"><span>Report (Markdown)</span><textarea rows={12} value={content.body_markdown} onChange={e=>setContent({...content,body_markdown:e.target.value})}/></label></fieldset><h3>Evidence citations — review before approval</h3>{content.source_urls.map(url=>{const evidence=draft.trend_sources?.find(s=>s.canonical_url===url);return <div key={url}><small style={{overflowWrap:'anywhere'}}><a href={/^https:\/\//i.test(url)?url:undefined} target="_blank" rel="noopener noreferrer">{url}</a></small>{evidence&&<small>{evidence.rights_status==='research'?'Automatically discovered · index page date '+(evidence.research_page_date?.slice(0,10)??'unknown'):'Manually verified · publication '+(evidence.published_at?.slice(0,10)??'unknown')}</small>}</div>;})}
                {['pending_review','approved'].includes(draft.status)&&<>{draft.status==='approved'&&coverEnabled&&(current?.cover_status??draft.cover_status)!=='ready'&&<p className="pm-admin-hint">Release is available after the required cover image is ready.</p>}<label className="pm-admin-field"><span>Review note (optional)</span><input maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><div className="pm-dc-actions pm-dc-actions-end">{button('Save draft',()=>review('save'),!dirty||(reason.trim().length>0&&reason.trim().length<8))}{draft.status==='pending_review'?button('Approve draft',()=>review('approve'),dirty||(reason.trim().length>0&&reason.trim().length<8),true):button('Release now',()=>review('release'),dirty||(reason.trim().length>0&&reason.trim().length<8)||(coverEnabled&&(current?.cover_status??draft.cover_status)!=='ready'),true)}</div></>}
            </>}</>}
        </div></dialog>
    </section>;
}
