import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { Save } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import type { InterviewPracticeConfig } from '@/components/interview/types';

const focusFields = (settings: InterviewPracticeConfig) => Object.fromEntries(settings.role_profiles.map(item => [item.role, item.focus.join('\n')]));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function InterviewPracticeSettings({ settings, roles }: { settings: InterviewPracticeConfig; roles: { value: string; label: string }[] }) {
    const [baseline, setBaseline] = useState(settings);
    const [draft, setDraft] = useState(settings);
    const [role, setRole] = useState(settings.role_profiles[0]?.role ?? '');
    const [focusText, setFocusText] = useState(() => focusFields(settings));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const profileIndex = draft.role_profiles.findIndex(item => item.role === role);
    const profile = draft.role_profiles[profileIndex];
    const change = <K extends keyof InterviewPracticeConfig,>(key: K, value: InterviewPracticeConfig[K]) => setDraft(old => ({ ...old, [key]: value }));
    const profiles = draft.role_profiles.map(item => ({ ...item, focus: [...new Set((focusText[item.role] ?? '').split('\n').map(line => line.trim()).filter(Boolean))] }));
    // Only send edited fields. Existing labels and untouched optional settings stay in the database.
    const optional = { allow_new_sessions: draft.allow_new_sessions, allow_job_description: draft.allow_job_description, hero_title: draft.hero_title, hero_description: draft.hero_description, recommended_common_percent: draft.recommended_common_percent, focus_percent: draft.focus_percent, focus_common_percent: draft.focus_common_percent, role_profiles: profiles };
    const changes = Object.fromEntries(Object.entries(optional).filter(([key, value]) => !same(value, baseline[key as keyof typeof optional])));
    const dirty = draft.minutes_per_question !== baseline.minutes_per_question || Object.keys(changes).length > 0;
    const reset = (saved: InterviewPracticeConfig) => {
        setBaseline(saved); setDraft(saved); setFocusText(focusFields(saved)); setErrors({});
        setRole(current => saved.role_profiles.some(item => item.role === current) ? current : saved.role_profiles[0]?.role ?? '');
    };
    const save = (event: FormEvent) => {
        event.preventDefault();
        if (busy || !dirty) return;
        setBusy(true); setErrors({});
        router.put(applicationUrl('/admin/interview-preparation/settings'), { minutes_per_question: draft.minutes_per_question, ...changes }, {
            preserveScroll: true, onError: setErrors,
            onSuccess: page => reset(page.props.settings as InterviewPracticeConfig),
            onFinish: () => setBusy(false),
        });
    };
    const error = (key: string) => errors[key] && <small role="alert" className="pm-admin-error">{errors[key]}</small>;
    const numberField = (key: 'minutes_per_question' | 'recommended_common_percent' | 'focus_percent' | 'focus_common_percent', label: string, min: number, max: number) => <label className="pm-admin-field"><span>{label} <span className="pm-admin-error pm-interview-required" aria-hidden="true">*</span></span><input type="number" required min={min} max={max} value={Number.isFinite(draft[key]) ? draft[key] : ''} aria-invalid={!!errors[key] || undefined} onChange={event => change(key, event.target.valueAsNumber)}/>{error(key)}</label>;
    return <form noValidate onSubmit={save} className="pm-interview-config">
        <fieldset disabled={busy} className="pm-interview-inline-fields">
        <section className="pm-admin-panel pm-interview-practice-panel">
            <div className="pm-interview-admin-title"><div><h2>Practice settings</h2><p>Changes apply to new sessions only.</p></div></div>
            <div className="pm-admin-field-grid">
                {numberField('minutes_per_question', 'Minutes per question', 1, 30)}
                <div className="pm-interview-config-options"><label className="pm-interview-admin-checkbox"><input type="checkbox" checked={draft.allow_new_sessions} onChange={event => change('allow_new_sessions', event.target.checked)}/>Allow new interview sessions</label><label className="pm-interview-admin-checkbox"><input type="checkbox" checked={draft.allow_job_description} onChange={event => change('allow_job_description', event.target.checked)}/>Enable job description targeting and upload</label></div>
            </div>
            {error('allow_new_sessions')}{error('allow_job_description')}
        <section className="pm-interview-practice-section" aria-labelledby="interview-content-heading">
            <h3 id="interview-content-heading">Member page content</h3>
            <div className="pm-admin-field-grid">
                <label className="pm-admin-field"><span>Banner title</span><textarea required maxLength={120} rows={2} value={draft.hero_title} aria-invalid={!!errors.hero_title || undefined} onChange={event => change('hero_title', event.target.value)}/>{error('hero_title')}</label>
                <label className="pm-admin-field"><span>Banner description</span><textarea required maxLength={500} rows={2} value={draft.hero_description} aria-invalid={!!errors.hero_description || undefined} onChange={event => change('hero_description', event.target.value)}/>{error('hero_description')}</label>
            </div>
        </section>
        <section className="pm-interview-practice-section" aria-labelledby="interview-selection-heading">
            <h3 id="interview-selection-heading">Question selection</h3>
            <div className="pm-admin-field-grid pm-interview-mix-grid">
                {numberField('recommended_common_percent', 'Recommended mix: common questions (%)', 0, 100)}
                {numberField('focus_percent', 'Focus mix: focus-area questions (%)', 1, 100)}
                {numberField('focus_common_percent', 'Focus mix: common questions (%)', 0, 100)}
            </div>
            <p className="pm-admin-hint">The remaining percentage is used for role and industry scenarios. Common-only practice uses 100% common questions.</p>
        </section>
        <section className="pm-interview-practice-section" aria-labelledby="interview-role-heading">
            <h3 id="interview-role-heading">Professions &amp; focus areas</h3>
            <div className="pm-admin-field-grid">
                <AdminChoice id="interview-config-role" label="Target role" disabled={busy} value={role} onChange={setRole} options={roles}/>
                {profile && <>
                <label className="pm-admin-field"><span>Profession</span><input required maxLength={100} value={profile.profession} onChange={event => change('role_profiles', draft.role_profiles.map(item => item.role === role ? { ...item, profession: event.target.value } : item))} aria-invalid={!!errors[`role_profiles.${profileIndex}.profession`] || undefined}/>{error(`role_profiles.${profileIndex}.profession`)}</label>
                <label className="pm-admin-field pm-interview-focus-field"><span>Focus areas</span><textarea rows={5} value={focusText[role] ?? ''} onChange={event => setFocusText(old => ({ ...old, [role]: event.target.value }))}/><small>One per line, up to 30 areas. Leave empty to hide focus-area mode for this role.</small></label>
                </>}
            </div>
            {Object.entries(errors).filter(([key]) => key.startsWith('role_profiles')).map(([key, value]) => <p key={key} className="pm-admin-error" role="alert">{key.startsWith('role_profiles.') ? `${roles.find(item => item.value === draft.role_profiles[Number(key.split('.')[1])]?.role)?.label ?? 'Role'}: ` : ''}{value}</p>)}
        </section>
        </section>
        </fieldset>
        <div className="pm-interview-config-actions pm-interview-sticky-actions"><button type="button" className="pm-admin-button" disabled={busy || !dirty} onClick={() => reset(baseline)}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || !dirty}><Save size={17}/>{busy ? 'Saving…' : 'Save settings'}</button></div>
    </form>;
}
