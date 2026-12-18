import { applicationUrl } from '@/lib/application-url';
import { Link, useForm, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { InsightsShell } from '@/components/admin/insights/InsightsShell';
import { HomepageImageUploader, RepeatableItems } from '@/components/admin/HomepageFields';

type EditableRow = Record<string, string | string[] | null>;
type Presentation = { articleTitle: string; articleLead: string; articleCategoryLabel: string; readMinutes: number; thumbnail: string; hero: string; attribution: string; intro: string; sources: EditableRow[] };
type Report = { id?: number; revision: number; slug: string; title: string; summary: string; category: string; status: string; listed: boolean; body_markdown: string; presentation: Partial<Presentation>; sections: EditableRow[] };
type Props = { report: Report | null; verifiedSources: { title: string; url: string }[]; aiGenerated: boolean; sample: boolean };
const presentationDefaults: Presentation = { articleTitle: '', articleLead: '', articleCategoryLabel: '', readMinutes: 1, thumbnail: '', hero: '', attribution: '', intro: '', sources: [] };
const empty: Report = { revision: 0, slug: '', title: '', summary: '', category: '', status: 'draft', listed: true, body_markdown: '', presentation: presentationDefaults, sections: [] };
const toolbar: { label: string; markup: string }[] = [
    { label: 'Heading', markup: '\n\n## Heading' }, { label: 'Bold', markup: '**emphasis**' },
    { label: 'List', markup: '\n\n- Item\n- Item' }, { label: 'Table', markup: '\n\n| Measure | Value |\n| --- | --- |\n|  |  |' },
    { label: 'Quote', markup: '\n\n> Attributed quotation' }, { label: 'Callout', markup: '\n\n> **Note:** ' },
];
const sectionFields = [
    { key: 'title', label: 'Heading' }, { key: 'text', label: 'Paragraph', kind: 'textarea' as const },
    { key: 'bullets', label: 'Bullet points (one per line)', kind: 'textarea' as const },
    { key: 'image', label: 'Image', kind: 'image' as const, imageVariant: 'portrait' as const, imageKind: 'trendHero' as const },
    { key: 'chart', label: 'Chart', kind: 'image' as const, imageVariant: 'portrait' as const, imageKind: 'trendChart' as const },
    { key: 'imageAlt', label: 'Image / chart alternative text' },
];

function Editor({ report, verifiedSources, aiGenerated, sample }: Props) {
    const initial = report ?? empty;
    const presentation = { ...presentationDefaults, ...initial.presentation };
    for (const key of Object.keys(presentationDefaults) as (keyof Presentation)[]) if (presentation[key] == null) Object.assign(presentation, { [key]: presentationDefaults[key] });
    const form = useForm({ ...initial, presentation, sections: initial.sections.map(row => ({ ...row, bullets: Array.isArray(row.bullets) ? row.bullets.join('\n') : row.bullets ?? '' })) as EditableRow[] });
    const errors = form.errors as Record<string, string>;
    const [uploads, setUploads] = useState(0);
    const bodyRef = useRef<HTMLTextAreaElement>(null);
    const setPresentation = <K extends keyof Presentation>(key: K, value: Presentation[K]) => form.setData(previous => ({ ...previous, presentation: { ...previous.presentation, [key]: value } }));
    const insert = (markup: string) => {
        const element = bodyRef.current;
        const at = element?.selectionStart ?? form.data.body_markdown.length;
        const next = form.data.body_markdown.slice(0, at) + markup + form.data.body_markdown.slice(element?.selectionEnd ?? at);
        form.setData('body_markdown', next);
        requestAnimationFrame(() => { element?.focus(); element?.setSelectionRange(at + markup.length, at + markup.length); });
    };
    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (uploads > 0 || form.processing) return;
        form.transform(data => ({ ...data, sections: data.sections.map(row => ({ ...row, bullets: typeof row.bullets === 'string' ? row.bullets.split(/\r?\n/).map(item => item.trim()).filter(Boolean) : row.bullets ?? [] })) }));
        const options = { preserveScroll: true };
        if (report?.id) form.put(applicationUrl(`/admin/insight-reports/${report.id}`), options);
        else form.post(applicationUrl('/admin/insight-reports'), options);
    }
    return <form onSubmit={submit} className="pm-insights-editor-form">
        <div className="pm-insights-editor-main">
            <section className="pm-insights-card"><h2>Article details</h2>
                <label className="pm-insights-config-field" htmlFor="insights-headline">Headline<input id="insights-headline" value={form.data.title} maxLength={180} onChange={event => form.setData('title', event.target.value)}/>{errors.title && <small role="alert" className="pm-admin-error">{errors.title}</small>}</label>
                <label className="pm-insights-config-field" htmlFor="insights-summary">Summary<textarea id="insights-summary" value={form.data.summary} maxLength={2000} onChange={event => form.setData('summary', event.target.value)}/>{errors.summary && <small role="alert" className="pm-admin-error">{errors.summary}</small>}</label>
                <div className="pm-insights-field-grid"><div className="pm-insights-config-field"><label htmlFor="insights-access">Access</label><select id="insights-access" disabled><option>Public</option><option>Premium</option></select><small>The article record has no access tier field.</small></div><label className="pm-insights-config-field" htmlFor="insights-topic">Topic<input id="insights-topic" value={form.data.category} maxLength={80} onChange={event => form.setData('category', event.target.value)}/>{errors.category && <small role="alert" className="pm-admin-error">{errors.category}</small>}</label></div>
                {!report?.id && <label className="pm-insights-config-field" htmlFor="insights-slug">URL slug<input id="insights-slug" value={form.data.slug} onChange={event => form.setData('slug', event.target.value)} placeholder="article-url-slug"/>{errors.slug && <small role="alert" className="pm-admin-error">{errors.slug}</small>}</label>}
                <h3>Article body</h3><div className="pm-insights-editor-toolbar" role="toolbar" aria-label="Article body formatting">{toolbar.map(item => <button type="button" key={item.label} onClick={() => insert(item.markup)}>{item.label}</button>)}</div>
                <label className="pm-insights-config-field" htmlFor="insights-body"><span className="sr-only">Article body (Markdown)</span><textarea id="insights-body" ref={bodyRef} className="pm-insights-body-editor" value={form.data.body_markdown} onChange={event => form.setData('body_markdown', event.target.value)} placeholder="Write the article body…"/>{errors.body_markdown && <small role="alert" className="pm-admin-error">{errors.body_markdown}</small>}</label>
                <div className="pm-insights-editor-actions"><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={form.processing || uploads > 0}>{form.processing ? 'Saving…' : 'Save new revision'}</button><button type="button" className="pm-admin-button" disabled title="No section regeneration endpoint exists for manual articles">Regenerate section</button><button type="button" className="pm-admin-button" disabled title="No manual-article review submission workflow exists">Submit for review</button></div>
            </section>
            <section className="pm-insights-card"><h2>Cover &amp; media</h2><div className="pm-insights-editor-media"><div className="pm-insights-config-field"><label>Cover image</label><HomepageImageUploader imageKind="trendHero" value={form.data.presentation.hero} onChange={value => setPresentation('hero', value)} onBusyChange={busy => setUploads(count => Math.max(0, count + (busy ? 1 : -1)))} variant="portrait"/>{errors['presentation.hero'] && <small role="alert" className="pm-admin-error">{errors['presentation.hero']}</small>}</div><div className="pm-insights-config-field"><label>Listing thumbnail</label><HomepageImageUploader imageKind="trendThumbnail" value={form.data.presentation.thumbnail} onChange={value => setPresentation('thumbnail', value)} onBusyChange={busy => setUploads(count => Math.max(0, count + (busy ? 1 : -1)))} variant="portrait"/></div></div><p>Manual cover upload uses the existing media workflow. AI cover regeneration is available only for generated drafts in the review workflow.</p><button type="button" className="pm-admin-button" disabled>Regenerate cover</button></section>
            <section className="pm-insights-card"><details><summary>Article presentation &amp; sources</summary><div className="pm-insights-advanced-fields pm-insights-field-grid">{([['articleTitle', 'Detail title'], ['articleLead', 'Detail description'], ['articleCategoryLabel', 'Detail topic label'], ['attribution', 'Attribution'], ['intro', 'Introduction']] as const).map(([key, label]) => <label className="pm-insights-config-field" key={key}>{label}<textarea value={form.data.presentation[key]} onChange={event => setPresentation(key, event.target.value)}/></label>)}<label className="pm-insights-config-field">Reading time (minutes)<input type="number" min={1} max={120} value={form.data.presentation.readMinutes} onChange={event => setPresentation('readMinutes', Number(event.target.value))}/></label></div>{verifiedSources.length ? <div><h3>Verified AI sources</h3>{verifiedSources.map(source => <p key={source.url}>{source.title} — <a href={source.url} target="_blank" rel="noreferrer">{source.url}</a></p>)}</div> : <RepeatableItems title="Sources" path="presentation.sources" rows={form.data.presentation.sources} fields={[{ key: 'title', label: 'Publisher' }, { key: 'url', label: 'HTTPS source URL' }, { key: 'reportTitle', label: 'Source report title' }, { key: 'description', label: 'Description', kind: 'textarea' }]} max={20} errors={errors} onChange={rows => setPresentation('sources', rows as EditableRow[])} emptyMessage="No source links added."/>}<RepeatableItems title="Article sections" path="sections" rows={form.data.sections} fields={sectionFields} max={30} layout="stacked" errors={errors} onChange={rows => form.setData('sections', rows as EditableRow[])} onUploadBusy={busy => setUploads(count => Math.max(0, count + (busy ? 1 : -1)))} emptyMessage="Add an article section or use the Markdown body above."/></details></section>
        </div>
        <aside className="pm-insights-editor-context"><section className="pm-insights-card"><h2>Evidence &amp; verification</h2><p>{verifiedSources.length ? `${verifiedSources.length} verified source${verifiedSources.length === 1 ? '' : 's'} linked to this article.` : 'No verified evidence ledger is linked to this manual article.'}</p><button type="button" className="pm-admin-button" disabled={!verifiedSources.length} onClick={() => document.getElementById('insights-evidence-list')?.scrollIntoView()}>View evidence ledger</button><div id="insights-evidence-list">{verifiedSources.map(source => <p key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></p>)}</div></section>
            <section className="pm-insights-card"><h2>Editorial approval</h2><p>Current status: {form.data.status}</p><label className="pm-insights-choice"><input type="checkbox" disabled/>Source links verified</label><label className="pm-insights-choice"><input type="checkbox" disabled/>Headline and takeaway checked</label><label className="pm-insights-choice"><input type="checkbox" disabled/>AI disclosure checked</label><label className="pm-insights-config-field">Review note<textarea disabled placeholder="Reason or review note"/></label><div className="pm-insights-editor-actions"><button type="button" disabled>Approve version</button><button type="button" disabled>Return</button><button type="button" disabled>Reject</button></div><p>Editorial approval actions are available for generated drafts in the review queue.</p></section>
            <section className="pm-insights-card"><h2>Release controls</h2><label className="pm-insights-config-field">Publication status<select value={form.data.status} onChange={event => form.setData('status', event.target.value)}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label><label className="pm-insights-choice"><input type="checkbox" checked={form.data.listed} onChange={event => form.setData('listed', event.target.checked)}/>Show in Insights listing</label><p>Publication is validated and authorised by the existing article save endpoint. Scheduled release and withdrawal are not supported for manual articles.</p><div className="pm-insights-editor-actions"><button type="button" disabled>Schedule</button><button type="button" disabled>Withdraw</button></div></section>
        </aside>
        {Object.keys(errors).length > 0 && <div className="pm-admin-error" role="alert">{Object.entries(errors).map(([key, value]) => <p key={key}>{value}</p>)}</div>}
        <div className="pm-insights-config-actions"><Link className="pm-admin-button" href={applicationUrl('/admin/insight-reports')} onClick={event => { if (form.processing || uploads > 0 || (form.isDirty && !window.confirm('Discard unsaved changes?'))) event.preventDefault(); }}>Cancel</Link><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={form.processing || uploads > 0}>{form.processing ? 'Saving…' : 'Save article'}</button></div>
        {form.recentlySuccessful && <p role="status">Article saved.</p>}
    </form>;
}

export default function TrendReportEditor(props: Props) {
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    return <AdminLayout title={props.report ? 'Article editor' : 'Create insight'} active="/admin/insight-reports" selectedTrendSection={props.report ? 'articles' : 'create'} insightsMode><InsightsShell active={props.report ? 'articles' : 'create'} title={props.report ? 'Article editor' : 'Manual writing'} subtitle={props.report ? `Version ${props.report.revision} · ${props.report.category}` : 'Write a new article in the existing manual publication workflow.'}>{flash?.status && <p role="status" className="pm-admin-hint">{flash.status}</p>}<Editor key={`${props.report?.id ?? 'new'}:${props.report?.revision ?? 0}`} {...props}/></InsightsShell></AdminLayout>;
}
