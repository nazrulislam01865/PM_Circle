import { applicationUrl } from '@/lib/application-url';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';
import { EditorialCoverSettings } from '@/components/admin/ai/EditorialCoverSettings';
import { Actions, ConnectionPanel, Field, Panel, SettingsDisclosure, type Connection } from '@/components/admin/ai/SettingsShared';
import { TrendDraftWorkspace } from '@/components/admin/career-trends/TrendDraftWorkspace';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { X } from 'lucide-react';
import { useRef, useEffect, useState, type ReactNode } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { AdminCreatableMultiChoice } from '@/components/admin/AdminCreatableMultiChoice';
import { EditorialImageConnectionPicker } from '@/components/admin/ai/EditorialImageConnectionPicker';
import { publishingPreview } from '@/components/admin/career-trends/schedule';

type Provider = string;
type TrendConnection = Omit<Connection, 'configured'> & { provider: Provider; label: string };
const sectionGuidance = [
    ['template_title', 'Headline (8–16 words)'],
    ['template_summary', 'Summary (25–45 words)'],
    ['template_image', 'Cover image brief & alt text'],
    ['template_metadata', 'Metadata'],
    ['template_opening', 'Opening'],
    ['template_key_findings', 'Key findings'],
    ['template_why_it_matters', 'Why it matters'],
    ['template_local_relevance', 'Local relevance (conditional)'],
    ['template_next_steps', 'What to watch / practical next steps (optional)'],
    ['template_sources', 'Sources & links'],
] as const;
type SectionGuidanceKey = typeof sectionGuidance[number][0];
type Settings = Record<SectionGuidanceKey, string> & {
    ai_provider: Provider;
    cover_enabled: boolean; cover_prompt: string; automation_enabled: boolean; keywords: string; excluded_topics: string; template_title: string; template_tone: string; template_summary: string; template_body: string;
    cover_size: string; evergreen_override: boolean; articles_per_day: string;
    frequency: string; publish_day: string; publish_time: string; timezone: string;
    lead_hours: string; publishing_mode: string; topics: string[]; target_levels: string[];
    market: string; primary_category: string; article_type: string; article_length: string; title_pattern: string; sections: string[];
    source_policy: string; lookback_days: string; minimum_sources: string;
    research_max_tool_calls:string; research_daily_limit:string; automatic_research:boolean; research_retry:boolean; quality_enabled:boolean; unique_titles:boolean; max_sources:string; history_days:string; quality_minimum:string; research_attempts:string; preferred_domains:string; excluded_domains:string; quality_instructions:string;
    include_source_links: boolean; include_source_dates: boolean; insufficient_sources: string;
};
type Option = { value: string; label: string };
type Props = { researchConfigured:boolean; tab?: string; coverModel: string; coverConnection: string; settings: Settings; options: Record<string, Option[]>; connections: Record<Provider, TrendConnection> };
type SelectKey = Exclude<keyof Settings, SectionGuidanceKey | 'cover_size' | 'evergreen_override' | 'ai_provider' | 'topics' | 'target_levels' | 'sections' | 'include_source_links' | 'include_source_dates' | 'title_pattern' | 'automation_enabled' | 'keywords' | 'excluded_topics' | 'template_title' | 'template_tone' | 'template_summary' | 'template_body' | 'cover_enabled' | 'cover_prompt' | 'automatic_research' | 'research_retry' | 'quality_enabled' | 'unique_titles' | 'preferred_domains' | 'excluded_domains' | 'quality_instructions' | 'research_max_tool_calls' | 'research_daily_limit'>;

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

function PublishingCards({settings}: {settings: Settings}) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!settings.automation_enabled) return;
        const timer = window.setInterval(() => { if (document.visibilityState === 'visible') setNow(Date.now()); }, 1000);
        return () => window.clearInterval(timer);
    }, [settings.automation_enabled]);
    const schedule = publishingPreview(settings, new Date(now));
    const seconds = Math.max(0, Math.ceil((schedule.draftAt - now) / 1000));
    const countdown = [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
    return <section className="pm-admin-panel pm-dc-stack" aria-label="Publishing preview">
        <div className="pm-dc-overview">
            <div><small>Next full draft window</small><strong className="pm-dc-clock">{settings.automation_enabled ? countdown : 'Automation off'}</strong><small>{settings.automation_enabled ? schedule.draft : '—'}</small></div>
            <div><small>Planned publication</small><strong>{settings.automation_enabled ? schedule.publish : '—'}</strong><small>{settings.timezone}</small></div>
            <div><small>Publishing mode</small><strong>{settings.publishing_mode === 'automatic' ? 'Validated auto-publication' : 'Editor approval'}</strong><small>{settings.frequency === 'daily' ? 'Every day' : 'Weekly'} · {settings.lead_hours}h lead time</small></div>
        </div>
    </section>;
}

export default function CareerTrendSettings({ settings, options, connections, coverModel, coverConnection, tab = 'schedule', researchConfigured }: Props) {
    const form = useForm<Settings>(settings);
    // Routing is saved independently. Do not let the editorial form revert a newly selected provider.
    useEffect(() => { form.setData('ai_provider', settings.ai_provider); }, [settings.ai_provider]);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const schedule = publishingPreview(form.data);
    const errorFor = (key: keyof Settings) => form.errors[key] ?? Object.entries(form.errors).find(([name]) => name.startsWith(`${key}.`))?.[1];
    const choice = (key: SelectKey, label: string) => <AdminChoice id={`career-trends-${key}`} label={label} value={form.data[key]}
        options={key === 'publish_time' ? (timeOptions.some(item => item.value === form.data.publish_time) ? timeOptions : [...timeOptions, { value: form.data.publish_time, label: form.data.publish_time }]) : options[key]}
        onChange={value => { if (key === 'article_type') { form.setData(data => ({...data, article_type: value, lookback_days: value === 'News Update' ? '3' : value === 'Research Insight' ? '365' : '30', evergreen_override: value === 'Research Insight' && data.evergreen_override})); } else form.setData(key, value); }} error={errorFor(key)} required/>;
    const instruction = (key: SectionGuidanceKey | 'keywords' | 'excluded_topics' | 'template_title' | 'template_tone' | 'template_summary' | 'template_body' | 'preferred_domains' | 'excluded_domains' | 'quality_instructions', label: string, maxLength = 1000, rows = 2) => <Field id={`career-trends-${key}`} label={label} error={errorFor(key)}><textarea id={`career-trends-${key}`} rows={rows} maxLength={maxLength} value={form.data[key]} aria-invalid={!!errorFor(key)} onChange={event => form.setData(key, event.target.value)}/></Field>;
    const multi = (key: 'topics' | 'target_levels', label: string) => <AdminCreatableMultiChoice id={`career-trends-${key}`} label={label} options={options[key]}
        value={form.data[key]} onChange={value => form.setData(key, value)} maxSelections={500} error={errorFor(key)}/>;
    const researchFields = ['preferred_domains','excluded_domains','research_max_tool_calls','research_daily_limit','research_attempts','include_source_links','include_source_dates','insufficient_sources','max_sources'] as const;
    const connection = connections[settings.ai_provider];
    const actions = <div className="pm-trend-setup-savebar">
        {form.recentlySuccessful && <span role="status" className="pm-trend-save-status">Settings saved successfully.</span>}
        {form.hasErrors && <span role="alert" className="pm-admin-error">Settings contain errors. Check the affected tabs.</span>}
        <Actions form="career-trends-settings" processing={form.processing}>
            <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => dialogRef.current?.showModal()}>Preview draft</button>
        </Actions>
    </div>;

    return <AdminLayout title="Career Trends setup" subtitle="Configure how AI generates and publishes approved reports." active="/admin/ai/career-trends" selectedTrendSection="setup">
        <Head title="Career Trends | PMwaypoint"/>
        <div className="pm-dc-main pm-dc-setup pm-trend-setup">
        <nav className="pm-dc-tabs" aria-label="Career Trends setup">{[['schedule','Schedule'],['content','Topics & content'],['ai','AI & images'],['history','Run history']].map(([key,label]) => <Link key={key} href={applicationUrl(`/admin/ai/career-trends?section=setup&tab=${key}`)} preserveState preserveScroll only={['tab']} aria-current={tab === key ? 'page' : undefined} className={tab === key ? 'is-active' : ''}><AdminTabLabel icon={key}>{label}</AdminTabLabel></Link>)}</nav>
        {tab === 'history' ? <TrendDraftWorkspace key="history" history minimum={Number(settings.minimum_sources)} coverEnabled={settings.cover_enabled} timezone={settings.timezone}/> :
        <form id="career-trends-settings" className="pm-career-settings" onSubmit={event => { event.preventDefault(); form.put(applicationUrl('/admin/ai/career-trends'), { preserveScroll: true, onSuccess: () => form.setDefaults(form.data) }); }}>
            {form.hasErrors && <p role="alert" className="pm-admin-notice pm-admin-notice-error">Please correct the settings and try again. {Object.values(form.errors).join(' · ')}</p>}
            {tab === 'schedule' && <div className="pm-dc-stack">
                <PublishingCards settings={form.data}/>
                <SettingsPanel title="Schedule & approval">
                    <div className="pm-admin-field-grid">
                        <AdminChoice id="career-trends-automation" label="Automation" value={String(form.data.automation_enabled)} options={[{value:'false',label:'Disabled'},{value:'true',label:'Enabled'}]} onChange={value => form.setData('automation_enabled', value === 'true')} error={errorFor('automation_enabled')}/>
                        {choice('frequency', 'Frequency')}{form.data.frequency === 'daily' && choice('articles_per_day', 'Maximum articles per day')}{form.data.frequency === 'weekly' && choice('publish_day', 'Publish day')}{choice('publish_time', 'Publish time')}
                        {choice('timezone', 'Time zone')}{choice('lead_hours', 'Draft lead time')}{choice('publishing_mode', 'Publishing mode')}
                    </div>
                    {form.data.publishing_mode === 'automatic' && <p className="pm-admin-hint">Only unchanged, validated scheduled articles using editor-verified sources and passing quality checks can be auto-published. Web-researched articles remain available for review.</p>}
                </SettingsPanel>
            </div>}
            {tab === 'content' && <div className="pm-dc-stack pm-trend-content-compact">
                <SettingsPanel title="Topics & audience">
                    {instruction('keywords', 'Keywords (optional)', 1000, 2)}
                    <p className="pm-admin-hint">Comma-separated keywords stay active for every run.</p>
                    {instruction('excluded_topics','Excluded topics (optional)',1000,2)}{multi('topics', 'Topics')}{multi('target_levels', 'Target levels')}
                    {choice('market', 'Market')}
                </SettingsPanel>
                <SettingsPanel title="Generation template">
                    <div className="pm-admin-field-grid">{choice('primary_category','Primary category')}{choice('article_type','Article type')}{choice('article_length','Article length')}</div>
                    <p className="pm-admin-hint">Required metadata: one primary category, original event date, geography, 3–5 tags and reading time calculated at 130 words/minute. News: 72 hours; trend analysis: 30 days; research insights: up to 12 months. Set source freshness in Research & source policy to match the article type.</p>
                    <div className="pm-trend-content-columns">
                        <div className="pm-trend-content-stack">
                            <p className="pm-admin-hint">Headline: 8–16 words. Summary: 25–45 words. A specific, unique headline and source attribution are required.</p>
                            <fieldset className="pm-career-settings-sections"><legend>Sections</legend><div>{options.sections.map(option => ['opening','key_findings','why_it_matters','sources'].includes(option.value) ? <label key={option.value} className="pm-admin-check-row pm-career-settings-check"><input type="checkbox" checked disabled/><span>{option.label}</span></label> : <CheckField key={option.value} checked={form.data.sections.includes(option.value)} onChange={checked => form.setData('sections', checked ? [...form.data.sections, option.value] : form.data.sections.filter(value => value !== option.value))}>{option.label}</CheckField>)}{errorFor('sections') && <small role="alert" className="pm-admin-error">{errorFor('sections')}</small>}</div></fieldset>
                        </div>
                        <div className="pm-trend-content-stack">{instruction('template_tone', 'Writing tone')}{instruction('template_body', 'General article instructions', 2000)}</div>
                    </div>
                    <div className="pm-trend-section-guidance">
                        <h3>Section generation instructions</h3>
                        <p className="pm-admin-hint">Edit each section in the article display order. Required sections remain mandatory; optional sections follow the section switches above and available evidence.</p>
                        <div className="pm-admin-field-grid">{sectionGuidance.map(([key, label]) => <div key={key}>{instruction(key, label, 1000, 3)}</div>)}</div>
                    </div>
                </SettingsPanel>
                <SettingsPanel title="Research & source policy">
                    <CheckField checked={form.data.automatic_research} onChange={value=>form.setData('automatic_research',value)}>Automatically discover recent web sources</CheckField>
                    {form.data.automatic_research && <p className="pm-admin-hint" role="status">{form.data.ai_provider !== 'openai' ? 'Automatic research requires a compatible OpenAI connection.' : !researchConfigured ? 'Save settings and check your assigned AI connection.' : 'Uses your saved AI connection. No manual source selection required.'}</p>}
                    <div className="pm-admin-field-grid">{choice('lookback_days','Source freshness')}{choice('minimum_sources','Minimum sources')}</div>
                    {form.data.article_type === 'Research Insight' && <CheckField checked={form.data.evergreen_override} onChange={value => form.setData('evergreen_override', value)}>Allow clearly dated evergreen research older than the freshness window</CheckField>}
                    <SettingsDisclosure title="Advanced options" hasError={researchFields.some(key=>!!errorFor(key))}>
                        <div className="pm-admin-field-grid">{choice('max_sources','Maximum sources')}{choice('insufficient_sources','If evidence is insufficient')}</div>
                        <div className="pm-admin-field-grid">{instruction('preferred_domains','Allowed publisher domains (optional)',1500)}{instruction('excluded_domains','Excluded domains (optional)',1500)}</div>
                        <div className="pm-admin-field-grid">{([['research_max_tool_calls','Maximum tool calls per request','1'],['research_daily_limit','Daily research request limit','1']] as const).map(([key,label,step])=><Field key={key} id={`career-trends-${key}`} label={label} error={errorFor(key)}><input id={`career-trends-${key}`} type="number" min={step} step={step} value={form.data[key]} onChange={e=>form.setData(key,e.target.value)}/></Field>)}</div>
                        <p className="pm-admin-hint">Research uses your existing AI budget. Verify factual claims and source dates before approval.</p>
                        <CheckField checked={form.data.research_retry} onChange={value=>form.setData('research_retry',value)}>Automatically improve research and reports</CheckField>
                        {choice('research_attempts','Maximum automatic attempts per stage')}
                        <p className="pm-admin-hint">Source links and publication dates are mandatory for ready articles.</p>
                    </SettingsDisclosure>
                </SettingsPanel>
                <SettingsPanel title="Quality checks">
                    <div className="pm-trend-content-columns">
                        <div className="pm-trend-content-stack">{choice('history_days','Recent content lookback')}<CheckField checked={form.data.quality_enabled} onChange={value=>form.setData('quality_enabled',value)}>Enable AI self-assessment</CheckField>{choice('quality_minimum','Minimum passing score (out of 100)')}</div>
                        <div className="pm-trend-content-stack">{instruction('quality_instructions','Assessment instructions',1000,3)}<p className="pm-admin-hint">AI self-assessment is not independent fact verification.</p></div>
                    </div>
                </SettingsPanel>
            </div>}
            {tab === 'ai' && <div className="pm-dc-stack">
                <ConnectionPanel key={settings.ai_provider} inline feature="career-trends" trendProvider={settings.ai_provider} connection={{ ...connection, configured: false }}/>
                <EditorialImageConnectionPicker sharedWith="Daily Challenge" onSaved={() => router.reload({only:['coverModel','coverConnection']})}/>
                <Panel title="Generation settings">
                    <SettingsDisclosure title="Cover image" hasError={!!(errorFor('cover_prompt') || errorFor('cover_enabled') || errorFor('cover_size'))}>
                        <p className="pm-admin-hint">Trend covers must be 16:10. This resolution applies only to Trends & News; the shared image model and Daily Challenge settings are unchanged. If a cover cannot be generated, publication can proceed without it.</p><EditorialCoverSettings compact id="trend" enabled={form.data.cover_enabled} prompt={form.data.cover_prompt} model={coverModel} connection={coverConnection} onEnabled={value => form.setData('cover_enabled', value)} onPrompt={value => form.setData('cover_prompt', value)} error={errorFor('cover_prompt')} enabledError={errorFor('cover_enabled')}/>
                        {form.data.cover_enabled && <Field id="trend-cover-size" label="Trend cover resolution (16:10)" error={errorFor('cover_size')}><input id="trend-cover-size" value={form.data.cover_size} onChange={event => form.setData('cover_size', event.target.value)} placeholder="1280x800" maxLength={9}/></Field>}
                    </SettingsDisclosure>
                </Panel>
            </div>}
            {actions}
        </form>}
        </div>
        <dialog ref={dialogRef} className="pm-career-settings-dialog pm-ai-connection-dialog" aria-labelledby="career-dialog-title">
            <div className="pm-career-settings-dialog-head"><h2 id="career-dialog-title">Preview draft</h2><button type="button" className="pm-admin-button" aria-label="Close dialog" onClick={() => dialogRef.current?.close()}><X size={18}/></button></div>
            <p className="pm-admin-hint">Template preview only. No AI request is made. Scheduled drafts use the saved research and publishing policy. Automatic release additionally requires editor-verified sources and a passing quality assessment.</p><h3>{form.data.unique_titles?'Unique evidence-based headline':form.data.title_pattern.replaceAll('{week_start}', schedule.weekStart).replaceAll('{publication_date}', schedule.publicationDate)}</h3><p>Proposed publication: {schedule.publish} ({form.data.timezone})</p><p>Keywords: {form.data.keywords || 'None'}</p><p><strong>Title instructions: </strong>{form.data.template_title}</p><p>{form.data.template_summary}</p><p>{form.data.template_body}</p><ul>{options.sections.filter(option => form.data.sections.includes(option.value)).map(option => <li key={option.value}>{option.label}</li>)}</ul><dl>{sectionGuidance.map(([key,label]) => <div key={key}><dt><strong>{label}</strong></dt><dd>{form.data[key]}</dd></div>)}</dl>
            <button type="button" className="pm-admin-button pm-admin-button-primary" onClick={() => dialogRef.current?.close()}>Close</button>
        </dialog>
    </AdminLayout>;
}
