import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { aiFeatureLabels } from './AiFeatureLimitEditor';

type Api = <T>(path: string, options?: {method?: string; data?: unknown}) => Promise<T>;
type Policy = {feature: string; period: 'day'|'week'|'month'; responses: number; output_tokens: number|null};
type Settings = {features: string[]; policies: Policy[]};
const address = '/admin/ai/usage-management/request-allowances';
const title = (code: string) => code === 'all' ? 'All member AI combined' : aiFeatureLabels[code] ?? code.replaceAll('_', ' ');

export function AiPeriodAllowances({api, memberId}: {api: Api; memberId?: number}) {
    const [data,setData] = useState<Settings|null>(null);
    const [feature,setFeature] = useState('all');
    const [period,setPeriod] = useState<Policy['period']>('day');
    const [responses,setResponses] = useState('');
    const [tokens,setTokens] = useState('');
    const [reason,setReason] = useState('');
    const [error,setError] = useState('');
    const [notice,setNotice] = useState('');
    const [busy,setBusy] = useState(false);
    const [revision,setRevision] = useState(0);
    useEffect(() => {
        let active=true; setData(null); setError('');
        api<Settings>(address+(memberId ? '?user_id='+memberId : '')).then(result=>{
            if(active) setData(result);
        }).catch(e=>{ if(active) setError(e instanceof Error ? e.message : 'Could not load allowances.'); });
        return ()=>{active=false;};
    },[api, memberId, revision]);
    const saved=data?.policies.find(p=>p.feature===feature);
    useEffect(()=>{setPeriod(saved?.period ?? 'day'); setResponses(saved ? String(saved.responses) : ''); setTokens(saved?.output_tokens==null ? '' : String(saved.output_tokens)); setReason('');},[feature,saved]);
    async function save(enabled:boolean) {
        if(!reason.trim() || busy || (enabled && responses==='')) return;
        setBusy(true);setError('');setNotice('');
        try {
            await api(address,{method:'PUT',data:{user_id:memberId??null,feature,enabled,period,responses:Number(responses),output_tokens:tokens===''?null:Number(tokens),reason:reason.trim()}});
            setNotice(enabled ? 'Allowance saved.' : 'Allowance removed. Inherited limits apply.');
            setRevision(r=>r+1);
        } catch(e){setError(e instanceof Error?e.message:'Save failed.');} finally{setBusy(false);}
    }
    return <section className="pm-admin-panel pm-ai-admin-section"><h2>{memberId ? 'Individual AI allowance' : 'Free member AI allowances'}</h2>
        <p className="pm-admin-hint">{memberId ? 'Overrides the matching Free policy for this member; other limits still apply.' : 'Set shared or per-feature limits for Free members.'} Requests never unlock a plan-restricted feature. Newsroom and newsletter generation remain staff-only. Choose Daily Challenge answer review to limit automatic AI assessments of submitted answers; ordinary discussion replies do not consume that allowance.</p>
        {data && <form className="pm-ai-admin-form" onSubmit={e=>{e.preventDefault();void save(true);}}>
            <label className="pm-admin-field">Feature<select aria-label="Feature" disabled={busy} value={feature} onChange={e=>{setFeature(e.target.value);setNotice('');}}>{data.features.map(f=><option key={f} value={f}>{title(f)}</option>)}</select></label>
            <label className="pm-admin-field">Reset period<select aria-label="Reset period" disabled={busy} value={period} onChange={e=>setPeriod(e.target.value as Policy['period'])}><option value="day">Daily</option><option value="week">Weekly (Monday)</option><option value="month">Monthly</option></select></label>
            <label className="pm-admin-field">Maximum responses<Input type="number" min={0} max={1000000} step={1} required value={responses} onChange={e=>setResponses(e.target.value)}/></label>
            <label className="pm-admin-field">Output tokens per period (optional)<Input type="number" min={0} max={1000000000} step={1} value={tokens} onChange={e=>setTokens(e.target.value)}/></label>
            <label className="pm-admin-field">Reason for this change<Input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
            <p className="pm-admin-hint">{saved ? 'An explicit rule is active.' : 'No explicit rule. Inherited limits apply.'} Periods reset at midnight in Dhaka. Zero stops new requests. Pending requests reserve their response and full output ceiling; successful responses count actual output. A feature-specific rule replaces the old feature reply limit, but not access or wallet limits.</p>
            <Button type="submit" disabled={busy || !reason.trim() || responses===''}>Save allowance</Button>
            {saved && <Button type="button" variant="outline" disabled={busy||!reason.trim()} onClick={()=>void save(false)}>Remove this allowance</Button>}
        </form>}
        {!data&&!error&&<p role="status">Loading allowances…</p>}
        {error&&<p role="alert" className="pm-admin-error">{error} <button type="button" onClick={()=>setRevision(r=>r+1)}>Retry</button></p>}
        {notice&&<p role="status">{notice}</p>}
    </section>;
}

type Member = {id:number; name:string; email:string; status:string; created_at:string};
export function AiMemberDirectory({api,locked,onSelect}: {api:Api; locked:boolean; onSelect:(id:number)=>void}) {
    const [tab,setTab]=useState<'all'|'new'>('all'),[page,setPage]=useState(1);
    const [data,setData]=useState<{members:Member[];has_more:boolean}|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
    useEffect(()=>{let active=true;setData(null);setError('');
        api<{members:Member[];has_more:boolean}>(`/admin/ai/usage-management/member-directory?tab=${tab}&page=${page}`).then(r=>{if(active)setData(r);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Could not load members.');});
        return ()=>{active=false;};
    },[api,tab,page,revision]);
    return <section className="pm-admin-panel pm-ai-admin-section"><h2>Member directory</h2>
        <div className="flex gap-2" aria-label="Member list">{(['all','new'] as const).map(t=><Button key={t} type="button" variant={t===tab?'default':'outline'} aria-pressed={t===tab} disabled={locked} onClick={()=>{setTab(t);setPage(1);}}>{t==='all'?'All members':'New members (last 7 days)'}</Button>)}</div>
        {error && <p role="alert">{error} <button onClick={()=>setRevision(n=>n+1)}>Retry</button></p>}
        {!data&&!error&&<p role="status">Loading members…</p>}
        {data&&(!data.members.length?<p>No members match this list.</p>:<div className="pm-ai-admin-results">{data.members.map(m=><button key={m.id} type="button" disabled={locked} onClick={()=>onSelect(m.id)}><span><strong>{m.name}</strong><small>{m.email} · {m.status}</small></span></button>)}</div>)}
        <div className="flex items-center gap-2"><Button type="button" variant="outline" disabled={locked||page===1||!data} onClick={()=>setPage(n=>n-1)}>Previous</Button><span>Page {page}</span><Button type="button" variant="outline" disabled={locked||!data?.has_more} onClick={()=>setPage(n=>n+1)}>Next</Button></div>
    </section>;
}
