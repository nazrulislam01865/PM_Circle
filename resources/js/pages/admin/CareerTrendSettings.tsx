import { applicationUrl } from '@/lib/application-url';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';
import { ConnectionPanel, Field, SettingsDisclosure, CheckField, type Connection } from '@/components/admin/ai/SettingsShared';
import { SourceReadiness } from '@/components/admin/career-trends/SourceReadiness';
import { insightReviewListPath } from '@/components/admin/career-trends/reviewState';
import { TrendDraftWorkspace, queueInsightDraft } from '@/components/admin/career-trends/TrendDraftWorkspace';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { FlaskConical, Save } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { EditorialImageConnectionPicker } from '@/components/admin/ai/EditorialImageConnectionPicker';
import { publishingPreview, resizePublicationTimes, scheduleValidation } from '@/components/admin/career-trends/schedule';
import { settingsMatch } from '@/components/admin/career-trends/settingsState';
import { InsightsShell, InsightsStatus } from '@/components/admin/insights/InsightsShell';

type Provider = string;
type TrendConnection = Omit<Connection, 'configured'> & { provider: Provider; label: string };
const CONFIG_TEXT_MAX_LENGTH = 10000;
const sectionGuidance = [
    ['template_title', 'Headline (8–16 words)'],
    ['template_summary', 'Summary (25–45 words)'],
    ['template_image', 'Cover image brief & alt text'],
    ['template_metadata', 'Metadata'],
    ['template_article_body', 'Article Body / Editorial Content'],
    ['template_key_takeaway', 'AI Key Takeaway (optional)'],
    ['template_sources', 'Sources & links'],
] as const;
type SectionGuidanceKey = typeof sectionGuidance[number][0];
type Settings = Record<SectionGuidanceKey, string> & {
    custom_schedule?: boolean;
    ai_provider: Provider; preferred_tags: string; rss_enabled: boolean; rss_urls: string; crawl_frequency: string;
    cover_enabled: boolean; cover_prompt: string; automation_enabled: boolean; keywords: string; excluded_topics: string; template_title: string; template_tone: string; template_summary: string; template_body: string;
    evergreen_override: boolean; articles_per_day: string;
    frequency: string; publish_day: string; publish_time: string; timezone: string; generation_mode: string; publish_days: string[]; publish_times: string[]; prototype_template: boolean;
    lead_hours: string; publishing_mode: string; topics: string[]; topic_cooldown:number; similarity_threshold:number; beginner:number; intermediate:number; advanced:number; report_guidance:string;
    market: string; article_type: string; article_length: string; title_pattern: string; sections: string[];
    source_policy: string; lookback_days: string; minimum_sources: string;
    research_max_tool_calls:string; research_daily_limit:string; automatic_research:boolean; research_retry:boolean; quality_enabled:boolean; unique_titles:boolean; max_sources:string; history_days:string; quality_minimum:string; research_attempts:string; preferred_domains:string; quality_instructions:string;
    include_source_links: boolean; include_source_dates: boolean; insufficient_sources: string;
};
type Option = { value: string; label: string };
type Props = { researchConfigured:boolean; tab?: string; coverModel: string; coverConnection: string; settings: Settings; options: Record<string, Option[]>; connections: Record<Provider, TrendConnection> };
type StringSettingKey = { [K in keyof Settings]-?: Settings[K] extends string ? K : never }[keyof Settings];
type SelectKey = Exclude<StringSettingKey, SectionGuidanceKey | 'rss_enabled' | 'rss_urls' | 'prototype_template' | 'publish_days' | 'publish_times' | 'preferred_tags' | 'evergreen_override' | 'ai_provider' | 'topics' | 'sections' | 'include_source_links' | 'include_source_dates' | 'title_pattern' | 'automation_enabled' | 'keywords' | 'excluded_topics' | 'template_title' | 'template_tone' | 'template_summary' | 'template_body' | 'cover_enabled' | 'cover_prompt' | 'automatic_research' | 'research_retry' | 'quality_enabled' | 'unique_titles' | 'preferred_domains' | 'research_max_tool_calls' | 'research_daily_limit' | 'report_guidance' | 'quality_instructions'>;

function SettingsPanel({ title, children }: { title: string; children: ReactNode }) {
    return <section className="pm-admin-panel pm-career-settings-panel"><h2>{title}</h2>{children}</section>;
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
    const countdown = `${Math.floor(seconds / 86400) ? `${Math.floor(seconds / 86400)}d ` : ''}${[Math.floor(seconds % 86400 / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':')}`;
    return <section className="pm-admin-panel pm-dc-stack" aria-label="Publishing preview">
        <div className="pm-dc-overview">
            <div><small>Next full draft window</small><strong className="pm-dc-clock">{settings.automation_enabled ? countdown : 'Automation off'}</strong><small>{settings.automation_enabled ? schedule.draft : '—'}</small></div>
            <div><small>Planned publication</small><strong>{settings.automation_enabled ? schedule.publish : '—'}</strong><small>{settings.timezone}</small></div>
            <div><small>Publishing mode</small><strong>{settings.publishing_mode === 'automatic' ? 'Validated auto-publication' : 'Editor approval'}</strong><small>{settings.frequency === 'daily' ? 'Every day' : 'Weekly'} · {settings.lead_hours}h lead time</small></div>
        </div>
    </section>;
}

export default function CareerTrendSettings({ settings, options, connections, coverModel, coverConnection, tab = 'content', researchConfigured }: Props) {
    const form = useForm<Settings>({...settings,
        publish_times: settings.publish_times,
    });
    const [savedSettings, setSavedSettings] = useState(settings);
    const [contentTab, setContentTab] = useState<'topics'|'template'|'model'|'publishing'>('model');
    const mixTotal = form.data.beginner + form.data.intermediate + form.data.advanced;
    const dirty = !settingsMatch(form.data, savedSettings);
    const [testing,setTesting] = useState(false);
    const [testError,setTestError] = useState('');
    const testSlot=useRef<string|null>(null);
    // Routing is saved independently. Do not let the editorial form revert a newly selected provider.
    useEffect(() => { form.setData('ai_provider', settings.ai_provider); }, [settings.ai_provider]);
    const errorFor = (key: keyof Settings) => form.errors[key] ?? Object.entries(form.errors).find(([name]) => name.startsWith(`${key}.`))?.[1];
    const choice = (key: SelectKey, label: string) => <AdminChoice id={`career-trends-${key}`} label={label} value={form.data[key]}
        options={key === 'publish_time' ? (timeOptions.some(item => item.value === form.data.publish_time) ? timeOptions : [...timeOptions, { value: form.data.publish_time, label: form.data.publish_time }]) : options[key]}
        onChange={value => { if (key === 'article_type') { form.setData(data => ({...data, article_type: value, lookback_days: value === 'News Update' ? '3' : value === 'Research Insight' ? '365' : '30', evergreen_override: value === 'Research Insight' && data.evergreen_override})); } else if (key==='frequency'&&value==='weekly'&&form.data.generation_mode==='multiple'&&form.data.publish_times.length===1) {form.setData(data=>({...data,frequency:value,publish_times:resizePublicationTimes(data.publish_times,Number(data.articles_per_day))}));} else form.setData(key, value); }} error={errorFor(key)} required/>;
    const instruction = (key: SectionGuidanceKey | 'rss_urls' | 'preferred_tags' | 'keywords' | 'excluded_topics' | 'template_title' | 'template_tone' | 'template_summary' | 'template_body' | 'preferred_domains' | 'report_guidance', label: string, rows = 2) => <Field id={`career-trends-${key}`} label={label} error={errorFor(key)}><textarea id={`career-trends-${key}`} rows={rows} maxLength={key==='template_article_body'||key==='template_key_takeaway'?undefined:CONFIG_TEXT_MAX_LENGTH} value={form.data[key]??''} aria-invalid={!!errorFor(key)} onChange={event => form.setData(key, event.target.value)}/></Field>;
    const numeric = (key:'topic_cooldown'|'similarity_threshold'|'beginner'|'intermediate'|'advanced', label:string, min:number, max:number) => <Field id={`insight-${key}`} label={label} error={errorFor(key)}><input id={`insight-${key}`} type="number" min={min} max={max} step={1} value={form.data[key]} onChange={event=>form.setData(key,Number(event.target.value))}/></Field>;
    const connection = connections[settings.ai_provider];
    const legacyBatch = !settings.custom_schedule && settings.generation_mode==='multiple' && form.data.generation_mode==='multiple' && form.data.publish_times.length===1 && form.data.frequency==='daily';
    const scheduleError = legacyBatch ? '' : scheduleValidation(form.data);
    const validSchedule = !scheduleError;
    const testPrompt = async () => {
        if (testing || dirty) return;
        setTesting(true); setTestError('');
        try { await queueInsightDraft(testSlot); router.visit(applicationUrl(insightReviewListPath)); }
        catch(error){setTestError(error instanceof Error?error.message:'Test generation failed.');}
        finally{setTesting(false);}
    };
    const saveButton = <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={form.processing||testing||(tab==='ai'&&(!validSchedule||mixTotal!==100))}><Save size={16}/>{form.processing?'Saving…':tab==='content'?'Save Sources':'Save Configuration'}</button>;
    const cancelButton=<button type="button" className="pm-admin-button" disabled={form.processing||testing} onClick={()=>{const saved={...savedSettings,ai_provider:settings.ai_provider};form.setData(saved);form.setDefaults(saved);form.clearErrors();setTestError('');}}>Cancel</button>;
    const saveStatus = <>{form.recentlySuccessful && <span role="status" className="pm-trend-save-status">Settings saved successfully.</span>}{form.hasErrors && <span role="alert" className="pm-admin-error">Check the highlighted settings.</span>}</>;
    const actions = <div className="pm-trend-setup-savebar">{saveStatus}<div className="pm-career-settings-actions">{cancelButton}<button type="button" className="pm-admin-button" disabled={testing||form.processing||dirty} onClick={()=>void testPrompt()}><FlaskConical size={16}/>{testing?'Queuing…':'Test Prompt Generation'}</button>{saveButton}</div></div>;
    const dayButtons = <fieldset className="pm-career-settings-sections pm-insight-day-picker"><legend>Days of the week</legend><div className="pm-dc-actions pm-insight-weekdays">{options.publish_day.map(day=><button key={day.value} type="button" aria-pressed={form.data.publish_days.includes(day.value)} className={`pm-admin-button${form.data.publish_days.includes(day.value)?' pm-admin-button-primary':''}`} onClick={()=>form.setData('publish_days',form.data.publish_days.includes(day.value)?form.data.publish_days.filter(v=>v!==day.value):[...form.data.publish_days,day.value])}>{day.label.slice(0,3)}</button>)}</div>{(!form.data.publish_days.length||errorFor('publish_days'))&&<small className="pm-admin-error" role="alert">{errorFor('publish_days')??'Select at least one day.'}</small>}</fieldset>;
    const times = <div className="pm-admin-field-grid">{form.data.publish_times.map((time,index)=><Field key={index} id={`insight-time-${index}`} label={form.data.generation_mode==='single'?'Publication time':`Publication time ${index+1}`} error={errorFor('publish_times')}><input id={`insight-time-${index}`} type="time" required value={time} onChange={e=>form.setData('publish_times',form.data.publish_times.map((v,i)=>i===index?e.target.value:v))}/></Field>)}</div>;
    return <AdminLayout title="Insights setup" active="/admin/ai/insights" selectedTrendSection="setup" insightsMode>
        <Head title="Insights | PMwaypoint"/>
        <InsightsShell active="setup" title="Configuration" subtitle="Configure the supported research, writing, media, quality, and publishing controls." stage={tab === 'content' ? 2 : tab === 'ai' ? 3 : 8} context={<><div className="pm-insights-card"><h2>Setup overview</h2><p>Existing settings are saved through the server-side Insights configuration workflow.</p><InsightsStatus tone="warn">Partial prototype coverage</InsightsStatus></div><div className="pm-insights-card"><h2>Current state</h2><p>Provider credentials, permissions, and production activation remain controlled by the existing AI workspace.</p><Link className="pm-admin-button" href={applicationUrl('/admin/ai/insights?section=setup&tab=history')}>View run history</Link></div></>}>
        <div className="pm-dc-main pm-dc-setup pm-trend-setup">
        <nav className="pm-dc-tabs" aria-label="Insights setup">{[['content','Data sources & ingestion'],['ai','AI prompt & model'],['history','Run history']].map(([key,label]) => <Link key={key} href={applicationUrl(`/admin/ai/insights?section=setup&tab=${key}`)} preserveScroll preserveState={false} only={['tab']} onClick={event=>{if(key===tab||form.processing||testing||(dirty&&!window.confirm('Discard unsaved settings and switch tabs?')))event.preventDefault();}} aria-current={tab === key ? 'page' : undefined} className={tab === key ? 'is-active' : ''}><AdminTabLabel icon={key}>{label}</AdminTabLabel></Link>)}</nav>
        {tab === 'history' ? <TrendDraftWorkspace key="history" history minimum={Number(settings.minimum_sources)} coverEnabled={settings.cover_enabled} timezone={settings.timezone}/> :
        <form id="career-trends-settings" className="pm-career-settings" onSubmit={event => { event.preventDefault(); form.transform(data=>{const {generation_mode,publish_days,publish_times,custom_schedule,...other}=data;return {...other,...(tab==='content'?{rss_enabled:Boolean(data.rss_urls?.trim())}:{topics:data.topics.map(topic=>topic.trim()).filter(Boolean)}),settings_section:tab,...(tab==='ai'&&!legacyBatch?{generation_mode,publish_days:publish_days.length?publish_days:['0'],publish_times}:{})};}); form.put(applicationUrl('/admin/ai/insights'), { preserveScroll: true, onSuccess: page=>{const saved=page.props.settings as Settings|undefined;if(saved){setSavedSettings(saved);form.setData(saved);form.setDefaults(saved);setTestError('');}} }); }}>
            {form.hasErrors && <p role="alert" className="pm-admin-notice pm-admin-notice-error">Please correct the settings and try again. {Object.values(form.errors).join(' · ')}</p>}
            {tab === 'content' && <div className="pm-dc-stack pm-trend-content-compact">
                <SettingsPanel title="Data Source & Crawler Configuration">
                    <p className="pm-admin-hint" role="status">Insights uses live web research when the assigned OpenAI connection supports it. {researchConfigured?'The saved AI research connection is configured.':'For other writers, eligible verified or configured-feed sources are required.'}</p>
                    {instruction('preferred_domains','Suggested sources (optional, publisher domains)',3)}
                    <p className="pm-admin-hint">Add publisher domains separated by commas or new lines (up to 10,000 characters). There is no fixed domain count limit. These are optional research leads; AI can discover and use any credible source worldwide. Leave empty for unrestricted discovery.</p>
                    {choice('crawl_frequency','Crawl frequency (RSS)')}
                    <SettingsDisclosure title="Optional RSS feed URLs" hasError={!!errorFor('rss_urls')}>{instruction('rss_urls','RSS / Atom feed URLs (one HTTPS URL per line)',3)}<p className="pm-admin-hint">Optional public feeds supplement global web research. Up to eight HTTPS feed URLs; leave empty to use web research alone.</p></SettingsDisclosure>
                </SettingsPanel>
                <SettingsDisclosure title="Advanced source safeguards" hasError={['lookback_days','minimum_sources','max_sources','research_max_tool_calls','research_daily_limit','research_attempts'].some(key=>!!errorFor(key as keyof Settings))}>
                    <div className="pm-admin-field-grid">{choice('lookback_days','Source freshness')}{choice('minimum_sources','Minimum verified sources')}{choice('max_sources','Maximum sources')}</div>
                    <SettingsDisclosure title="Research budget and retries" hasError={['research_max_tool_calls','research_daily_limit','research_attempts'].some(key=>!!errorFor(key as keyof Settings))}>
                        <div className="pm-admin-field-grid">{([['research_max_tool_calls','Maximum tool calls per request'],['research_daily_limit','Daily research request limit']] as const).map(([key,label])=><Field key={key} id={`career-trends-${key}`} label={label} error={errorFor(key)}><input id={`career-trends-${key}`} type="number" min="1" max={key==='research_max_tool_calls'?10:100} value={form.data[key]} onChange={e=>form.setData(key,e.target.value)}/></Field>)}</div>
                        <CheckField checked={form.data.research_retry} onChange={value=>form.setData('research_retry',value)}>Retry eligible research and reports</CheckField>{choice('research_attempts','Maximum attempts')}
                    </SettingsDisclosure>
                </SettingsDisclosure>
                <SourceReadiness savedFeedUrls={settings.rss_enabled?(settings.rss_urls??'').split(/\r?\n/).filter(Boolean):[]} disabled={dirty||form.processing} actions={<>{cancelButton}{saveButton}</>} status={saveStatus}/>
            </div>}
            {tab === 'ai' && <div className="pm-dc-stack pm-trend-content-compact">
                <div><h2>Topics &amp; content</h2><p className="pm-admin-hint">Choose what Insights researches, writes and illustrates.</p></div>
                <nav className="pm-dc-tabs pm-dc-subtabs" aria-label="Insights content settings">{([['model','AI model'],['topics','Topic rotation & keywords'],['template','Generation template'],['publishing','Publishing & scheduling']] as const).map(([key,label])=><button key={key} type="button" className={contentTab===key?'is-active':''} aria-pressed={contentTab===key} onClick={()=>setContentTab(key)} disabled={form.processing||testing}>{label}</button>)}</nav>
                {contentTab==='topics'&&<SettingsPanel title="Topic rotation & keywords">
                    {instruction('keywords','Keywords · optional, comma-separated',3)}
                    <p className="pm-admin-hint">Up to 200 distinct keywords.</p>
                    <Field id="insight-topics" label="Enabled topics · one per line" error={errorFor('topics')}><textarea id="insight-topics" rows={5} value={form.data.topics.join('\n')} onChange={event=>form.setData('topics',event.target.value.split(/\r?\n/))}/></Field>
                    <p className="pm-admin-hint">Up to 200 enabled topics, one per line.</p>
                    <div className="pm-admin-field-grid">{numeric('topic_cooldown','Topic cooldown (days)',0,30)}{numeric('similarity_threshold','Similarity review threshold (%)',50,100)}</div>
                    <p className="pm-admin-hint">Each new report reserves one eligible topic or keyword. Generation waits when all topics are in cooldown. Similar headlines and summaries are held for review.</p>
                    <h3>Difficulty mix (reading depth)</h3><div className="pm-dc-mix">{numeric('beginner','Beginner (%)',0,100)}{numeric('intermediate','Intermediate (%)',0,100)}{numeric('advanced','Advanced (%)',0,100)}</div>
                    <p className={mixTotal===100?'pm-admin-hint':'pm-admin-error'} aria-live="polite">Total: {mixTotal}%{mixTotal!==100?' · Must equal 100%.':''}</p>
                    {instruction('template_tone','Language and tone (English)',3)}
                    {instruction('report_guidance','Report guidance',4)}
                    {instruction('excluded_topics','Excluded topics',2)}
                    {instruction('template_body','System Prompt / Editorial Instruction',10)}
                    <h3>Taxonomy & Tagging Rules</h3>
                    {instruction('preferred_tags','Tags',2)}
                    <p className="pm-admin-hint">Prefer these tags when relevant to the verified evidence.</p>
                    <p className="pm-admin-hint">AI Badge: AI Generated (required disclosure) · Reading time: Automatically calculated</p>
                    <p className="pm-admin-hint">Live web research requires a compatible OpenAI Responses connection. Other writing providers use eligible verified or configured-feed evidence.</p>
                </SettingsPanel>}
                {contentTab==='template'&&<SettingsPanel title="Generation template">
                    <p className="pm-admin-hint">Configure the article as a unified editorial narrative. The AI may use natural headings when useful. Evidence and the 400–600-word article contract remain mandatory. Leave takeaway guidance blank to allow the AI to omit it.</p>
                    <div className="pm-dc-template-grid">{sectionGuidance.filter(([key])=>key!=='template_image').map(([key,label])=><div key={key}>{instruction(key,label,key==='template_article_body'?8:3)}</div>)}</div>
                    <h3>Image Prompting Rule</h3>
                    <Field id="trend-cover-prompt" label="Image instructions (optional)" error={errorFor('cover_prompt')}>
                        <textarea id="trend-cover-prompt" rows={3} maxLength={CONFIG_TEXT_MAX_LENGTH} value={form.data.cover_prompt} onChange={event=>form.setData('cover_prompt',event.target.value)} aria-invalid={!!errorFor('cover_prompt')||undefined} placeholder="Professional editorial illustration, realistic workplace, no text"/>
                    </Field>
                    {instruction('template_image','Cover image brief & alt text',3)}
                </SettingsPanel>}
                {contentTab==='model'&&<>
                <SettingsPanel title="AI Model Settings">
                    <ConnectionPanel key={settings.ai_provider} inline refreshHealth={false} feature="career-trends" trendProvider={settings.ai_provider} connection={{ ...connection, configured: false }}/>
                </SettingsPanel>
                <EditorialImageConnectionPicker sharedWith="Daily Challenge" onSaved={()=>router.reload({only:['coverModel','coverConnection']})}/>
                <SettingsPanel title="Insights cover settings">
                    <CheckField checked={form.data.cover_enabled} onChange={value=>form.setData('cover_enabled',value)}>Generate AI cover images</CheckField>
                    {errorFor('cover_enabled')&&<p role="alert" className="pm-admin-error">{errorFor('cover_enabled')}</p>}
                    {coverConnection!=='Configured'&&<p className="pm-admin-hint">Leave cover generation off until the image connection and pricing are configured.</p>}
                    <p className="pm-admin-hint">Image model: {coverModel}. Uses a separate paid image request with approved AI Workspace pricing and budgets. Scheduled publication waits for a ready cover when enabled. An editor can explicitly release without a cover after an image failure.</p>
                    <p className="pm-admin-hint">Insights and Daily Challenge use the dimensions saved in the image generation connection above. Image instructions and cover briefs are managed in Generation template.</p>
                </SettingsPanel>
                <SettingsDisclosure title="Advanced generation safeguards" hasError={['article_type','history_days','evergreen_override','quality_minimum','quality_enabled'].some(key=>!!errorFor(key as keyof Settings))}>
                    <div className="pm-admin-field-grid">{choice('article_type','Evidence / article type')}{choice('history_days','Originality lookback')}{choice('quality_minimum','Minimum quality score')}</div>
                    {form.data.article_type==='Research Insight'&&<CheckField checked={form.data.evergreen_override} onChange={value=>form.setData('evergreen_override',value)}>Allow clearly dated evergreen research</CheckField>}
                    <CheckField checked={form.data.quality_enabled} onChange={form.data.publishing_mode==='automatic'?undefined:value=>form.setData('quality_enabled',value)}>Enable AI self-assessment{form.data.publishing_mode==='automatic'?' (required for automatic publishing)':''}</CheckField>
                    <p className="pm-admin-hint">AI self-assessment is not independent fact verification.</p>
                </SettingsDisclosure>
                </>}
                {contentTab==='publishing'&&<>
                <SettingsPanel title="Publishing & Scheduling">
                    <fieldset className="pm-career-settings-sections pm-insight-publishing-policy"><legend>How should Insights be published?</legend>
                        <div className="pm-admin-field-grid">{([
                            ['approval','Editorial approval','Generate drafts automatically when scheduled. An editor must review and approve each report before publication.'],
                            ['automatic','Publish automatically','Publish eligible scheduled reports at their configured time after quality checks and verified-source checks. Reports needing review stay private.'],
                        ] as const).map(([value,label,description])=><label key={value} className={`pm-admin-check-row pm-insight-publishing-option${form.data.publishing_mode===value?' is-selected':''}`}><input type="radio" name="insight-publishing-mode" value={value} checked={form.data.publishing_mode===value} onChange={()=>form.setData(data=>({...data,publishing_mode:value,quality_enabled:value==='automatic'?true:data.quality_enabled}))}/><span><strong>{label}</strong><small>{description}</small></span></label>)}</div>
                        {errorFor('publishing_mode')&&<small className="pm-admin-error" role="alert">{errorFor('publishing_mode')}</small>}
                    </fieldset>
                    <p className="pm-admin-hint">Test reports always remain private until approved. Automatically discovered sources must be verified by an editor before they qualify for automatic publication.</p>
                    <h3>Automatic generation</h3>
                    <CheckField checked={form.data.automation_enabled} onChange={value=>form.setData('automation_enabled',value)}>Enable scheduled generation</CheckField>
                    {(form.data.automation_enabled||!validSchedule)&&<><div className="pm-admin-field-grid">
                        <AdminChoice id="insight-generation-mode" label="Generation mode" options={options.generation_mode} value={form.data.generation_mode} error={errorFor('generation_mode')} onChange={value=>form.setData(data=>({...data,generation_mode:value,publish_times:resizePublicationTimes(data.publish_times,value==='single'?1:Math.max(2,data.publish_times.length))}))}/>
                        {choice('frequency','Frequency')}
                        {form.data.generation_mode==='multiple'&&<AdminChoice id="insight-count" label="Articles per selected day" options={options.articles_per_day.filter(option=>option.value!=='1')} value={String(legacyBatch?settings.articles_per_day:form.data.publish_times.length)} onChange={value=>form.setData('publish_times',resizePublicationTimes(form.data.publish_times,Number(value)))}/>}
                    </div>
                    {form.data.frequency==='weekly'&&dayButtons}
                    {legacyBatch?<div className="pm-insight-subsection"><p className="pm-admin-hint">Your existing batch generates {settings.articles_per_day} articles for the same publication time ({settings.publish_time}). Keep it unchanged or set distinct times for the new schedule.</p><button type="button" className="pm-admin-button" onClick={()=>form.setData('publish_times',resizePublicationTimes(form.data.publish_times,Number(settings.articles_per_day)))}>Set individual times</button></div>:times}
                    {!validSchedule&&<p role="alert" className="pm-admin-error">{scheduleError}</p>}
                    <div className="pm-admin-field-grid">{choice('timezone','Time zone')}{choice('lead_hours','Prepare draft before publication')}</div>
                    <p className="pm-admin-hint">Lead time is how early AI starts preparing the report before its scheduled publication. For example, 24 hours before a 9:00 AM publication means preparation starts at 9:00 AM the previous day.</p>
                    <p className="pm-admin-hint">{legacyBatch?'The existing batch schedule is unchanged until you set individual times.':'One article is generated for each selected publication time. Drafts are prepared according to the lead time.'}</p></>}
                    {!form.data.automation_enabled&&<p className="pm-admin-hint">Automatic generation is off. You can still generate and review drafts manually.</p>}
                </SettingsPanel>
                {validSchedule&&<PublishingCards settings={form.data}/>}
                </>}
                {testError&&<p role="alert" className="pm-admin-error">{testError}</p>}
                <p className="pm-admin-hint">Save changes before testing. Test generation creates a private draft for review.</p>
            </div>}
            {tab==='ai'&&actions}
        </form>}
        </div>
        </InsightsShell>
    </AdminLayout>;
}
