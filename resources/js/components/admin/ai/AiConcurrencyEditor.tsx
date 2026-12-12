import { useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import type { PlanCode } from './AiAllocationEditors';

export type ConcurrencySettings = { revision: string; limits: Record<PlanCode, number>; maximum: number };
const plans = ['free', 'plus', 'pro'] as const;
const labels = { free: 'Free', plus: 'Plus', pro: 'Pro' };
const fieldsFor = (settings: ConcurrencySettings) => ({ free: String(settings.limits.free), plus: String(settings.limits.plus), pro: String(settings.limits.pro) });

export function AiConcurrencyEditor({ settings, busy, onSave }: {
    settings: ConcurrencySettings; busy: boolean;
    onSave: (data: Pick<ConcurrencySettings, 'revision' | 'limits'>) => Promise<void>;
}) {
    const [fields, setFields] = useState(() => fieldsFor(settings));
    const dirty = plans.some(plan => fields[plan] === '' || Number(fields[plan]) !== settings.limits[plan]);
    const valid = plans.every(plan => /^\d+$/.test(fields[plan]) && Number(fields[plan]) <= settings.maximum);
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!valid || !dirty || busy) return;
        void onSave({ revision: settings.revision, limits: { free: Number(fields.free), plus: Number(fields.plus), pro: Number(fields.pro) } });
    }
    return <section className="pm-admin-panel pm-ai-admin-section">
        <div className="pm-ai-admin-section-heading"><h2>Concurrent AI requests</h2><p>Maximum simultaneous requests per member, shared across all AI tools.</p></div>
        <form className="pm-ai-admin-form" onSubmit={submit}>
            <div className="pm-ai-shared-allowance-grid">
                {plans.map(plan => <div key={plan} className="pm-ai-shared-allowance-card">
                    <label className="pm-admin-field" htmlFor={`shared-concurrency-${plan}`}><span>{labels[plan]}</span>
                        <input id={`shared-concurrency-${plan}`} type="number" min={0} max={settings.maximum} step={1} required value={fields[plan]} disabled={busy} onChange={event => setFields(old => ({ ...old, [plan]: event.target.value }))}/>
                    </label>
                </div>)}
            </div>
            <p className="pm-admin-hint">Zero pauses new AI requests. The server maximum is {settings.maximum} per member.</p>
            <div className="pm-ai-admin-form-footer pm-ai-shared-allowance-actions"><button type="button" className="pm-admin-button" disabled={busy || !dirty} onClick={() => setFields(fieldsFor(settings))}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || !dirty || !valid}><Save size={16}/>{busy ? 'Saving…' : 'Save changes'}</button></div>
        </form>
    </section>;
}
