import { useRef, useState } from 'react';
import { useForm } from '@inertiajs/react';
import { Download, Eye, Upload } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { useAdminAccess } from '@/lib/admin-access';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResumeDraftPreview, sampleResume } from '@/components/profile/ResumeDraftPreview';
import { ResumeTemplateCatalogThumbnail } from '@/components/profile/ResumeTemplateCatalogThumbnail';
import { resumeTemplateSampleDocument } from '@/components/profile/resumeTemplateSample';
import { visibleResumeDocument, type ResumeBuilderTemplate } from '@/components/profile/resumeBuilderTemplates';
import { privateResumeSections } from '@/components/profile/resumeFieldSchema';
import '../../../css/pm-resume-assistant.css';

const example: ResumeBuilderTemplate = {
    id: 'custom-delivery-manager-v1', name: 'Delivery Manager', category: 'Professional',
    description: 'Experience-first résumé for delivery professionals', style: 'modern',
    sections: ['experience', 'projects', 'skills', 'education', 'certifications'],
    hiddenFields: { experience: ['soft'], projects: ['team'] },
};

export default function ResumeTemplates({ templates }: { templates: ResumeBuilderTemplate[] }) {
    const { can } = useAdminAccess();
    const mayPublish = can('resume_templates.upload') && can('resume_templates.publish');
    const form = useForm<{ template: File | null }>({ template: null });
    const fileInput = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<ResumeBuilderTemplate | null>(null);
    return <AdminLayout title="Resume templates" subtitle="Upload a validated layout definition and preview its actual résumé design." active="/admin/resume-templates">
        {mayPublish && <form className="pm-admin-panel pm-event-editor" onSubmit={event => {
            event.preventDefault();
            if (!form.data.template || form.processing) return;
            form.post(applicationUrl('/admin/resume-templates'), { forceFormData: true, preserveScroll: true, onSuccess: () => { form.reset(); if (fileInput.current) fileInput.current.value = ''; } });
        }}>
            <div className="pm-admin-section-heading"><h2>Upload template</h2><p>Upload a JSON definition using Classic, Modern or Minimal. A successful upload publishes a new template without replacing existing templates or drafts.</p></div>
            <div className="pm-admin-field"><label htmlFor="resume-template-file">Template definition (JSON, up to 32 KB)</label><input ref={fileInput} id="resume-template-file" type="file" accept=".json,application/json" required disabled={form.processing} aria-invalid={!!form.errors.template} aria-describedby="resume-template-hint" onChange={event => { form.clearErrors(); form.setData('template', event.target.files?.[0] ?? null); }}/><small id="resume-template-hint" className="pm-admin-hint">Use a unique ID starting with custom-. Word, PDF, HTML and executable templates are not supported.</small>{form.errors.template && <span className="pm-admin-error" role="alert">{form.errors.template}</span>}</div>
            <details><summary>Supported sections and fields</summary><div className="pm-admin-field-grid">{privateResumeSections.map(section => <div key={section.id}><strong>{section.id}</strong><p className="pm-admin-hint">{section.fields.map(([key]) => key).join(', ')}</p></div>)}</div><p className="pm-admin-hint">Required entry titles and experience/education subtitles cannot be hidden. Contact and summary fields are retained.</p></details>
            {form.recentlySuccessful && <p className="pm-admin-notice pm-admin-notice-success" role="status">Template published. It is now available in the member gallery.</p>}
            <div className="pm-event-editor-actions"><a className="pm-admin-button" href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(example, null, 2))}`} download="resume-template-example.json"><Download size={16}/> Example JSON</a><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={!form.data.template || form.processing}><Upload size={16}/>{form.processing ? 'Publishing…' : 'Upload & publish'}</button></div>
        </form>}
        <section className="pm-admin-panel pm-event-editor pm-resume-template-admin"><div className="pm-admin-list-heading"><h2>Published templates</h2><span className="pm-admin-hint">{templates.length} templates</span></div><div className="pm-resume-template-grid">{templates.map(template => <article key={template.id} className="pm-resume-template-tile"><ResumeTemplateCatalogThumbnail template={template}/><strong>{template.name}</strong><span className="pm-admin-hint">{template.category} · {template.style}</span><p className="pm-admin-hint">{template.description}</p><button type="button" className="pm-admin-button" onClick={() => setPreview(template)}><Eye size={16}/> Preview template</button></article>)}</div></section>
        {preview && <Dialog open onOpenChange={open => { if (!open) setPreview(null); }}><DialogContent className="pm-resume-builder-dialog pm-resume-admin-preview-dialog"><DialogHeader><DialogTitle>{preview.name}</DialogTitle><DialogDescription>Rendered with fictional sample résumé data using the member preview engine.</DialogDescription></DialogHeader><ResumeDraftPreview data={sampleResume} document={visibleResumeDocument(resumeTemplateSampleDocument, preview)} template={preview}/></DialogContent></Dialog>}
    </AdminLayout>;
}
