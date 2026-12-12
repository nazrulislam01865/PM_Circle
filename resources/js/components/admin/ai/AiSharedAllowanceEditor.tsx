import { useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { type AiAllowance, type PlanCode } from './AiAllocationEditors';

export type AllowanceSettings = { revision: string; amounts: Record<PlanCode, number> };
const plans = ['free', 'plus', 'pro'] as const;
const label = { free: 'Free', plus: 'Plus', pro: 'Pro' };
const toFields = (amounts: AllowanceSettings['amounts']) => ({ free: String(amounts.free), plus: String(amounts.plus), pro: String(amounts.pro) });
const format = (value: number) => value.toLocaleString();

export function AiSharedAllowanceEditor({ settings, allowances, busy, automaticDefault, onSave }: {
    settings: AllowanceSettings; allowances: AiAllowance[]; busy: boolean; automaticDefault: boolean;
    onSave: (data: AllowanceSettings) => Promise<void>;
}) {
    const [fields, setFields] = useState(() => toFields(settings.amounts));
    const dirty = plans.some(plan => fields[plan] === '' || Number(fields[plan]) !== settings.amounts[plan]);
    const valid = plans.every(plan => /^\d+$/.test(fields[plan]) && Number(fields[plan]) <= 100000);
    const timestamp = (value: string) => new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(' ', 'T')}Z`).getTime();
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!valid || !dirty || busy) return;
        void onSave({ revision: settings.revision, amounts: { free: Number(fields.free), plus: Number(fields.plus), pro: Number(fields.pro) } });
    }
    return <section className="pm-admin-panel pm-ai-admin-section">
        <div className="pm-ai-admin-section-heading"><h2>Membership AI credits</h2><p>One balance per member, shared across all metered AI tools.</p></div>
        <form className="pm-ai-admin-form" onSubmit={submit}>
            <div className="pm-ai-shared-allowance-grid">
                {plans.map(plan => {
                    const current = allowances.filter(row => row.plan_code === plan && timestamp(row.active_from_utc) <= Date.now()).sort((a,b) => timestamp(b.active_from_utc)-timestamp(a.active_from_utc)||b.version-a.version)[0];
                    const next = allowances.filter(row => row.plan_code === plan && timestamp(row.active_from_utc) > Date.now()).sort((a,b) => timestamp(a.active_from_utc)-timestamp(b.active_from_utc))[0];
                    return <div key={plan} className="pm-ai-shared-allowance-card">
                        <label className="pm-admin-field" htmlFor={`shared-credits-${plan}`}><span>{label[plan]}</span>
                            <input id={`shared-credits-${plan}`} type="number" min={0} max={100000} step={1} required value={fields[plan]} disabled={busy} onChange={e=>setFields(old=>({...old,[plan]:e.target.value}))}/>
                        </label>
                        <p className="pm-admin-hint">{plan === 'free' ? 'One-time starter credits' : 'Credits per month'}</p>
                        {plan !== 'free' && current && !(current.auto_issue ?? automaticDefault) && <p className="pm-admin-hint">Automatic paid allocation is off.</p>}
                        {next && <p className="pm-admin-hint">Scheduled: {format(next.monthly_credits)} from {new Date(timestamp(next.active_from_utc)).toLocaleString()}.</p>}
                    </div>;
                })}
            </div>
            <p className="pm-admin-hint">Changes apply to eligible allocations. Existing credits are not removed. Membership access and provider safety limits still apply.</p>
            <div className="pm-ai-admin-form-footer pm-ai-shared-allowance-actions"><button type="button" className="pm-admin-button" disabled={busy||!dirty} onClick={()=>setFields(toFields(settings.amounts))}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy||!dirty||!valid}><Save size={16}/>{busy?'Saving…':'Save changes'}</button></div>
        </form>
    </section>;
}
