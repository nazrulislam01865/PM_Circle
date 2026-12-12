import { useState, type FormEvent, type ReactNode } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AiAllowance, PlanCode } from './AiAllocationEditors';
import type { ConcurrencySettings } from './AiConcurrencyEditor';

const plans = ['free', 'plus', 'pro'] as const;
const paidPlans = ['plus', 'pro'] as const;
const labels = { free: 'Free', plus: 'Plus', pro: 'Pro' };
type Allocation = Record<'plus' | 'pro', { auto_issue: boolean; include_complimentary: boolean }>;
export type PlanAllowanceSettings = { revision: string; amounts: Record<PlanCode, number>; allocation: Allocation };
export type PlanConfiguration = { allowances?: PlanAllowanceSettings; concurrency?: Pick<ConcurrencySettings, 'revision' | 'limits'> };
const stringFields = (values?: Record<PlanCode, number>) => ({ free: String(values?.free ?? ''), plus: String(values?.plus ?? ''), pro: String(values?.pro ?? '') });
const numberFields = (values: Record<PlanCode, string>) => ({ free: Number(values.free), plus: Number(values.plus), pro: Number(values.pro) });
const validFields = (values: Record<PlanCode, string>, max: number) => plans.every(plan => /^\d+$/.test(values[plan]) && Number(values[plan]) <= max);
const utcMillis = (value: string) => new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(' ', 'T')}Z`).getTime();

export function AiPlanConfiguration({ allowance, concurrency, scheduled, busy, onSave, controls }: {
    allowance: PlanAllowanceSettings | null; concurrency: ConcurrencySettings | null; scheduled: AiAllowance[]; busy: boolean;
    onSave: (data: PlanConfiguration) => Promise<void>; controls?: ReactNode;
}) {
    const [amounts, setAmounts] = useState(() => stringFields(allowance?.amounts));
    const [limits, setLimits] = useState(() => stringFields(concurrency?.limits));
    const [allocation, setAllocation] = useState(() => allowance?.allocation);
    const creditsDirty = !!allowance && (plans.some(p => amounts[p] !== String(allowance.amounts[p])) || paidPlans.some(p => allocation?.[p].auto_issue !== allowance.allocation[p].auto_issue || allocation?.[p].include_complimentary !== allowance.allocation[p].include_complimentary));
    const limitsDirty = !!concurrency && plans.some(p => limits[p] !== String(concurrency.limits[p]));
    const dirty = creditsDirty || limitsDirty;
    const valid = (!allowance || validFields(amounts, 100000)) && (!concurrency || validFields(limits, concurrency.maximum));
    function reset() { setAmounts(stringFields(allowance?.amounts)); setLimits(stringFields(concurrency?.limits)); setAllocation(allowance?.allocation); }
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!dirty || !valid || busy) return;
        void onSave({ ...(creditsDirty && allowance && allocation ? { allowances: { revision: allowance.revision, amounts: numberFields(amounts), allocation } } : {}), ...(limitsDirty && concurrency ? { concurrency: { revision: concurrency.revision, limits: numberFields(limits) } } : {}) });
    }
    return <section className="pm-admin-panel pm-ai-admin-section">
        <div className="pm-ai-admin-section-heading"><h2>Membership AI configuration</h2><p>One credit balance and concurrency limit per member, shared across eligible AI tools.</p></div>
        <form className="pm-ai-admin-form" onSubmit={submit}>
            <div className="pm-ai-shared-allowance-grid">
                {plans.map(plan => {
                    const next = scheduled.find(row => row.plan_code === plan && utcMillis(row.active_from_utc) > Date.now());
                    return <div key={plan} className="pm-ai-plan-fields">
                        <h3>{labels[plan]}</h3>
                        {allowance && <div className="pm-admin-field"><Label htmlFor={`plan-credit-${plan}`}>{plan === 'free' ? 'One-time starter credits' : 'Credits per month'}</Label><Input id={`plan-credit-${plan}`} type="number" min={0} max={100000} step={1} required value={amounts[plan]} disabled={busy} onChange={e => setAmounts(old => ({ ...old, [plan]: e.target.value }))}/></div>}
                        {concurrency && <div className="pm-admin-field"><Label htmlFor={`plan-concurrent-${plan}`}>Concurrent requests</Label><Input id={`plan-concurrent-${plan}`} type="number" min={0} max={concurrency.maximum} step={1} required value={limits[plan]} disabled={busy} onChange={e => setLimits(old => ({ ...old, [plan]: e.target.value }))}/></div>}
                        {plan !== 'free' && allocation && (['auto_issue', 'include_complimentary'] as const).map(key => <div className="pm-ai-plan-check" key={key}><Checkbox id={`${plan}-${key}`} checked={allocation[plan][key]} disabled={busy} onCheckedChange={value => setAllocation(old => old && ({ ...old, [plan]: { ...old[plan], [key]: value === true } }))}/><Label htmlFor={`${plan}-${key}`}>{key === 'auto_issue' ? 'Automatic monthly allocation' : 'Include complimentary members'}</Label></div>)}
                        {next && <p className="pm-admin-hint">Scheduled: {next.monthly_credits.toLocaleString()} credits from {new Date(utcMillis(next.active_from_utc)).toLocaleString()}.</p>}
                    </div>;
                })}
            </div>
            {concurrency && <p className="pm-admin-hint">Zero concurrent requests pauses new AI requests. Server maximum: {concurrency.maximum} per member.</p>}
            {allowance && <p className="pm-admin-hint">Changes apply to eligible allocations. Existing credits are not removed.</p>}
            <div className="pm-ai-admin-form-footer pm-ai-shared-allowance-actions"><Button type="button" variant="outline" className="pm-admin-button" disabled={busy || !dirty} onClick={reset}>Cancel</Button><Button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || !dirty || !valid}><Save size={16}/>{busy ? 'Saving…' : 'Save changes'}</Button></div>
        </form>
        {controls && <div className="pm-ai-admin-related pm-ai-plan-links">{controls}</div>}
    </section>;
}
