import { useEffect, useMemo, useRef, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, Eye, FileText, Trash2, Upload, X } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { useAdminAccess } from '@/lib/admin-access';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResumeDraftPreview, sampleResume } from '@/components/profile/ResumeDraftPreview';
import { ResumeTemplateCatalogThumbnail } from '@/components/profile/ResumeTemplateCatalogThumbnail';
import { resumeTemplateSampleDocument } from '@/components/profile/resumeTemplateSample';
import { visibleResumeDocument, type ResumeBuilderTemplate } from '@/components/profile/resumeBuilderTemplates';
import { nativeTemplateAsset } from '@/components/profile/NativeResumePreview';
import '../../../css/pm-resume-assistant.css';

const PAGE_SIZE = 6;

export default function ResumeTemplates({ templates }: { templates: ResumeBuilderTemplate[] }) {
    const { can } = useAdminAccess();
    const mayPublish = can('resume_templates.upload') && can('resume_templates.publish');
    const form = useForm<{template:File|null;name:string;category:string;description:string;rights_confirmed:boolean}>({template:null,name:'',category:'Professional',description:'Native Word document',rights_confirmed:false});
    const fileInput = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [dragging, setDragging] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState('');
    const [draft, setDraft] = useState<ResumeBuilderTemplate | null>(null);
    const [analysisReport, setAnalysisReport] = useState<{ paragraphs: number; tables: number; table_rows: number; fields: string[]; repeat_sections: string[]; warnings: string[] } | null>(null);
    const [analysisManifest, setAnalysisManifest] = useState<{ mappings: { source_key: string; target: string; confidence: number; anchor: string }[] } | null>(null);
    const [sampleUrl, setSampleUrl] = useState('');
    const sampleRef = useRef('');
    const [showSample, setShowSample] = useState(false);
    useEffect(() => () => { if (sampleRef.current) URL.revokeObjectURL(sampleRef.current); }, []);
    const [mode, setMode] = useState('');
    const [preview, setPreview] = useState<ResumeBuilderTemplate | null>(null);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [page, setPage] = useState(0);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState('');
    function removeTemplate(template: ResumeBuilderTemplate) {
        if (deleting || !window.confirm(`Delete ${template.name}? Existing drafts retain all content and will use Oxford Classic if this template was selected.`)) return;
        setDeleting(template.id); setDeleteError('');
        router.delete(applicationUrl(`/admin/resume-templates/${encodeURIComponent(template.id)}`), { preserveScroll: true, onError: errors => setDeleteError(Object.values(errors).join(' ')), onFinish: () => setDeleting(null) });
    }
    const categories = useMemo(() => [...new Set(templates.map(template => template.category))].sort(), [templates]);
    const filtered = useMemo(() => templates.filter(template => (!category || template.category === category) && `${template.name} ${template.description}`.toLowerCase().includes(query.trim().toLowerCase())), [templates, category, query]);
    const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const currentPage = Math.min(page, pageCount - 1);
    const previewDocument = useMemo(() => preview ? visibleResumeDocument(resumeTemplateSampleDocument, preview) : null, [preview]);
    const busy = analyzing || form.processing;

    function selectFile(next: File | null) {
        if (busy) return;
        setError(''); form.reset(); form.clearErrors(); setDraft(null); setAnalysisReport(null); setAnalysisManifest(null); if (sampleRef.current) URL.revokeObjectURL(sampleRef.current); sampleRef.current = ''; setSampleUrl(''); setShowSample(false); setMode(''); setFile(null);
        if (!next) return;
        const extension = next.name.split('.').pop()?.toLowerCase();
        if (extension !== 'docx' || next.size > 5 * 1024 * 1024 || !next.size) {
            setError('Choose a non-empty DOCX (up to 5 MB).');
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
                method: 'POST', body: payload, cache: 'no-store', signal: AbortSignal.timeout(45000),
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.errors?.template?.[0] ?? result.message ?? 'Unable to analyze this template.');
            const bytes = Uint8Array.from(atob(result.pdf), char => char.charCodeAt(0));
            if (sampleRef.current) URL.revokeObjectURL(sampleRef.current);
            sampleRef.current = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            setSampleUrl(sampleRef.current); setDraft(result.definition); setAnalysisReport(result.report); setAnalysisManifest(result.manifest); setMode(result.mode);
            form.setData({template:file,name:result.definition.name,category:result.definition.category,description:result.definition.description,rights_confirmed:false});
        } catch (exception) {
            setError(exception instanceof Error && exception.name !== 'SyntaxError' ? exception.message : 'Unable to analyze this template. Please try again.');
        } finally { setAnalyzing(false); }
    }
    function publish() {
        if (!draft || !file || busy || !form.data.rights_confirmed) return;
        form.post(applicationUrl('/admin/resume-templates'), { forceFormData: true, preserveScroll: true, onSuccess: () => {
            setDraft(null); setAnalysisReport(null); setAnalysisManifest(null); setFile(null); setMode(''); setError(''); setQuery(''); setCategory(''); setPage(0);
            if (sampleRef.current) URL.revokeObjectURL(sampleRef.current); sampleRef.current = ''; setSampleUrl(''); setShowSample(false); form.reset();
            if (fileInput.current) fileInput.current.value = '';
        }});
    }
    return <AdminLayout title="Resume templates" subtitle="Import, review and publish reusable layouts for the Resume Builder." active="/admin/resume-templates">
        {mayPublish && <section className="pm-admin-panel pm-resume-admin-upload">
            <div className="pm-admin-list-heading pm-resume-admin-heading"><div><h2>Import a template</h2><p className="pm-admin-hint">Word (DOCX) · Preview the actual supported layout before publishing.</p></div><a className="pm-admin-button" href="/downloads/pmwaypoint-resume-template.docx" download><Download size={16}/> Word sample</a></div>
            <div className="pm-resume-admin-import-grid">
                <div className={`pm-resume-admin-drop${dragging ? ' is-dragging' : ''}`} onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) selectFile(event.dataTransfer.files[0] ?? null); }}>
                    <input ref={fileInput} id="resume-template-file" aria-label="Choose a résumé template file" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" disabled={busy} onChange={event => { selectFile(event.target.files?.[0] ?? null); event.target.value = ''; }}/>
                    {file ? <><FileText size={24} aria-hidden="true"/><strong>{file.name}</strong><span className="pm-admin-hint">{Math.max(1, Math.ceil(file.size / 1024))} KB</span><button className="pm-admin-button" type="button" onClick={() => selectFile(null)} disabled={busy}><X size={16}/> Remove file</button></> : <><Upload size={28} aria-hidden="true"/><strong>Drag and drop a template</strong><span className="pm-admin-hint">DOCX up to 5 MB</span><button type="button" className="pm-admin-button" onClick={() => fileInput.current?.click()} disabled={busy}>Browse files</button></>}
                </div>
                <div className="pm-resume-admin-help"><h3>How it works</h3><p>1. Upload a résumé-only Word document that you have permission to distribute.</p><p>2. Detect supported fields and render the actual Word layout.</p><p>3. Review the rendered sample and publish.</p><p className="pm-admin-hint">Paragraph and table layouts with clear field labels or supported variables are accepted, including inline decorative PNG/JPEG graphics. Linked images require an embedded fallback. Floating text boxes and candidate portraits are not yet supported. Unsupported layouts are never converted to another design.</p></div>
            </div>
            {error && <div className="pm-resume-admin-analysis" role="alert"><strong>Template upload could not be completed</strong><p className="pm-admin-error whitespace-pre-line">{error}</p></div>}
            {!draft && <div className="pm-resume-admin-actions"><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={!file || busy} onClick={analyze}><Upload size={16}/>{analyzing ? 'Analyzing and rendering…' : 'Analyze & preview'}</button></div>}
            {draft && <form className="pm-resume-admin-review" onSubmit={event => { event.preventDefault(); publish(); }}>
                <div className="pm-admin-list-heading pm-resume-admin-heading"><div><h2>Review template</h2><p className="pm-admin-hint">{mode === 'native-variables' ? 'Word variables detected' : 'Field labels detected'} · {draft.sections.length} sections · Original Word layout</p></div><button className="pm-admin-button" type="button" onClick={() => setShowSample(true)}><Eye size={16}/> Preview design</button></div>
                <div className="pm-admin-field-grid">
                    <label className="pm-admin-field">Template name<input required maxLength={75} value={form.data.name} onChange={event => form.setData('name',event.target.value)}/></label>
                    <label className="pm-admin-field">Category<input required maxLength={60} list="resume-template-categories" value={form.data.category} onChange={event => form.setData('category',event.target.value)}/><datalist id="resume-template-categories">{categories.map(value => <option key={value} value={value}/>)}</datalist></label>
                    <label className="pm-admin-field">Description<input required maxLength={180} value={form.data.description} onChange={event => form.setData('description',event.target.value)}/></label>
                </div>
                {analysisReport && <div className="pm-resume-admin-analysis" role="status"><strong>Deterministic mapping review</strong><span>{analysisReport.paragraphs} paragraphs · {analysisReport.tables} tables · {analysisReport.table_rows} table rows</span><span>{analysisReport.fields.length} basic fields · {analysisReport.repeat_sections.length} repeat sections mapped</span>{analysisReport.warnings.map(warning => <span key={warning} className="pm-admin-error">{warning}</span>)}{analysisManifest && <details><summary>Review detected field mappings</summary><ul>{analysisManifest.mappings.map(mapping => <li key={`${mapping.anchor}-${mapping.source_key}`}>{mapping.source_key} → {mapping.target} · {Math.round(mapping.confidence * 100)}% confidence · {mapping.anchor}</li>)}</ul></details>}</div>}
                <label className="pm-admin-switch"><input type="checkbox" checked={form.data.rights_confirmed} onChange={event => form.setData('rights_confirmed',event.target.checked)}/>I have permission to distribute this template and confirmed that the preview and decorative images contain no original candidate information.</label>
                {Object.values(form.errors).length > 0 && <p className="pm-admin-error" role="alert">{Object.values(form.errors).join(' ')}</p>}
                <div className="pm-resume-admin-actions"><button className="pm-admin-button" type="button" disabled={busy} onClick={() => selectFile(null)}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || !form.data.rights_confirmed}><CheckCircle2 size={16}/>{form.processing ? 'Publishing…' : 'Publish template'}</button></div>
            </form>}
            {form.recentlySuccessful && <p className="pm-admin-notice pm-admin-notice-success" role="status">Template published. It is now available in the member gallery.</p>}
        </section>}
        <section className="pm-admin-panel pm-resume-template-admin pm-resume-admin-catalog">
            <div className="pm-admin-list-heading pm-resume-admin-heading"><h2>Published templates</h2><span className="pm-admin-hint">{templates.length} templates</span></div>
            <div className="pm-admin-field-grid pm-resume-admin-filters"><label className="pm-admin-field">Search templates<input type="search" placeholder="Search by name or description" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }}/></label><label className="pm-admin-field">Category<select value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label></div>
            {deleteError && <p className="pm-admin-error" role="alert">{deleteError}</p>}<div className="pm-resume-template-grid">{filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(template => <article key={template.id} className="pm-resume-template-tile"><ResumeTemplateCatalogThumbnail template={template} admin/><strong>{template.name}</strong><span className="pm-admin-hint">{template.category} · {template.style==='native-word'?'Original Word layout':template.id.startsWith('custom-')?'Legacy converted layout':template.style}</span><p className="pm-admin-hint">{template.description}</p><div className="pm-resume-admin-tile-actions"><button type="button" className="pm-admin-button" title="Preview template" onClick={() => setPreview(template)}><Eye size={16}/> Preview</button>{can('resume_templates.delete') && template.id !== 'oxford-classic' && <button type="button" className="pm-admin-button" title="Delete template" aria-label={`Delete ${template.name}`} disabled={deleting !== null} onClick={() => removeTemplate(template)}><Trash2 size={16}/></button>}</div></article>)}</div>
            {!filtered.length && <p className="pm-admin-hint">No templates match your filters.</p>}
            <div className="pm-resume-admin-actions"><span className="pm-admin-hint">{filtered.length ? currentPage * PAGE_SIZE + 1 : 0}–{Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>{pageCount > 1 && <><button type="button" className="pm-admin-button" disabled={!currentPage} aria-label="Previous page" onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16}/></button><button type="button" className="pm-admin-button" disabled={currentPage === pageCount - 1} aria-label="Next page" onClick={() => setPage(currentPage + 1)}><ChevronRight size={16}/></button></>}</div>
        </section>
        {preview && previewDocument && <Dialog open onOpenChange={open => { if (!open) setPreview(null); }}><DialogContent className="pm-resume-builder-dialog pm-resume-admin-preview-dialog"><DialogHeader><DialogTitle>{preview.name}</DialogTitle><DialogDescription>{preview.style==='native-word'?'Rendered from the original Word document with fictional sample data.':'Rendered with fictional sample data using the existing preset engine.'}</DialogDescription></DialogHeader>{preview.style==='native-word'?<iframe className="pm-resume-native-pdf" title="Actual Word layout" src={nativeTemplateAsset(preview.id,'sample',true)}/>:<ResumeDraftPreview data={sampleResume} document={previewDocument} template={preview}/>}</DialogContent></Dialog>}
        {showSample && sampleUrl && <Dialog open onOpenChange={setShowSample}><DialogContent className="pm-resume-builder-dialog pm-resume-admin-preview-dialog"><DialogHeader><DialogTitle>Original Word layout</DialogTitle><DialogDescription>Rendered with fictional sample information. Check every page before publishing.</DialogDescription></DialogHeader><iframe className="pm-resume-native-pdf" title="Analyzed Word template" src={sampleUrl}/><a className="pm-resume-suggest" href={sampleUrl} target="_blank" rel="noopener noreferrer">Open preview in a new tab</a></DialogContent></Dialog>}
    </AdminLayout>;
}
