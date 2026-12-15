import { useMemo, useRef, useState } from 'react';
import { useForm } from '@inertiajs/react';
import { ArrowDown, ArrowUp, CheckCircle2, ChevronLeft, ChevronRight, Download, Eye, FileText, Upload, X } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { useAdminAccess } from '@/lib/admin-access';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResumeDraftPreview, sampleResume } from '@/components/profile/ResumeDraftPreview';
import { ResumeTemplateCatalogThumbnail } from '@/components/profile/ResumeTemplateCatalogThumbnail';
import { resumeTemplateSampleDocument } from '@/components/profile/resumeTemplateSample';
import { visibleResumeDocument, type ResumeBuilderTemplate } from '@/components/profile/resumeBuilderTemplates';
import { privateResumeSections, type PrivateResumeSectionId, type ResumeEntry } from '@/components/profile/resumeFieldSchema';
import '../../../css/pm-resume-assistant.css';

const example: ResumeBuilderTemplate = {
    id: 'custom-delivery-manager-v1', name: 'Delivery Manager', category: 'Professional',
    description: 'Experience-first résumé for delivery professionals', style: 'modern',
    sections: ['experience', 'projects', 'skills', 'education', 'certifications'],
    hiddenFields: { experience: ['soft'], projects: ['team'] },
};
const basicVariables = ['name', 'email', 'role', 'location', 'headline', 'phone', 'portfolio', 'github', 'linkedin', 'summary'];
const marker = (key: string) => `{{${key}}}`;
const requiredField = (section: PrivateResumeSectionId, field: keyof ResumeEntry) => field === 'title' || (field === 'subtitle' && ['experience', 'education'].includes(section));
const PAGE_SIZE = 6;

export default function ResumeTemplates({ templates }: { templates: ResumeBuilderTemplate[] }) {
    const { can } = useAdminAccess();
    const mayPublish = can('resume_templates.upload') && can('resume_templates.publish');
    const form = useForm({ definition: '' });
    const fileInput = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [dragging, setDragging] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState('');
    const [draft, setDraft] = useState<ResumeBuilderTemplate | null>(null);
    const [warnings, setWarnings] = useState<string[]>([]);
    const [mode, setMode] = useState('');
    const [preview, setPreview] = useState<ResumeBuilderTemplate | null>(null);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [page, setPage] = useState(0);
    const categories = useMemo(() => [...new Set(templates.map(template => template.category))].sort(), [templates]);
    const filtered = useMemo(() => templates.filter(template => (!category || template.category === category) && `${template.name} ${template.description}`.toLowerCase().includes(query.trim().toLowerCase())), [templates, category, query]);
    const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const currentPage = Math.min(page, pageCount - 1);
    const previewDocument = useMemo(() => preview ? visibleResumeDocument(resumeTemplateSampleDocument, preview) : null, [preview]);
    const busy = analyzing || form.processing;

    function selectFile(next: File | null) {
        if (busy) return;
        setError(''); form.clearErrors(); setDraft(null); setWarnings([]); setMode(''); setFile(null);
        if (!next) return;
        const extension = next.name.split('.').pop()?.toLowerCase();
        if (!['docx', 'json'].includes(extension ?? '') || next.size > (extension === 'json' ? 32768 : 5 * 1024 * 1024) || !next.size) {
            setError('Choose a non-empty DOCX (up to 5 MB) or JSON (up to 32 KB).');
            return;
        }
        setFile(next);
    }
    async function analyze() {
        if (!file || busy) return;
        setAnalyzing(true); setError(''); form.clearErrors();
        try {
            const payload = new FormData(); payload.append('template', file);
            const response = await fetch(applicationUrl('/admin/resume-templates/analyze'), {
                method: 'POST', body: payload, cache: 'no-store', signal: AbortSignal.timeout(30000),
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.errors?.template?.[0] ?? result.message ?? 'Unable to analyze this template.');
            setDraft(result.definition); setWarnings(result.warnings ?? []); setMode(result.mode);
        } catch (exception) {
            setError(exception instanceof Error && exception.name !== 'SyntaxError' ? exception.message : 'Unable to analyze this template. Please try again.');
        } finally { setAnalyzing(false); }
    }
    function patch(changes: Partial<ResumeBuilderTemplate>) { setDraft(old => old ? { ...old, ...changes } : old); }
    function toggleSection(section: PrivateResumeSectionId, checked: boolean) {
        setDraft(old => {
            if (!old) return old;
            const hiddenFields = { ...old.hiddenFields };
            if (!checked) delete hiddenFields[section];
            return { ...old, sections: checked ? [...old.sections, section] : old.sections.filter(id => id !== section), hiddenFields };
        });
    }
    function moveSection(section: PrivateResumeSectionId, direction: number) {
        if (!draft) return;
        const sections = [...draft.sections]; const index = sections.indexOf(section); const next = index + direction;
        if (index < 0 || next < 0 || next >= sections.length) return;
        [sections[index], sections[next]] = [sections[next], sections[index]]; patch({ sections });
    }
    function toggleField(section: PrivateResumeSectionId, field: keyof ResumeEntry, checked: boolean) {
        if (requiredField(section, field)) return;
        setDraft(old => {
            if (!old) return old;
            const hiddenFields = { ...old.hiddenFields };
            const hidden = hiddenFields[section] ?? [];
            hiddenFields[section] = checked ? hidden.filter(key => key !== field) : [...new Set([...hidden, field])];
            return { ...old, hiddenFields };
        });
    }
    function publish() {
        if (!draft || busy || !draft.sections.length) return;
        form.transform(() => ({ definition: JSON.stringify(draft) }));
        form.post(applicationUrl('/admin/resume-templates'), { preserveScroll: true, onSuccess: () => {
            setDraft(null); setFile(null); setWarnings([]); setMode(''); setError(''); setQuery(''); setCategory(''); setPage(0);
            if (fileInput.current) fileInput.current.value = '';
        }});
    }
    return <AdminLayout title="Resume templates" subtitle="Import, review and publish reusable layouts for the Resume Builder." active="/admin/resume-templates">
        {mayPublish && <section className="pm-admin-panel pm-resume-admin-upload">
            <div className="pm-admin-list-heading pm-resume-admin-heading"><div><h2>Import a template</h2><p className="pm-admin-hint">Word or JSON · Review the layout before publishing.</p></div><a className="pm-admin-button" href="/downloads/pmwaypoint-resume-template.docx" download><Download size={16}/> Word sample</a></div>
            <div className="pm-resume-admin-import-grid">
                <div className={`pm-resume-admin-drop${dragging ? ' is-dragging' : ''}`} onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) selectFile(event.dataTransfer.files[0] ?? null); }}>
                    <input ref={fileInput} id="resume-template-file" aria-label="Choose a résumé template file" type="file" accept=".docx,.json,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/json" className="sr-only" disabled={busy} onChange={event => { selectFile(event.target.files?.[0] ?? null); event.target.value = ''; }}/>
                    {file ? <><FileText size={24} aria-hidden="true"/><strong>{file.name}</strong><span className="pm-admin-hint">{Math.max(1, Math.ceil(file.size / 1024))} KB</span><button className="pm-admin-button" type="button" onClick={() => selectFile(null)} disabled={busy}><X size={16}/> Remove file</button></> : <><Upload size={28} aria-hidden="true"/><strong>Drag and drop a template</strong><span className="pm-admin-hint">DOCX up to 5 MB · JSON up to 32 KB</span><button type="button" className="pm-admin-button" onClick={() => fileInput.current?.click()} disabled={busy}>Browse files</button></>}
                </div>
                <div className="pm-resume-admin-help"><h3>How it works</h3><p>1. Upload the Word sample or a text-based résumé.</p><p>2. We detect variables or familiar section headings.</p><p>3. Review fields and choose a supported design, then publish.</p><p className="pm-admin-hint">Word files are converted into Classic, Modern or Minimal layouts, not copied pixel for pixel. Use DOCX (save older DOC files as DOCX first). No source résumé text is published.</p></div>
            </div>
            <details className="pm-resume-admin-reference"><summary>Supported variables and JSON format</summary><p className="pm-admin-hint">Use the markers below in the body of a Word document. Repeatable sections are rendered from all member entries; contact details and summary are retained. Fields not marked in a detected section can be enabled during review.</p><div className="pm-admin-field-grid"><div><strong>Basic details &amp; summary</strong><p>{basicVariables.map(marker).join(' · ')}</p></div>{privateResumeSections.map(section => <div key={section.id}><strong>{section.title}</strong><p>{section.fields.map(([key]) => marker(`${section.id}.${key}`)).join(' · ')}</p></div>)}</div><a className="pm-admin-button" href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(example, null, 2))}`} download="resume-template-example.json"><Download size={16}/> Example JSON</a></details>
            {error && <p className="pm-admin-error" role="alert">{error}</p>}
            {!draft && <div className="pm-resume-admin-actions"><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={!file || busy} onClick={analyze}><Upload size={16}/>{analyzing ? 'Analyzing…' : 'Analyze template'}</button></div>}
            {draft && <form className="pm-resume-admin-review" onSubmit={event => { event.preventDefault(); publish(); }}>
                <div className="pm-admin-list-heading pm-resume-admin-heading"><div><h2>Review template</h2><p className="pm-admin-hint">{mode === 'variables' ? 'Variables detected' : mode === 'headings' ? 'Sections inferred from headings' : 'JSON configuration validated'} · {draft.sections.length} sections</p></div><button className="pm-admin-button" type="button" onClick={() => setPreview(draft)} disabled={!draft.sections.length}><Eye size={16}/> Preview design</button></div>
                {warnings.length > 0 && <div className="pm-resume-admin-warnings" role="status">{warnings.map(warning => <p key={warning}>{warning}</p>)}</div>}
                <fieldset disabled={busy} className="pm-resume-admin-review-fields"><div className="pm-admin-field-grid">
                    <label className="pm-admin-field">Template name<input required maxLength={80} value={draft.name} onChange={event => patch({ name: event.target.value })}/></label>
                    <label className="pm-admin-field">Category<input required maxLength={60} list="resume-template-categories" value={draft.category} onChange={event => patch({ category: event.target.value })}/><datalist id="resume-template-categories">{categories.map(value => <option key={value} value={value}/>)}</datalist></label>
                    <label className="pm-admin-field">Description<input required maxLength={180} value={draft.description} onChange={event => patch({ description: event.target.value })}/></label>
                    <label className="pm-admin-field">Layout style<select value={draft.style} onChange={event => patch({ style: event.target.value as ResumeBuilderTemplate['style'] })}><option value="classic">Classic</option><option value="modern">Modern</option><option value="minimal">Minimal</option></select></label>
                </div>
                <h3>Sections and fields</h3><p className="pm-admin-hint">Select sections, adjust their order and expand each one to configure fields. Required entry labels remain enabled.</p>
                <div className="pm-resume-admin-section-list">{[...draft.sections, ...privateResumeSections.map(section => section.id).filter(id => !draft.sections.includes(id))].map(id => {
                    const section = privateResumeSections.find(item => item.id === id)!;
                    const index = draft.sections.indexOf(id); const enabled = index >= 0;
                    return <div className="pm-resume-admin-section" key={id}><div className="pm-resume-admin-section-row"><label className="pm-admin-switch"><input type="checkbox" checked={enabled} onChange={event => toggleSection(id, event.target.checked)}/>{section.title}</label>{enabled && <div className="pm-resume-admin-order"><button type="button" className="pm-admin-button" aria-label={`Move ${section.title} up`} title="Move up" disabled={index === 0} onClick={() => moveSection(id, -1)}><ArrowUp size={16}/></button><button type="button" className="pm-admin-button" aria-label={`Move ${section.title} down`} title="Move down" disabled={index === draft.sections.length - 1} onClick={() => moveSection(id, 1)}><ArrowDown size={16}/></button></div>}</div>{enabled && <details><summary className="pm-admin-hint">Configure fields ({section.fields.length - (draft.hiddenFields[id]?.length ?? 0)} of {section.fields.length})</summary><div className="pm-resume-admin-field-options">{section.fields.map(([key, label]) => <label key={key} className="pm-admin-switch"><input type="checkbox" checked={!draft.hiddenFields[id]?.includes(key)} disabled={requiredField(id, key)} onChange={event => toggleField(id, key, event.target.checked)}/>{label}{requiredField(id, key) ? ' (required)' : ''}</label>)}</div></details>}</div>;
                })}</div></fieldset>
                {(form.errors.definition || (form.errors as Partial<Record<string, string>>).template) && <p className="pm-admin-error" role="alert">{form.errors.definition || (form.errors as Partial<Record<string, string>>).template}</p>}
                <div className="pm-resume-admin-actions"><button className="pm-admin-button" type="button" disabled={busy} onClick={() => selectFile(null)}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || !draft.sections.length}><CheckCircle2 size={16}/>{form.processing ? 'Publishing…' : 'Publish template'}</button></div>
            </form>}
            {form.recentlySuccessful && <p className="pm-admin-notice pm-admin-notice-success" role="status">Template published. It is now available in the member gallery.</p>}
        </section>}
        <section className="pm-admin-panel pm-resume-template-admin pm-resume-admin-catalog">
            <div className="pm-admin-list-heading pm-resume-admin-heading"><h2>Published templates</h2><span className="pm-admin-hint">{templates.length} templates</span></div>
            <div className="pm-admin-field-grid pm-resume-admin-filters"><label className="pm-admin-field">Search templates<input type="search" placeholder="Search by name or description" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }}/></label><label className="pm-admin-field">Category<select value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label></div>
            <div className="pm-resume-template-grid">{filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(template => <article key={template.id} className="pm-resume-template-tile"><ResumeTemplateCatalogThumbnail template={template}/><strong>{template.name}</strong><span className="pm-admin-hint">{template.category} · {template.style}</span><p className="pm-admin-hint">{template.description}</p><button type="button" className="pm-admin-button" onClick={() => setPreview(template)}><Eye size={16}/> Preview template</button></article>)}</div>
            {!filtered.length && <p className="pm-admin-hint">No templates match your filters.</p>}
            <div className="pm-resume-admin-actions"><span className="pm-admin-hint">{filtered.length ? currentPage * PAGE_SIZE + 1 : 0}–{Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>{pageCount > 1 && <><button type="button" className="pm-admin-button" disabled={!currentPage} aria-label="Previous page" onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16}/></button><button type="button" className="pm-admin-button" disabled={currentPage === pageCount - 1} aria-label="Next page" onClick={() => setPage(currentPage + 1)}><ChevronRight size={16}/></button></>}</div>
        </section>
        {preview && previewDocument && <Dialog open onOpenChange={open => { if (!open) setPreview(null); }}><DialogContent className="pm-resume-builder-dialog pm-resume-admin-preview-dialog"><DialogHeader><DialogTitle>{preview.name}</DialogTitle><DialogDescription>Rendered with fictional sample résumé data using the member preview engine.</DialogDescription></DialogHeader><ResumeDraftPreview data={sampleResume} document={previewDocument} template={preview}/></DialogContent></Dialog>}
    </AdminLayout>;
}
