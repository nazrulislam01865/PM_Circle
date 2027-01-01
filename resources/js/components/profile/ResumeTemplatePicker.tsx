import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Eye, Palette } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ResumeLayoutControl } from './useResumeLayout';
import { ResumeDraftPreview, type ResumeFields } from './ResumeDraftPreview';
import { ResumeTemplateCatalogThumbnail } from './ResumeTemplateCatalogThumbnail';
import { visibleResumeDocument, type ResumeBuilderTemplate } from './resumeBuilderTemplates';
import type { ResumeDocument } from './resumeFieldSchema';

const PAGE_SIZE = 6;

export function ResumeTemplatePicker({ templates, active, data, document, busy, layout, onClose, onApply }: {
    layout?: ResumeLayoutControl;
    templates: ResumeBuilderTemplate[];
    active: string;
    data: ResumeFields;
    document: ResumeDocument;
    busy: boolean;
    onClose: () => void;
    onApply: (template: ResumeBuilderTemplate) => void;
}) {
    const [category, setCategory] = useState('All Templates');
    const [selection, setSelection] = useState(active);
    const [large, setLarge] = useState(false);
    const [page, setPage] = useState(() => Math.floor(Math.max(0, templates.findIndex(template => template.id === active)) / PAGE_SIZE));
    const categories = useMemo(() => ['All Templates', ...new Set(templates.map(template => template.category))], [templates]);
    const visible = useMemo(() => templates.filter(template => category === 'All Templates' || template.category === category), [templates, category]);
    const selected = visible.find(template => template.id === selection);
    const lastPage = Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1);
    const currentPage = Math.min(page, lastPage);
    const offset = currentPage * PAGE_SIZE;
    const pageTemplates = visible.slice(offset, offset + PAGE_SIZE);
    // The member's full document is projected only for the explicitly requested large preview.
    const previewDocument = useMemo(() => large && selected ? visibleResumeDocument(document, selected) : null, [large, selected, document]);

    return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
        <DialogContent className="pm-resume-builder-dialog pm-resume-template-dialog" showCloseButton={!busy} onInteractOutside={event => { if (busy) event.preventDefault(); }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
            <DialogHeader>
                <DialogTitle>Choose Resume Template</DialogTitle>
                <DialogDescription>Choose a layout for your target role. Hidden fields stay in your draft.</DialogDescription>
            </DialogHeader>
            <div className="pm-resume-template-categories" role="group" aria-label="Template category">
                {categories.map(item => <button key={item} type="button" className="pm-resume-template-filter" aria-pressed={category === item} disabled={busy} onClick={() => {
                    setCategory(item);
                    setPage(0);
                    setLarge(false);
                    if (item !== 'All Templates' && !templates.some(template => template.id === selection && template.category === item)) setSelection('');
                }}>{item}</button>)}
            </div>
            <div className="pm-resume-template-content" key={large ? 'large' : `${category}-${currentPage}`}>
                {large && selected && previewDocument ? <>
                    <button type="button" className="pm-resume-suggest" disabled={busy} onClick={() => setLarge(false)}><ChevronLeft aria-hidden="true"/> Back to gallery</button>
                    <ResumeDraftPreview data={data} document={previewDocument} template={selected} layout={layout}/>
                </> : <>
                    <p className="pm-resume-builder-meta pm-resume-template-gallery-hint">Layout previews use sample content. Select Preview Large to see your résumé.</p>
                    <div className="pm-resume-template-grid">
                        {pageTemplates.map(template => <div className={`pm-resume-template-tile${selection === template.id ? ' is-selected' : ''}`} key={template.id}>
                            <button type="button" className="pm-resume-template-select" aria-label={`Select ${template.name}`} aria-pressed={selection === template.id} disabled={busy} onClick={() => setSelection(template.id)}>
                                <ResumeTemplateCatalogThumbnail template={template}/>
                                <strong>{template.name}</strong><small>{template.description}</small>
                                {active === template.id && <span className="pm-resume-template-active"><CheckCircle2 aria-hidden="true"/> Currently Active</span>}
                            </button>
                            <button type="button" className="pm-resume-suggest pm-resume-template-preview-action" disabled={busy} onClick={() => { setSelection(template.id); setLarge(true); }}><Eye aria-hidden="true"/> Preview Large</button>
                        </div>)}
                    </div>
                </>}
            </div>
            <footer className="pm-resume-template-footer">
                <div className="pm-resume-template-pagination">
                    <span>{visible.length} of {templates.length} templates</span>
                    {selected && lastPage > 0 && <span>Selected: {selected.name}</span>}
                    {!large && lastPage > 0 && <div className="pm-resume-template-page-controls" role="group" aria-label="Template gallery pages">
                        <button type="button" className="pm-resume-template-filter" aria-label="Previous templates" disabled={busy || currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true"/></button>
                        <span aria-live="polite">{currentPage + 1} / {lastPage + 1}</span>
                        <button type="button" className="pm-resume-template-filter" aria-label="Next templates" disabled={busy || currentPage === lastPage} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true"/></button>
                    </div>}
                </div>
                <div className="pm-resume-builder-actions">
                    <button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={onClose}>Cancel</button>
                    <button type="button" className="pm-button" disabled={busy || !selected} onClick={() => selected && onApply(selected)}><Palette aria-hidden="true"/> {busy ? 'Saving…' : 'Apply Selected Template'}</button>
                </div>
            </footer>
        </DialogContent>
    </Dialog>;
}
