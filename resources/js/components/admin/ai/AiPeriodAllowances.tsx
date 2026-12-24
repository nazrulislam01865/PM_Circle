import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { aiFeatureLabels } from './AiFeatureLimitEditor';

type Api = <T>(path: string, options?: {method?: string; data?: unknown}) => Promise<T>;
type Policy = {feature: string; period: 'day'|'week'|'month'; responses: number; output_tokens: number|null};
type Settings = {features: string[]; policies: Policy[]};
const address = '/admin/ai/usage-management/request-allowances';
const title = (code: string) => code === 'all' ? 'All member AI combined' : aiFeatureLabels[code] ?? code.replaceAll('_', ' ');

export function AiPeriodAllowances({api, memberId, memberName}: {api: Api; memberId?: number; memberName?: string}) {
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
    const scope = memberId ? `${memberName ?? 'Member'} (#${memberId})` : 'Free plan';
    return <section className="pm-admin-panel pm-ai-admin-section" aria-label={`Request allowances: ${scope}`}><h2>{memberId ? `Individual AI allowance: ${scope}` : 'Free member AI allowances'}</h2>
        <p className="pm-admin-hint">{memberId ? 'Overrides the matching Free policy for this member; other limits still apply.' : 'Set defaults that apply separately to each Free member. An all-features limit and a feature-specific limit can both apply.'} Requests never unlock a plan-restricted feature. Newsroom and newsletter generation remain staff-only. Choose Daily Challenge answer review to limit automatic AI assessments of submitted answers; ordinary discussion replies do not consume that allowance.</p>
        {data && data.policies.length > 0 && <details className="pm-admin-hint"><summary>Configured rules ({data.policies.length})</summary><ul>{data.policies.map(rule=><li key={rule.feature}>{title(rule.feature)}: {rule.responses.toLocaleString()} responses / {rule.period}{rule.output_tokens !== null && ` · ${rule.output_tokens.toLocaleString()} output tokens`}</li>)}</ul></details>}
        {data && <form aria-label={`Edit allowances for ${scope}`} className="pm-ai-admin-form" onSubmit={e=>{e.preventDefault();void save(true);}}>
            <label className="pm-admin-field">Feature<select aria-label="Feature" disabled={busy} value={feature} onChange={e=>{setFeature(e.target.value);setNotice('');}}>{data.features.map(f=><option key={f} value={f}>{title(f)}</option>)}</select></label>
            <label className="pm-admin-field">Reset period<select aria-label="Reset period" disabled={busy} value={period} onChange={e=>setPeriod(e.target.value as Policy['period'])}><option value="day">Daily</option><option value="week">Weekly (Monday)</option><option value="month">Monthly</option></select></label>
            <label className="pm-admin-field">Maximum AI responses per period<Input disabled={busy} type="number" min={0} max={1000000} step={1} required value={responses} onChange={e=>setResponses(e.target.value)}/></label>
            <label className="pm-admin-field">Output tokens per period (optional)<Input disabled={busy} type="number" min={0} max={1000000000} step={1} value={tokens} onChange={e=>setTokens(e.target.value)}/></label>
            <label className="pm-admin-field">Reason for this change<Input disabled={busy} required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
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
export function AiMemberDirectory({api, locked, selectedId, onSelect}: {
    api: Api; locked: boolean; selectedId?:number; onSelect:(id:number)=>void;
}) {
    const [tab,setTab] = useState<'all'|'new'>('all');
    const [page,setPage] = useState(1);
    const [input,setInput] = useState('');
    const [query,setQuery] = useState('');
    const [data,setData] = useState<{members:Member[];has_more:boolean}|null>(null);
    const [error,setError] = useState('');
    const [revision,setRevision] = useState(0);
    useEffect(()=>{
        let active=true;setData(null);setError('');
        const params = new URLSearchParams({tab,page:String(page)});
        if (query) params.set('q',query);
        api<{members:Member[];has_more:boolean}>(`/admin/ai/usage-management/member-directory?${params}`).then(result=>{
            if (active) setData(result);
        }).catch(err=>{if(active)setError(err instanceof Error?err.message:'Could not load members.');});
        return ()=>{active=false;};
    },[api,tab,page,query,revision]);
    return <section className="pm-admin-panel pm-ai-admin-section" aria-label="Member directory">
        <div className="pm-ai-admin-section-heading"><h2>Member directory</h2><p>Select a member to see their plan, set a personal allowance, or grant credits according to your permissions. New members joined in the last seven days.</p></div>
        <nav className="pm-ai-admin-tabs pm-ai-workspace-tabs" aria-label="Member lists">{(['all','new'] as const).map(t=><button key={t} type="button" className={t===tab?'is-active':''} aria-current={t===tab?'page':undefined} disabled={locked} onClick={()=>{setTab(t);setPage(1);}}>{t==='all'?'All members':'New members'}</button>)}</nav>
        <form role="search" aria-label="Search member directory" className="pm-ai-admin-search" onSubmit={e=>{e.preventDefault();setQuery(input.trim());setPage(1);}}>
            <Input type="search" aria-label="Name, email or member ID" placeholder="Name, email or member ID" maxLength={80} disabled={locked} value={input} onChange={e=>setInput(e.target.value)}/>
            <Button type="submit" disabled={locked}>Search</Button>
            {(input || query) && <Button type="button" variant="outline" disabled={locked} onClick={()=>{setInput('');setQuery('');setPage(1);}}>Clear</Button>}
        </form>
        {error && <p role="alert">{error} <button type="button" onClick={()=>setRevision(n=>n+1)}>Retry</button></p>}
        {!data&&!error&&<p role="status">Loading members…</p>}
        {data&&(!data.members.length?<p role="status">{query?'No members match this search.':tab==='new'?'No members joined in the last seven days.':'No member accounts to show.'}</p>:<div className="pm-ai-admin-results">{data.members.map(m=><button key={m.id} type="button" disabled={locked} aria-pressed={m.id===selectedId} className={m.id===selectedId?'is-active':''} onClick={()=>onSelect(m.id)}><span><strong>{m.name}</strong><small>#{m.id} · {m.email} · {m.status}</small></span></button>)}</div>)}
        <nav className="flex flex-wrap items-center gap-2" aria-label="Member directory pages"><Button type="button" variant="outline" disabled={locked||page===1||!data} onClick={()=>setPage(n=>n-1)}>Previous</Button><span aria-live="polite">Page {page}</span><Button type="button" variant="outline" disabled={locked||!data?.has_more} onClick={()=>setPage(n=>n+1)}>Next</Button></nav>
    </section>;
}
