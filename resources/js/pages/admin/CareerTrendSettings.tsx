import { EditorialCoverSettings } from '@/components/admin/ai/EditorialCoverSettings';
import { Field, SettingsDisclosure } from '@/components/admin/ai/SettingsShared';
import { TrendDraftWorkspace } from '@/components/admin/career-trends/TrendDraftWorkspace';
import { WorkspaceConnectionPicker } from '@/components/admin/ai/WorkspaceConnectionPicker';
import { Head, router, useForm } from '@inertiajs/react';
import { CalendarDays, Clock3, FileText, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { IntegrationCard, ConnectionDialogContent } from '@/components/admin/ai/ConnectionControls';
import { useDiagnosticTest } from '@/components/admin/ai/useDiagnosticTest';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { AdminCreatableMultiChoice } from '@/components/admin/AdminCreatableMultiChoice';
import { publishingPreview } from '@/components/admin/career-trends/schedule';

type Provider = 'openai' | 'gemini';
type Connection = { provider: Provider; label: string; model: string | null; connected: boolean; code: string | null; message: string; checked_at: string | null; pending?: boolean; request_id?: string };
type Settings = {
    ai_provider: Provider;
    cover_enabled: boolean; cover_prompt: string; automation_enabled: boolean; keywords: string; template_tone: string; template_summary: string; template_body: string;
    frequency: string; publish_day: string; publish_time: string; timezone: string;
    lead_hours: string; publishing_mode: string; topics: string[]; target_levels: string[];
    market: string; language: string; title_pattern: string; sections: string[];
    source_policy: string; lookback_days: string; minimum_sources: string;
    include_source_links: boolean; include_source_dates: boolean; insufficient_sources: string;
};
type Option = { value: string; label: string };
type Props = { coverModel: string; coverConnection: string; settings: Settings; options: Record<string, Option[]>; connections: Record<Provider, Connection> };
type SelectKey = Exclude<keyof Settings, 'ai_provider' | 'topics' | 'target_levels' | 'sections' | 'include_source_links' | 'include_source_dates' | 'title_pattern' | 'automation_enabled' | 'keywords' | 'template_tone' | 'template_summary' | 'template_body' | 'cover_enabled' | 'cover_prompt'>;

function SettingsPanel({ title, children }: { title: string; children: ReactNode }) {
    return <section className="pm-admin-panel pm-career-settings-panel"><h2>{title}</h2>{children}</section>;
}

function CheckField({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
    return <label className="pm-admin-check-row pm-career-settings-check"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/><span>{children}</span></label>;
}

const timeOptions = Array.from({ length: 96 }, (_, i) => {
    const hour = Math.floor(i / 4), minute = (i % 4) * 15;
    const value = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    return { value, label: `${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}` };
});

export default function CareerTrendSettings({ settings, options, connections, coverModel, coverConnection }: Props) {
    const form = useForm<Settings>(settings);
    const [connectionOpen, setConnectionOpen] = useState(false);
    const [routingBusy, setRoutingBusy] = useState(false);
    const [operationReady, setOperationReady] = useState(false);
    const onOperationState = useCallback((_code: string, _saved: unknown, ready: boolean) => setOperationReady(ready), []);
    const [tested, setTested] = useState<Partial<Record<Provider, Connection>>>({});
    const { busy: testing, retrySeconds, begin, finish, rateLimited } = useDiagnosticTest();
    const abortTest = useRef<AbortController | null>(null);
    useEffect(() => () => abortTest.current?.abort(), []);
    const [testError, setTestError] = useState('');
    const [dialog, setDialog] = useState<'draft' | 'connection'>('draft');
    const dialogRef = useRef<HTMLDialogElement>(null);
    const schedule = publishingPreview(form.data);
    const errorFor = (key: keyof Settings) => form.errors[key] ?? Object.entries(form.errors).find(([name]) => name.startsWith(`${key}.`))?.[1];
    const choice = (key: SelectKey, label: string) => <AdminChoice id={`career-trends-${key}`} label={label} value={form.data[key]}
        options={key === 'publish_time' ? (timeOptions.some(item => item.value === form.data.publish_time) ? timeOptions : [...timeOptions, { value: form.data.publish_time, label: form.data.publish_time }]) : options[key]}
        onChange={value => form.setData(key, value)} error={errorFor(key)} required/>;
    const instruction = (key: 'keywords' | 'template_tone' | 'template_summary' | 'template_body', label: string, maxLength = 1000) => <Field id={`career-trends-${key}`} label={label} error={errorFor(key)}><textarea id={`career-trends-${key}`} rows={3} maxLength={maxLength} value={form.data[key]} aria-invalid={!!errorFor(key)} onChange={event => form.setData(key, event.target.value)}/></Field>;
    const multi = (key: 'topics' | 'target_levels', label: string) => <AdminCreatableMultiChoice id={`career-trends-${key}`} label={label} options={options[key]}
        value={form.data[key]} onChange={value => form.setData(key, value)} maxSelections={500} error={errorFor(key)}/>;
    const showDialog = (kind: 'draft' | 'connection') => { setDialog(kind); setOperationReady(false); setConnectionOpen(kind === 'connection'); dialogRef.current?.showModal(); };
    useEffect(() => { setTested({}); }, [connections]);
    const connection = tested[form.data.ai_provider] ?? connections[form.data.ai_provider];
    const testConnection = async () => {
        const provider = form.data.ai_provider;
        if (routingBusy || !operationReady || provider !== settings.ai_provider) return;
        if (!begin()) return;
        setTestError('');
        const controller = new AbortController(); abortTest.current = controller;
        try {
            const response = await fetch('/admin/ai/career-trends/connection-test', {
                method: 'POST', credentials: 'same-origin', signal: controller.signal, headers: {
                    Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '',
                }, body: JSON.stringify({ provider }),
            });
            if (rateLimited(response)) return;
            if (!response.ok) throw new Error(`Unable to check connection (${response.status}).`);
            let result: Connection = await response.json();
            setTested(previous => ({ ...previous, [provider]: result }));
            const started = Date.now();
            while (result.pending && result.request_id && !controller.signal.aborted) {
                if (Date.now() - started > 180_000) throw new Error('Test still pending. Check the editorial queue and reload this page for the latest status.');
                await new Promise(resolve => setTimeout(resolve, 3000));
                const poll = await fetch(`/admin/ai/career-trends/connection-test/${encodeURIComponent(result.request_id)}`, {
                    credentials: 'same-origin', signal: controller.signal, headers: { Accept: 'application/json' },
                });
                if (rateLimited(poll)) return;
                if (!poll.ok) throw new Error(`Unable to read test status (${poll.status}).`);
                result = await poll.json();
                setTested(previous => ({ ...previous, [provider]: result }));
            }
        } catch (error) {
            if (controller.signal.aborted) return;
            const message = error instanceof Error ? error.message : 'Unable to check connection.';
            setTestError(message);
        } finally { if (!controller.signal.aborted) finish(); }
    };
    const actions = <div className="pm-career-settings-actions"><button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => showDialog('draft')}>Preview draft</button>
        <button type="submit" form="career-trends-settings" className="pm-admin-button pm-admin-button-primary" disabled={form.processing}>{form.processing ? 'Saving…' : 'Save settings'}</button></div>;

    return <AdminLayout title="Career Trends settings" subtitle="Configure how AI generates and publishes approved reports." active="/admin/ai/career-trends" headingAction={actions}>
        <Head title="Career Trends settings | PMwaypoint"/>
        <form id="career-trends-settings" className="pm-career-settings" onSubmit={event => { event.preventDefault(); form.put('/admin/ai/career-trends', { preserveScroll: true }); }}>
            {form.recentlySuccessful && <p role="status" className="pm-admin-notice pm-admin-notice-success">Settings saved successfully.</p>}
            {form.hasErrors && <p role="alert" className="pm-admin-notice pm-admin-notice-error">Please correct the highlighted settings and try again.</p>}
            <div className="pm-career-settings-grid">
                <div className="pm-career-settings-column">
                    <SettingsPanel title="Schedule & approval">
                        <AdminChoice id="career-trends-automation" label="Automation" value={String(form.data.automation_enabled)} options={[{value:'false',label:'Disabled'},{value:'true',label:'Enabled'}]} onChange={value => form.setData('automation_enabled', value === 'true')} error={errorFor('automation_enabled')}/>
                        {choice('frequency', 'Frequency')}{form.data.frequency === 'weekly' && choice('publish_day', 'Publish day')}{choice('publish_time', 'Publish time')}
                        {choice('timezone', 'Time zone')}{choice('lead_hours', 'Draft lead time')}{choice('publishing_mode', 'Publishing mode')}
                    </SettingsPanel>
                    <SettingsPanel title="Topics & audience">
                        {instruction('keywords', 'Keywords (optional)')}<p className="pm-admin-hint">Comma-separated keywords stay active for every run. AI does not rotate them. Reports require fresh verified sources.</p>
                        {multi('topics', 'Topics')}{multi('target_levels', 'Target levels')}{choice('market', 'Market')}{choice('language', 'Language')}
                    </SettingsPanel>
                    <SettingsPanel title="Publishing preview"><div className="pm-career-settings-preview" aria-live="polite" title="Next complete draft and publication window">
                        <div><FileText aria-hidden="true"/><span>Next full draft window</span><span>{schedule.draft}</span></div>
                        <div><CalendarDays aria-hidden="true"/><span>Planned publication</span><span>{schedule.publish}</span></div>
                        <div><Clock3 aria-hidden="true"/><span>{form.data.timezone === 'Asia/Dhaka' ? 'Bangladesh time' : form.data.timezone}</span></div>
                        <div><ShieldCheck aria-hidden="true"/><span>{form.data.automation_enabled ? 'Automation enabled · Approval required' : 'Automation disabled'}</span></div>
                    </div></SettingsPanel>
                </div>
                <div className="pm-career-settings-column">
                    <SettingsPanel title="Generation template · Report template">
                        <div className="pm-admin-field"><label htmlFor="career-trends-title">Title pattern</label><input id="career-trends-title" required maxLength={160} value={form.data.title_pattern} aria-invalid={!!errorFor('title_pattern') || undefined} onChange={e => form.setData('title_pattern', e.target.value)}/>{errorFor('title_pattern') && <small role="alert" className="pm-admin-error">{errorFor('title_pattern')}</small>}</div>
                        <p className="pm-admin-hint">Use {'{week_start}'} or {'{publication_date}'} in the title pattern.</p>
                        <fieldset className="pm-career-settings-sections"><legend>Sections</legend><div>{options.sections.map(option => <CheckField key={option.value} checked={form.data.sections.includes(option.value)} onChange={checked => form.setData('sections', checked ? [...form.data.sections, option.value] : form.data.sections.filter(value => value !== option.value))}>{option.label}</CheckField>)}{errorFor('sections') && <small role="alert" className="pm-admin-error">{errorFor('sections')}</small>}</div></fieldset>
                        {instruction('template_tone', 'Language and tone')}{instruction('template_summary', 'Summary instructions')}{instruction('template_body', 'Report instructions', 2000)}
                    </SettingsPanel>
                    <SettingsPanel title="Cover image"><EditorialCoverSettings id="trend" enabled={form.data.cover_enabled} prompt={form.data.cover_prompt} model={coverModel} connection={coverConnection} onEnabled={value => form.setData('cover_enabled', value)} onPrompt={value => form.setData('cover_prompt', value)} error={errorFor('cover_prompt')} enabledError={errorFor('cover_enabled')}/></SettingsPanel>
                    <SettingsPanel title="AI integration"><IntegrationCard connection={connection} provider={form.data.ai_provider} onManage={() => showDialog('connection')} unsaved={form.data.ai_provider !== settings.ai_provider}/></SettingsPanel>
                </div>
            </div>
            <SettingsDisclosure title="Advanced sources & quality" hasError={['source_policy','lookback_days','minimum_sources','include_source_links','include_source_dates','insufficient_sources'].some(key=>Object.keys(form.errors).includes(key))}><SettingsPanel title="Sources & quality">
                {choice('source_policy', 'Sources')}{choice('lookback_days', 'Lookback')}{choice('minimum_sources', 'Minimum sources')}
                <div className="pm-career-settings-quality-checks"><CheckField checked={form.data.include_source_links} onChange={checked => form.setData('include_source_links', checked)}>Include source links</CheckField><CheckField checked={form.data.include_source_dates} onChange={checked => form.setData('include_source_dates', checked)}>Include source dates</CheckField></div>
                {choice('insufficient_sources', 'If sources are insufficient')}
            </SettingsPanel></SettingsDisclosure>
        </form>
        <TrendDraftWorkspace unsaved={form.isDirty} minimum={Number(settings.minimum_sources)}/>
        <dialog ref={dialogRef} onClose={() => setConnectionOpen(false)} className="pm-career-settings-dialog pm-ai-connection-dialog" aria-labelledby="career-dialog-title">
            <div className="pm-career-settings-dialog-head"><h2 id="career-dialog-title">{dialog === 'draft' ? 'Preview draft' : 'Manage connection'}</h2><button type="button" className="pm-admin-button" aria-label="Close dialog" onClick={() => dialogRef.current?.close()}><X size={18}/></button></div>
            {dialog === 'draft' ? <><p className="pm-admin-hint">Template preview only. No AI request is made. Scheduled drafts use recent verified sources and require editor approval.</p><h3>{form.data.title_pattern.replaceAll('{week_start}', schedule.weekStart).replaceAll('{publication_date}', schedule.publicationDate)}</h3><p>Proposed publication: {schedule.publish} ({form.data.timezone})</p><p>Keywords: {form.data.keywords || 'None'}</p><p>{form.data.template_summary}</p><p>{form.data.template_body}</p><ul>{options.sections.filter(option => form.data.sections.includes(option.value)).map(option => <li key={option.value}>{option.label}</li>)}</ul></> : <>
                <ConnectionDialogContent id="career-provider" provider={form.data.ai_provider} options={Object.values(connections).map(item => ({ value: item.provider, label: item.label }))} onChange={value => { if (!testing && (value === 'openai' || value === 'gemini')) { form.setData('ai_provider', value); setTestError(''); } }} connection={connection} portalContainer={dialogRef.current} testing={testing} retrySeconds={retrySeconds} error={testError} testDisabled={!operationReady || form.data.ai_provider !== settings.ai_provider} onTest={testConnection} onClose={() => dialogRef.current?.close()} routingBusy={routingBusy} hint="Test makes a small, budgeted generation request and verifies mandatory moderation. It does not create or publish a report. Select a provider here, then Save settings before assigning its workspace credentials.">{connectionOpen && (form.data.ai_provider === settings.ai_provider ? <WorkspaceConnectionPicker operations={[{value: 'trend_draft', label: 'Career Trends'}]} onOperationState={onOperationState} portalContainer={dialogRef.current} disabled={testing} onBusy={setRoutingBusy} onHealthChanged={() => { setTested({}); router.reload({only:['connections']}); }} onSaved={() => { setTested({}); router.reload({only:['connections']}); }}/> : <p className="pm-admin-hint">Save the provider selection first to manage its credentials.</p>)}</ConnectionDialogContent>
            </>}
            {dialog === 'draft' && <button type="button" className="pm-admin-button pm-admin-button-primary" onClick={() => dialogRef.current?.close()}>Close</button>}
        </dialog>
    </AdminLayout>;
}
