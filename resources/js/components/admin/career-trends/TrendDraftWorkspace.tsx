import { useState, type FormEvent } from 'react';
import { requestKey } from '@/lib/request-key';

type Source = { id: number; publisher: string; canonical_url: string; published_at: string | null };
type Draft = { cover_status?: string | null; cover_error_code?: string | null; id: number; status: string; slot_key?: string; publication_at?: string | null; error_code?: string | null; content?: unknown };
const base = '/admin/ai/editorial';
const scheduledTime = (value: string) => new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
const publicationLabel = (value: string) => scheduledTime(value).toLocaleString();
async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    const response = await fetch(`${base}${path}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json', ...(body ? {'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ''} : {}) }, ...(body ? {method:'POST',body:JSON.stringify(body)} : {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message ?? data.code ?? 'Request failed. Check the connection and settings.');
    return data as T;
}

export function TrendDraftWorkspace({ unsaved, minimum }: { unsaved: boolean; minimum: number }) {
    const [sources,setSources] = useState<Source[]>([]);
    const [drafts,setDrafts] = useState<Draft[]>([]);
    const [sourcePage,setSourcePage] = useState(1);
    const [moreSources,setMoreSources] = useState(false);
    const [selected,setSelected] = useState<number[]>([]);
    const [brief,setBrief] = useState('');
    const [slot,setSlot] = useState<string | null>(null);
    const [draft,setDraft] = useState<Draft | null>(null);
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    const [notice,setNotice] = useState('');
    const [reason,setReason] = useState('');
    const [source,setSource] = useState({canonical_url:'',publisher:'',excerpt:'',published_at:'',rights_confirmed:false,reason:''});
    async function run(action: () => Promise<void>) {
        if (busy) return;
        setBusy(true); setError(''); setNotice('');
        try { await action(); } catch (e) {setError(e instanceof Error ? e.message : 'Request failed.');} finally {setBusy(false);}
    }
    async function loadSources(page = 1) {
        const data = await api<{data:Source[]; next_page_url:string|null}>(`/trend-sources?page=${page}`);
        setSources(old => page === 1 ? data.data : [...old,...data.data]); setSourcePage(page); setMoreSources(!!data.next_page_url);
    }
    async function loadDrafts() {setDrafts((await api<{data:Draft[]}>('?feature=trend_draft')).data);}
    async function openDraft(id:number) {setDraft(await api<Draft>(`/${id}`));}
    function addSource(e:FormEvent) {e.preventDefault(); void run(async () => {await api('/trend-sources',{...source,published_at:source.published_at || null});setSource({canonical_url:'',publisher:'',excerpt:'',published_at:'',rights_confirmed:false,reason:''});await loadSources();setNotice('Source verified.');});}
    function generate(e:FormEvent) {e.preventDefault(); void run(async () => {const key = slot ?? `trend:${requestKey()}`;setSlot(key);const result = await api<{draft_id:number}>('/trends',{source_ids:selected,slot_key:key,brief});setSlot(null);await openDraft(result.draft_id);await loadDrafts();setNotice('Draft requested. Refresh to check its status.');});}
    return <section className="pm-admin-panel pm-admin-form-content">
        <h2>Generate and review reports</h2><p className="pm-admin-hint">Use verified source excerpts and your saved report settings. Scheduled drafts use recent verified sources. Generate a draft manually to test your saved template. All reports require review before publication.</p>
        <div className="pm-admin-editor-actions"><button className="pm-admin-button" disabled={busy} onClick={()=>void run(async()=>{await loadSources();await loadDrafts();})}>Load sources and drafts</button></div>
        <details><summary>Verify a source</summary><form className="pm-admin-field-grid" onSubmit={addSource}>
            <label className="pm-admin-field"><span>Source URL</span><input type="url" required maxLength={500} value={source.canonical_url} onChange={e=>setSource({...source,canonical_url:e.target.value})}/></label>
            <label className="pm-admin-field"><span>Publisher</span><input required maxLength={160} value={source.publisher} onChange={e=>setSource({...source,publisher:e.target.value})}/></label>
            <label className="pm-admin-field"><span>Publication date</span><input type="date" value={source.published_at} onChange={e=>setSource({...source,published_at:e.target.value})}/></label>
            <label className="pm-admin-field"><span>Verified excerpt</span><textarea required minLength={80} maxLength={5000} value={source.excerpt} onChange={e=>setSource({...source,excerpt:e.target.value})}/></label>
            <label className="pm-admin-field"><span>Verification reason</span><input required minLength={8} maxLength={500} value={source.reason} onChange={e=>setSource({...source,reason:e.target.value})}/></label>
            <label><input type="checkbox" required checked={source.rights_confirmed} onChange={e=>setSource({...source,rights_confirmed:e.target.checked})}/> I have verified the source and permission to use the excerpt.</label>
            <button className="pm-admin-button pm-admin-button-primary" disabled={busy}>Verify source</button>
        </form></details>
        <form className="pm-admin-field" onSubmit={generate}><h3>Select sources ({selected.length}/8)</h3>
            {sources.map(s=><label key={s.id}><input type="checkbox" disabled={busy||(!selected.includes(s.id)&&selected.length>=8)} checked={selected.includes(s.id)} onChange={e=>{setSlot(null);setSelected(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id));}}/> {s.publisher} · {s.published_at?.slice(0,10)??'Undated'} · {s.canonical_url}</label>)}
            {moreSources&&<button type="button" className="pm-admin-button" disabled={busy} onClick={()=>void run(()=>loadSources(sourcePage+1))}>Load more sources</button>}
            <label className="pm-admin-field"><span>Report focus (optional)</span><textarea maxLength={2000} value={brief} onChange={e=>{setBrief(e.target.value);setSlot(null);}} placeholder="Specify the focus for this report"/></label>
            {unsaved&&<p className="pm-admin-hint">Save report settings before generating.</p>}
            <button className="pm-admin-button pm-admin-button-primary" disabled={busy||unsaved||selected.length<minimum}>Generate test draft</button>
        </form>
        <h3>Recent drafts</h3>{drafts.map(d=><div key={d.id} className="pm-admin-editor-actions"><span>{d.slot_key} · {d.status.replaceAll('_',' ')}{d.publication_at ? ` · ${publicationLabel(d.publication_at)}` : ''}</span><button className="pm-admin-button" disabled={busy} onClick={()=>void run(()=>openDraft(d.id))}>Open draft</button></div>)}
        {draft&&<div className="pm-admin-field"><h3>Draft #{draft.id} · {draft.status}</h3><button className="pm-admin-button" disabled={busy} onClick={()=>void run(()=>openDraft(draft.id))}>Refresh status</button>
            {draft.cover_status && <p className="pm-admin-hint">Cover image: {draft.cover_status}{draft.cover_error_code ? ` · ${draft.cover_error_code.replaceAll('_', ' ')}` : ''}</p>}
            {draft.error_code && <p role="alert" className="pm-admin-notice pm-admin-notice-error">Generation failed: {draft.error_code.replaceAll('_', ' ')}. Check sources and AI settings before trying a new draft.</p>}
            {draft.content!=null&&<pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(draft.content,null,2)}</pre>}
            {draft.status === 'approved' && draft.publication_at && scheduledTime(draft.publication_at).getTime() > Date.now() && <p className="pm-admin-hint">Approved. Publication is scheduled for {publicationLabel(draft.publication_at)} (your local time).</p>}
            {(['pending_review'].includes(draft.status) || (draft.status === 'approved' && (!draft.publication_at || scheduledTime(draft.publication_at).getTime() <= Date.now())))&&<><label className="pm-admin-field"><span>Review reason</span><input maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="pm-admin-button pm-admin-button-primary" disabled={busy||reason.trim().length<8} onClick={()=>void run(async()=>{await api(`/${draft.id}/${draft.status==='approved'?'publish':'approve'}`,{reason});setReason('');await openDraft(draft.id);await loadDrafts();})}>{draft.status==='approved'?'Publish report':'Approve draft'}</button></>}
        </div>}
        {error&&<p role="alert" className="pm-admin-notice pm-admin-notice-error">{error}</p>}{notice&&<p role="status" className="pm-admin-notice pm-admin-notice-success">{notice}</p>}
    </section>;
}
