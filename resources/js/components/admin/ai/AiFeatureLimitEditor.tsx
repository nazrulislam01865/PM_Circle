import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { AdminChoice } from '@/components/admin/AdminChoice';

export type FeatureLimit = { code: string; credits: number | null; daily_limit: number | null; daily_usd: string | number | null; editable_member_limits: boolean; shared_credit_wallet: boolean; requires_positive_credits?: boolean; output_token_limit?: number; lesson_context_bytes?: number; lesson_history_messages?: number };
export const aiFeatureLabels: Record<string, string> = {
    course_starting_point: 'Find Your Starting Point', lesson_ai_assistant: 'Course AI Assistant', ask_ai: 'Ask AI', pmp_explain: 'PMP question explanations', pmp_followup: 'PMP follow-up tutoring',
    resume_analyze: 'Résumé analysis', resume_rewrite: 'Résumé writing suggestions', resume_extract: 'Résumé extraction',
    interview_answer_review: 'Interview answer review', daily_challenge_review: 'Daily Challenge answer review', scenario_generate: 'Daily Challenge generation',
    trend_draft: 'Career Trends generation', scenario_review: 'Scenario review', scenario_comment_review: 'Scenario comment review',
    newsletter_scan: 'Newsletter scan', newsletter_write: 'Newsletter writing', content_translate: 'Website translation',
};
const values = (row: FeatureLimit) => ({ credit_tariff: String(row.credits ?? ''), request_daily_limit: String(row.daily_limit ?? ''), daily_usd: String(row.daily_usd ?? ''), output_token_limit: String(row.output_token_limit ?? ''), lesson_context_bytes: String(row.lesson_context_bytes ?? ''), lesson_history_messages: String(row.lesson_history_messages ?? '') });

function FeatureForm({ row, busy, onSave }: {row: FeatureLimit; busy: boolean; onSave: (code: string, data: Record<string, number | null>) => Promise<string | null>}) {
    const initial = values(row);
    const [fields, setFields] = useState(initial);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {setFields(values(row));}, [row.code, row.credits, row.daily_limit, row.daily_usd, row.output_token_limit, row.lesson_context_bytes, row.lesson_history_messages]);
    const dirty = Object.keys(initial).some(key => fields[key as keyof typeof fields] !== initial[key as keyof typeof fields]);
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy || !dirty) return;
        const data: Record<string, number | null> = {};
        if (row.code !== 'resume_extract' && row.editable_member_limits && row.credits !== null && fields.credit_tariff !== initial.credit_tariff) data.credit_tariff = Number(fields.credit_tariff);
        if (row.code === 'resume_extract' && fields.request_daily_limit !== initial.request_daily_limit) data.request_daily_limit = fields.request_daily_limit === '' ? null : Number(fields.request_daily_limit);
        if ((!row.shared_credit_wallet || row.code === 'resume_extract') && fields.daily_usd !== initial.daily_usd) data.daily_usd = fields.daily_usd === '' ? null : Number(fields.daily_usd);
        if (row.code === 'lesson_ai_assistant') {
            for (const key of ['output_token_limit', 'lesson_context_bytes', 'lesson_history_messages'] as const) {
                if (fields[key] !== initial[key]) data[key] = Number(fields[key]);
            }
        }
        setError(null);
        void onSave(row.code, data).then(setError);
    };
    return <form className="pm-ai-admin-form" onSubmit={submit}>
        <div className={row.shared_credit_wallet ? "pm-admin-field-grid pm-admin-field-stack" : "pm-admin-field-grid"}>
            {row.code === 'resume_extract' ? <div className="pm-admin-field"><span>Shared credit rate</span><strong>{row.credits ?? 'Not configured'} credits / 1,000 tokens</strong><small className="pm-admin-hint">Uses the résumé writing rate; change it by selecting Résumé writing suggestions. Extraction uses the same member wallet.</small></div> : row.editable_member_limits && row.credits !== null ? <label className="pm-admin-field"><span>{['resume_rewrite', 'interview_answer_review'].includes(row.code) ? 'Credits per 1,000 generation tokens' : 'Credits per request'}</span><input required type="number" min={row.requires_positive_credits ? 1 : 0} max={100000} value={fields.credit_tariff} disabled={busy} onChange={e=>setFields(old=>({...old,credit_tariff:e.target.value}))}/><small className="pm-admin-hint">{['resume_rewrite', 'interview_answer_review'].includes(row.code) ? 'Actual generation usage is charged; unused reserved credits are released.' : 'Deducted from the same member wallet, not a separate allocation.'}</small></label> : <div className="pm-admin-field"><span>Member credit charge</span><strong>{row.credits ?? 0} credits</strong><small className="pm-admin-hint">Existing service policy; not adjustable here.</small></div>}
            {row.code === 'resume_extract' ? <label className="pm-admin-field"><span>Daily extraction requests per member</span><input type="number" min={1} max={20} required value={fields.request_daily_limit} disabled={busy} onChange={e=>setFields(old=>({...old,request_daily_limit:e.target.value}))}/><small className="pm-admin-hint">Private extraction has a mandatory safety limit.</small></label> : row.shared_credit_wallet ? null : <div className="pm-admin-field"><span>Daily member limit</span><small className="pm-admin-hint">{row.code==='daily_challenge_review'?'Free review limit is managed in Daily Challenge settings.':'Editorial operation; not a member allocation.'}</small></div>}
            {(!row.shared_credit_wallet || row.code === 'resume_extract') && <label className="pm-admin-field"><span>Additional daily provider budget (USD)</span><input type="number" min={0} max={100000} step="0.000001" placeholder="Use global budget only" value={fields.daily_usd} disabled={busy} onChange={e=>setFields(old=>({...old,daily_usd:e.target.value}))}/><small className="pm-admin-hint">Blank means no extra feature spending cap; global and credential safeguards still apply.</small></label>}
        </div>
        {row.code === 'lesson_ai_assistant' && <div className="pm-ai-admin-section">
            <div className="pm-ai-admin-section-heading"><h2>Course AI response limits</h2><p>Applied to new lesson AI requests. These settings do not change the configured connection.</p></div>
            <div className="pm-admin-field-grid">
                <label className="pm-admin-field"><span>Maximum output tokens</span><input type="number" min={50} max={5000} required value={fields.output_token_limit} disabled={busy} onChange={e=>setFields(old=>({...old,output_token_limit:e.target.value}))}/></label>
                <label className="pm-admin-field"><span>Maximum lesson context (UTF-8 bytes)</span><input type="number" min={6000} max={18000} step={1} required value={fields.lesson_context_bytes} disabled={busy} onChange={e=>setFields(old=>({...old,lesson_context_bytes:e.target.value}))}/></label>
                <AdminChoice id="central-lesson-history" label="Recent conversation messages" value={fields.lesson_history_messages} options={[0,2,4,6,8,10,12].map(value=>({value:String(value),label:String(value)}))} disabled={busy} onChange={value=>setFields(old=>({...old,lesson_history_messages:value}))}/>
            </div>
            <p className="pm-admin-hint">Long lessons use relevant sections within the context budget. No AI request is sent when saving.</p>
        </div>}
        {row.requires_positive_credits && Number(row.credits) <= 0 && <p className="pm-admin-error" role="alert">Set a positive credit charge to enable wallet-funded requests.</p>}
        {error && <p className="pm-admin-error" role="alert">{error}</p>}
        <div className="pm-ai-admin-form-footer"><Button type="button" variant="outline" className="pm-admin-button" disabled={busy||!dirty} onClick={()=>{setFields(initial);setError(null);}}>Cancel</Button><Button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy||!dirty}>{busy?'Saving…':'Save changes'}</Button></div>
    </form>;
}

export function AiFeatureLimitEditor({ rows, busy, onSave, initialFeature }: {rows: FeatureLimit[]; busy: boolean; initialFeature?: string | null; onSave: (code: string, data: Record<string, number | null>) => Promise<string | null>}) {
    const [selected, setSelected] = useState(initialFeature && rows.some(row=>row.code===initialFeature) ? initialFeature : rows[0]?.code ?? '');
    const row = rows.find(item=>item.code===selected);
    return <section className="pm-admin-panel pm-ai-admin-section" id="feature-limits">
        <div className="pm-ai-admin-section-heading"><h2>Credit pricing &amp; safety</h2><p>Configure how credits are consumed. These settings do not allocate additional credits to a member.</p></div>
        {rows.length ? <><AdminChoice id="central-ai-feature-limit" label="AI operation" value={selected} options={rows.map(item=>({value:item.code,label:aiFeatureLabels[item.code]??item.code}))} onChange={setSelected} disabled={busy}/>{row && <FeatureForm key={row.code} row={row} busy={busy} onSave={onSave}/>}</> : <p>No AI operations are configured.</p>}
    </section>;
}
