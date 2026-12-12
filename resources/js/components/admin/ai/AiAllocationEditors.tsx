import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Save } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type PlanCode = 'free' | 'plus' | 'pro';
export type AiAllowance = { id: number; plan_code: string; version: number; monthly_credits: number; active_from_utc: string; auto_issue?: boolean | null; include_complimentary?: boolean | null };

const fmt = (value: number | string | null | undefined) => Number(value ?? 0).toLocaleString();
const utcFromLocal = (value: string) => new Date(value).toISOString();
const utcMillis = (value: string) => new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(' ', 'T')}Z`).getTime();
const dateLocal = () => {
    const value = new Date(Date.now() + 5 * 60_000);
    return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return <label className="pm-admin-field"><span>{label}</span>{children}{hint && <small className="pm-admin-hint">{hint}</small>}</label>;
}

export function AiMonthlyCreditEditor({ plan, record, upcoming, busy, onSave, complimentaryDefault }: {
    plan: 'plus' | 'pro'; record?: AiAllowance; upcoming?: AiAllowance; busy: boolean; complimentaryDefault: boolean;
    onSave: (plan: 'plus' | 'pro', payload: Record<string, unknown>) => Promise<void>;
}) {
    const [credits, setCredits] = useState(() => record ? String(record.monthly_credits) : '');
    const [autoIssue, setAutoIssue] = useState(record?.auto_issue ?? true);
    const [complimentary, setComplimentary] = useState(record?.include_complimentary ?? complimentaryDefault);
    const [effective, setEffective] = useState(dateLocal);
    const [scheduled, setScheduled] = useState(false);
    const [reason, setReason] = useState('');
    useEffect(() => { setCredits(record ? String(record.monthly_credits) : ''); setAutoIssue(record?.auto_issue ?? true); setComplimentary(record?.include_complimentary ?? complimentaryDefault); }, [record, complimentaryDefault]);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        await onSave(plan, { plan_code: plan, monthly_credits: Number(credits), auto_issue: autoIssue, include_complimentary: complimentary, ...(scheduled ? { active_from_utc: utcFromLocal(effective) } : {}), reason: reason.trim() });
    }
    return <form className="pm-ai-admin-credit-card pm-ai-admin-form" onSubmit={event => void submit(event)}>
        <div><strong>Monthly AI credits</strong><p className="pm-admin-hint">Current: {record ? `${fmt(record.monthly_credits)} credits` : 'Not configured'}. An active increase tops up the current eligible cycle; purchased credits and existing usage are unchanged.</p>{upcoming && <p className="pm-admin-hint">Next: {fmt(upcoming.monthly_credits)} credits from {new Date(utcMillis(upcoming.active_from_utc)).toLocaleString()}.</p>}</div>
        <Field label="Credits / month" hint="Zero stops new monthly allocations; existing credits are unaffected."><input type="number" required min="0" max="100000" step="1" value={credits} onChange={e => setCredits(e.target.value)}/></Field>
        <label className="pm-admin-field"><span><input type="checkbox" checked={autoIssue} onChange={e => setAutoIssue(e.target.checked)}/> Automatically allocate to paid members</span></label>
        <label className="pm-admin-field"><span><input type="checkbox" checked={complimentary} onChange={e => setComplimentary(e.target.checked)}/> Include complimentary members</span></label>
        <Field label="Activation"><Select value={scheduled ? 'scheduled' : 'now'} onValueChange={value => setScheduled(value === 'scheduled')}><SelectTrigger className="pm-ai-admin-choice-trigger" aria-label="Credit activation"><SelectValue /></SelectTrigger><SelectContent className="pm-ai-admin-choice-menu" position="popper"><SelectItem value="now">Immediately</SelectItem><SelectItem value="scheduled">Schedule</SelectItem></SelectContent></Select></Field>
        {scheduled && <Field label="Effective from (local time)"><input type="datetime-local" required value={effective} onChange={e => setEffective(e.target.value)}/></Field>}
        <Field label="Reason for change"><textarea required maxLength={500} value={reason} onChange={e => setReason(e.target.value)}/></Field>
        <button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={busy}><Save size={17}/>{busy ? 'Saving…' : 'Save monthly credits'}</button>
    </form>;
}
