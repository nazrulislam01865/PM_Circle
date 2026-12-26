import { Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import type { SignupPlan } from './catalog';
import { dateLabel } from './presentation';

const path = '/admin/membership-validity/plans';
function Errors({errors}: {errors: Record<string,string>}) {
    return <>{Object.entries(errors).map(([key, text])=><small key={key} role="alert" className="pm-admin-error pm-course-admin-wide">{text}</small>)}</>;
}

export function CreatePlan({plans,onCreated}: {plans: SignupPlan[]; onCreated:(code:string)=>void}) {
    const form = useForm({name:'',code:'',source_plan:'',reason:''});
    return <details><summary>Create or clone a plan</summary>
        <p>Create a hidden draft. Cloning copies card text and term prices; authorized module editors also get a draft access column. AI limits and member assignments are never copied.</p>
        <form className="pm-admin-field-grid" onSubmit={e=>{e.preventDefault(); form.post(applicationUrl(path),{preserveScroll:true,onSuccess:()=>{onCreated(form.data.code); form.reset();}});}}>
            <label className="pm-admin-field"><span>Plan name</span><input required maxLength={40} value={form.data.name} onChange={e=>form.setData('name',e.target.value)}/></label>
            <label className="pm-admin-field"><span>Permanent code</span><input required pattern="[a-z][a-z0-9_]{1,11}" maxLength={12} placeholder="e.g. growth" value={form.data.code} onChange={e=>form.setData('code',e.target.value)}/><small>2–12 lowercase letters, digits or underscores. Start with a letter.</small></label>
            <div className="pm-admin-field"><label htmlFor="plan-clone-source">Start from</label><PMDropdown id="plan-clone-source" placeholder="Blank plan" value={form.data.source_plan} options={[{value:'',label:'Blank plan'},...plans.map(p=>({value:p.code,label:p.name}))]} onValueChange={v=>form.setData('source_plan',v)}/></div>
            <label className="pm-admin-field"><span>Reason</span><input required maxLength={500} value={form.data.reason} onChange={e=>form.setData('reason',e.target.value)}/></label>
            <Errors errors={form.errors}/><div><button className="pm-admin-button pm-admin-button-primary" disabled={form.processing}>Create draft</button></div>
        </form>
    </details>;
}

type Revision = {revision:number; created_at:string; action:string; reason:string; actor_id:number | null};
export function PublishPlan({plan}: {plan:SignupPlan}) {
    const {can} = useAdminAccess();
    const [history,setHistory] = useState<Revision[] | null>(null);
    const [historyError,setHistoryError] = useState('');
    const [loading,setLoading] = useState(false);
    const rev = plan.catalog_revision ?? 0;
    const state = plan.active ? 'Published' : plan.first_published_at ? 'Retired' : 'Draft';
    const form = useForm({action:plan.active ? 'retire' : 'publish',revision:'',expected_revision:rev,reviewed:false,reason:''});
    const canPublish = can('membership.publish') && plan.code!=='free';
    async function loadHistory() {
        if (loading) return;
        setLoading(true); setHistoryError('');
        try {
            const r = await fetch(applicationUrl(`${path}/${plan.code}/history`),{credentials:'same-origin',headers:{Accept:'application/json'}});
            if (!r.ok) throw Error();
            const data = await r.json(); if (!Array.isArray(data.revisions)) throw Error();
            setHistory(data.revisions);
        } catch {setHistoryError('History could not be loaded. Try again.');}
        finally {setLoading(false);}
    }
    return <div><p><strong>{state}</strong> · Revision {rev}. {plan.code==='free' ? 'Free is always the fallback.' : 'Existing member terms and receipts are preserved.'}</p>
        {(can('member_access.view') || can('ai_usage.view')) && <p>{can('member_access.view') && <Link href={applicationUrl('/admin/module-access')}>Review module access</Link>}{can('member_access.view') && can('ai_usage.view') && ' · '}{can('ai_usage.view') && <Link href={applicationUrl('/admin/ai/usage-management?tab=plans')}>Review AI limits</Link>}</p>}
        {canPublish && <details><summary>Change publication or restore a revision</summary>
            <form className="pm-admin-field-grid" onSubmit={e=>{e.preventDefault(); form.post(applicationUrl(`${path}/${plan.code}/state`),{preserveScroll:true});}}>
                <div className="pm-admin-field"><label htmlFor="plan-state-action">Action</label><PMDropdown id="plan-state-action" value={form.data.action} placeholder="Choose action" options={[{value:plan.active ? 'retire':'publish', label:plan.active ? 'Retire from new terms' : 'Publish plan'}, {value:'restore',label:'Restore prior card and price settings'}]} onValueChange={v=>{form.setData({...form.data,action:v,reviewed:false}); if(v==='restore' && !history) void loadHistory();}}/></div>
                {form.data.action === 'restore' && <div className="pm-admin-field"><label htmlFor="plan-snapshot">Previous revision</label><PMDropdown id="plan-snapshot" value={form.data.revision} placeholder="Choose revision" options={(history??[]).filter(h=>h.revision<rev).map(h=>({value:String(h.revision),label:`v${h.revision} · ${h.action} · ${dateLabel(h.created_at)}`}))} onValueChange={v=>form.setData('revision',v)}/><small>Restores prices and card text only. It does not undo retirements, charges or feature policies.</small></div>}
                <label className="pm-admin-field"><span>Reason for change</span><input required maxLength={500} value={form.data.reason} onChange={e=>form.setData('reason',e.target.value)}/></label>
                <label className="pm-course-admin-publish pm-course-admin-wide"><input type="checkbox" required checked={form.data.reviewed} onChange={e=>form.setData('reviewed',e.target.checked)}/> I reviewed the plan, duration, price, module access and AI limits. Unconfigured features stay off; publishing does not grant AI credits or enable checkout.</label>
                <Errors errors={form.errors}/><div><button className="pm-admin-button pm-admin-button-primary" disabled={form.processing || !form.data.reviewed || (form.data.action==='restore' && !form.data.revision)}>Confirm {form.data.action}</button></div>
            </form>
        </details>}
        <button type="button" className="pm-admin-button" disabled={loading} onClick={()=>void loadHistory()}>{loading?'Loading…':'View recent catalog history'}</button>
        {historyError && <p role="alert">{historyError}</p>}{history && <ul>{history.length ? history.map(h=><li key={h.revision}>v{h.revision} · {dateLabel(h.created_at)} · {h.action} · {h.actor_id ? `Staff #${h.actor_id}` : 'System'}: {h.reason}</li>):<li>No recorded changes yet.</li>}</ul>}
    </div>;
}
