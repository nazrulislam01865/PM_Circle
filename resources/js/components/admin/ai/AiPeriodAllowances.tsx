import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { aiFeatureLabels } from './AiFeatureLimitEditor';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { allowanceModules, allowanceLegacyLabels, allowanceScopeChoices } from './ai-allowance-scopes';

type Api = <T>(path: string, options?: {method?: string; data?: unknown}) => Promise<T>;
type Policy = {feature: string; period: 'day'|'week'|'month'; responses: number; output_tokens: number|null};
type Settings = {plans?:{value:string;label:string}[]; features: string[]; policies: Policy[]};
const address = '/admin/ai/usage-management/request-allowances';
const title = (code: string) => allowanceModules.find(module => module.code === code)?.label ?? allowanceLegacyLabels[code] ?? aiFeatureLabels[code] ?? code.replaceAll('_', ' ');
const periods = [{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly (Monday)' }, { value: 'month', label: 'Monthly' }];
type EditorMode = 'module' | 'operation';

export function AiPeriodAllowances({api, memberId, memberName}: {api: Api; memberId?: number; memberName?: string}) {
    const [plan,setPlan] = useState('free');
    const [data,setData] = useState<Settings|null>(null);
    const [feature,setFeature] = useState('all');
    const [mode,setMode] = useState<EditorMode>('module');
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
        api<Settings>(address+(memberId ? '?user_id='+memberId : plan === 'free' ? '' : '?plan='+encodeURIComponent(plan))).then(result=>{
            if(active) setData(result);
        }).catch(e=>{ if(active) setError(e instanceof Error ? e.message : 'Could not load allowances.'); });
        return ()=>{active=false;};
    },[api, memberId, revision, plan]);
    const choices = data ? allowanceScopeChoices(data.features) : { modules: [], operations: [] };
    const selectedModule = choices.modules.find(module => module.code === feature);
    const validFeature = Boolean(data?.features.includes(feature));
    const saved=data?.policies.find(p=>p.feature===feature);
    const advancedSaved = data?.policies.filter(rule => !choices.modules.some(module => module.code === rule.feature)).length ?? 0;
    const selectFeature = (code: string) => { setFeature(code); setNotice(''); };
    function switchMode(next: EditorMode) {
        if (next === mode) return;
        const available = next === 'module' ? choices.modules.map(module=>module.code) : choices.operations;
        const first = available.find(code=>data?.policies.some(rule=>rule.feature===code)) ?? available[0];
        if (!first) return;
        setMode(next); selectFeature(first);
    }
    function editRule(code: string) {
        setMode(choices.modules.some(module=>module.code===code) ? 'module' : 'operation');
        selectFeature(code);
    }
    useEffect(()=>{setPeriod(saved?.period ?? 'day'); setResponses(saved ? String(saved.responses) : ''); setTokens(saved?.output_tokens==null ? '' : String(saved.output_tokens)); setReason('');},[feature,saved]);
    async function save(enabled:boolean) {
        if(!validFeature || !reason.trim() || busy || (enabled && responses==='')) return;
        setBusy(true);setError('');setNotice('');
        try {
            await api(address,{method:'PUT',data:{user_id:memberId??null,feature,enabled,period,responses:Number(responses),...(!memberId && plan!=='free'?{plan}:{}),output_tokens:tokens===''?null:Number(tokens),reason:reason.trim()}});
            setNotice(enabled ? 'Allowance saved.' : 'Allowance removed. Inherited limits apply.');
            setRevision(r=>r+1);
        } catch(e){setError(e instanceof Error?e.message:'Save failed.');} finally{setBusy(false);}
    }
    const scope = memberId ? `${memberName ?? 'Member'} (#${memberId})` : (data?.plans?.find(item=>item.value===plan)?.label ?? plan)+' plan';
    const id = `ai-request-allowance-${memberId ?? plan}`;
    return <section className="pm-admin-panel pm-ai-admin-section" aria-label={`Request allowances: ${scope}`}>
        <h2>{memberId ? `Individual AI allowance: ${scope}` : plan === 'free' ? 'Free member AI allowances' : 'Plan AI allowances'}</h2>
        <p className="pm-admin-hint">{memberId ? 'Set a personal rule to override the matching plan allowance. Other limits still apply.' : 'Choose a module and set the response allowance for each member of the selected plan.'} All-feature, module and individual operation limits can apply together. Saving an allowance does not unlock plan access or grant wallet credits.</p>
        {data && <>
            {!memberId && (data.plans?.length ?? 0)>0 && <AdminChoice id="ai-allowance-plan" label="Membership plan" value={plan} options={data.plans ?? []} disabled={busy} onChange={value=>{setData(null);setPlan(value);setFeature('all');setMode('module');setReason('');setResponses('');setTokens('');setNotice('');}}/>}
            <div className="pm-ai-admin-tabs pm-ai-workspace-tabs" role="group" aria-label="Allowance settings type">
                <button type="button" className={mode==='module'?'is-active':''} aria-pressed={mode==='module'} disabled={busy} onClick={()=>switchMode('module')}>Module allowances</button>
                {choices.operations.length>0 && <button type="button" className={mode==='operation'?'is-active':''} aria-pressed={mode==='operation'} disabled={busy} onClick={()=>switchMode('operation')}>Advanced operation allowances</button>}
            </div>
            {advancedSaved>0 && <p className="pm-admin-hint">{advancedSaved} additional operation {advancedSaved===1?'rule remains':'rules remain'} active. Review them below or use Advanced operation allowances to edit them. Saving a module limit never removes an existing operation limit.</p>}
            <form aria-label={`Edit allowances for ${scope}`} className="pm-ai-admin-form" onSubmit={e=>{e.preventDefault();void save(true);}}>
                {mode==='module' ? <AdminChoice id={`${id}-module`} label="Module" value={feature} options={choices.modules.map(module=>({value:module.code,label:module.label}))} onChange={selectFeature} disabled={busy} required/>
                    : <AdminChoice id={`${id}-operation`} label="AI operation" value={feature} options={choices.operations.map(code=>({value:code,label:title(code)}))} onChange={selectFeature} disabled={busy} required/>}
                <p className="pm-admin-hint">{mode==='module' ? selectedModule?.description : 'Advanced: apply a more specific ceiling to a single underlying operation. Module-wide and all-feature ceilings still apply.'}</p>
                <div className="pm-admin-field-grid">
                    <AdminChoice id={`${id}-period`} label="Reset period" value={period} options={periods} onChange={value=>setPeriod(value as Policy['period'])} disabled={busy} required/>
                    <label className="pm-admin-field">Maximum AI responses per period<Input disabled={busy} type="number" min={0} max={1000000} step={1} required value={responses} onChange={e=>setResponses(e.target.value)}/></label>
                </div>
                <div className="pm-admin-field-grid">
                    <label className="pm-admin-field">Output tokens per period (optional)<Input disabled={busy} type="number" min={0} max={1000000000} step={1} value={tokens} onChange={e=>setTokens(e.target.value)}/></label>
                    <label className="pm-admin-field">Reason for this change<Input disabled={busy} required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
                </div>
                <p className="pm-admin-hint">{saved ? 'An explicit rule is active for this selection.' : 'No explicit rule for this selection. Inherited limits apply.'} Periods reset at midnight in Dhaka. Zero stops new requests. Pending requests reserve a response and their output ceiling; finished requests count actual output. Only an exact operation rule replaces the old exact-feature reply limit. All-feature and module limits are additional hard caps.</p>
                <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" disabled={!validFeature || busy || !reason.trim() || responses===''}>Save allowance</Button>
                    {saved && <Button type="button" variant="outline" disabled={!validFeature||busy||!reason.trim()} onClick={()=>void save(false)}>Remove this allowance</Button>}
                </div>
            </form>
            {data.policies.length>0 && <div className="pm-ai-admin-section" aria-label="Saved allowances">
                <h3>Saved allowances ({data.policies.length})</h3>
                <p className="pm-admin-hint">Every saved rule is listed here, including advanced operation rules. Select Edit to manage that exact rule.</p>
                <ul className="grid gap-2">
                    {data.policies.map(rule=><li key={rule.feature} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                        <div className="min-w-0">
                            <strong>{title(rule.feature)}</strong>
                            <p className="pm-admin-hint">{periods.find(item=>item.value===rule.period)?.label ?? rule.period} · {rule.responses.toLocaleString()} responses{rule.output_tokens!==null ? ` · ${rule.output_tokens.toLocaleString()} output tokens` : ' · No added output-token cap'}{!choices.modules.some(module=>module.code===rule.feature) && ' · Advanced operation'}</p>
                        </div>
                        <Button type="button" size="sm" variant="outline" disabled={busy||!data.features.includes(rule.feature)} aria-label={`Edit ${title(rule.feature)}`} onClick={()=>editRule(rule.feature)}>{data.features.includes(rule.feature)?'Edit':'Unavailable'}</Button>
                    </li>)}
                </ul>
            </div>}
        </>}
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
