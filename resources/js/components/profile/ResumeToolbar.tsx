import { Download, History, LoaderCircle, Palette, PencilLine, Sparkles, Trash2 } from 'lucide-react';

type Props = {
    hasDraft: boolean;
    templateName: string;
    done: number;
    total: number;
    missing: { id: string; label: string }[];
    busy: boolean;
    /** Sample data is open: it has no history and cannot be exported or deleted. */
    locked: boolean;
    exporting: boolean;
    exportDisabled: boolean;
    score: number | null;
    notice: string;
    error: string;
    onSection: (id: string) => void;
    onEdit?: () => void;
    onReview?: () => void;
    onTemplate: () => void;
    onHistory: () => void;
    onExport: () => void;
    onDelete: () => void;
};

/** Draft status and resume actions. Shown on every screen, with or without a saved draft. */
export function ResumeToolbar({ hasDraft, templateName, done, total, missing, busy, locked, exporting, exportDisabled, score, notice, error, onSection, onEdit, onReview, onTemplate, onHistory, onExport, onDelete }: Props) {
    const next = missing[0];
    return <section className="career-panel career-toolbar" aria-labelledby="career-toolbar-title">
        <div className="career-toolbar-status">
            <div><h2 id="career-toolbar-title">{locked ? 'Sample resume' : 'Your resume'}</h2><span className={'career-tag' + (hasDraft && !locked ? ' is-ready' : '')}>{locked ? 'Not saved' : hasDraft ? 'Saved draft' : 'No saved draft yet'}</span></div>
            <p>Template: {templateName}</p>
        </div>
        <div className="career-toolbar-progress">
            <div><span>{done} of {total} sections filled</span>{next && <button type="button" disabled={busy} onClick={() => onSection(next.id)}>Add {next.label}</button>}</div>
            <progress aria-label="Résumé content completeness" max={total} value={done}/>
        </div>
        <div className="career-toolbar-actions" role="group" aria-label="Resume actions">
            {onEdit && <button type="button" className="career-primary" disabled={busy} onClick={onEdit}><PencilLine aria-hidden="true"/> {hasDraft ? 'Continue editing' : 'Open editor'}</button>}
            {onReview && <button type="button" className="career-secondary" disabled={busy || locked} onClick={onReview}><Sparkles aria-hidden="true"/> {score !== null ? `AI Score: ${score}%` : 'Review with AI'}</button>}
            <button type="button" className="career-secondary" disabled={busy} onClick={onTemplate}><Palette aria-hidden="true"/> Template</button>
            <button type="button" className="career-secondary" disabled={busy || locked} onClick={onHistory}><History aria-hidden="true"/> History</button>
            <button type="button" className="career-secondary" disabled={busy || locked || exportDisabled} onClick={onExport}>{exporting ? <LoaderCircle aria-hidden="true" className="animate-spin"/> : <Download aria-hidden="true"/>} {exporting ? 'Preparing…' : 'Export PDF'}</button>
        </div>
        <div className="career-toolbar-foot">
            <p className="career-toolbar-hint" id="career-toolbar-hint">{locked ? 'History, export and delete are off while you view the sample.' : hasDraft ? 'History keeps your earlier saved versions.' : 'Save a draft to start its history. You can delete it once it is saved.'}</p>
            <button type="button" className="career-secondary career-toolbar-delete" disabled={busy || locked || !hasDraft} aria-describedby={!hasDraft && !locked ? 'career-toolbar-hint' : undefined} onClick={onDelete}><Trash2 aria-hidden="true"/> Delete draft</button>
        </div>
        {error && <p className="pm-error" role="alert">{error}</p>}
        {notice && <p className="career-notice" role="status">{notice}</p>}
    </section>;
}
