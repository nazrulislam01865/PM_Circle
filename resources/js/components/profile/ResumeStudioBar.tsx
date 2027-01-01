import type { ReactNode } from 'react';
import { ArrowLeft, Download, History, LoaderCircle, Palette, Save } from 'lucide-react';

/** One slim bar for the editor, so the form and the résumé get the rest of the screen. */
export function ResumeStudioBar({ tabs, templateName, saved, locked, busy, exporting, exportDisabled, onBack, onSave, onTemplate, onHistory, onExport }: {
    tabs: ReactNode; templateName: string; saved: boolean; locked: boolean; busy: boolean; exporting: boolean; exportDisabled: boolean;
    onBack: () => void; onSave: () => void; onTemplate: () => void; onHistory: () => void; onExport: () => void;
}) {
    return <header className="career-studio">
        <div className="career-studio-title">
            <button type="button" className="career-studio-back" disabled={busy} onClick={onBack} aria-label="Back to start" title="Back to start"><ArrowLeft aria-hidden="true"/></button>
            <div><h1>AI Resume Builder</h1><p>{locked ? 'Sample resume' : saved ? 'Saved draft' : 'No saved draft yet'}</p></div>
        </div>
        {tabs}
        <button type="button" className="career-primary career-studio-save" disabled={busy || locked} onClick={onSave} aria-label="Save Draft" title="Save Draft"><Save aria-hidden="true"/></button>
        <div className="career-studio-actions" role="group" aria-label="Resume actions">
            <button type="button" className="career-secondary" disabled={busy} onClick={onTemplate} title={templateName}><Palette aria-hidden="true"/><span>{templateName}</span></button>
            <button type="button" className="career-secondary" disabled={busy || locked} onClick={onHistory}><History aria-hidden="true"/><span>History</span></button>
            <button type="button" className="career-primary" disabled={busy || locked || exportDisabled} onClick={onExport}>{exporting ? <LoaderCircle aria-hidden="true" className="animate-spin"/> : <Download aria-hidden="true"/>}<span>{exporting ? 'Preparing…' : 'Export PDF'}</span></button>
        </div>
    </header>;
}
