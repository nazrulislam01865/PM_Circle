import { Link } from '@inertiajs/react';
import { FileText } from 'lucide-react';
import { applicationUrl } from '@/lib/application-url';
import type { MouseEvent } from 'react';
import type { ResumeFields } from './ResumeDraftPreview';
import type { ResumeDocument } from './resumeFieldSchema';

type Props = {
    fields: ResumeFields;
    document: ResumeDocument;
    hasDraft: boolean;
    onEdit: () => void;
    onImport: () => void;
    onFreshDraft: (event: MouseEvent<HTMLButtonElement>) => void;
    busy?: boolean;
};

/** Real profile availability only: no demonstration identities or made-up scores. */
export function ResumeStartPanel({ fields, document: doc, hasDraft, onEdit, onImport, onFreshDraft, busy }: Props) {
    const available = [
        ['Name', Boolean(fields.name?.trim())],
        ['Professional headline', Boolean(doc.headline?.trim() || fields.role?.trim())],
        ['Experience or education', Boolean(doc.experience.length || doc.education.length)],
        ['Skills', Boolean(doc.skills.length || fields.skills?.trim())],
    ] as const;
    const ready = available[0][1] && (available[2][1] || available[3][1]);
    return <>
        <div className="career-start-grid">
            <section className="career-panel" aria-labelledby="career-build-title">
                <div className="career-between"><h2 id="career-build-title">Build from your profile</h2><span className={'career-tag ' + (ready ? 'is-ready' : '')}>{ready ? 'Ready to start' : 'More info needed'}</span></div>
                <p>Bring in your saved information as a separate draft. Editing the résumé does not overwrite your profile.</p>
                <dl className="career-checklist">{available.map(([label, present]) => <div className="career-between" key={label}><dt>{label}</dt><dd className={'career-tag ' + (present ? 'is-ready' : '')}>{present ? 'Available' : 'Not added'}</dd></div>)}</dl>
                <div className="career-actions"><button type="button" className="career-primary" disabled={busy} onClick={hasDraft ? onFreshDraft : onEdit}>{hasDraft || ready ? 'Build from profile' : 'Start a résumé'}</button><Link href={applicationUrl('/settings/profile')} className="career-secondary">Update my profile</Link></div>
            </section>
            <section className="career-panel" aria-labelledby="career-import-title">
                <div className="career-between"><h2 id="career-import-title">Import an existing résumé</h2><FileText aria-hidden="true"/></div>
                <p>Bring over information from a résumé, review what was extracted, then choose what to keep in your draft.</p>
                <div className="career-path"><div><b>Extract</b><span>PDF, DOCX, TXT or pasted text</span></div><div><b>Review</b><span>Check fields before applying changes</span></div><div><b>Build</b><span>Use the details you confirmed</span></div></div>
                <div className="career-actions"><button type="button" className="career-secondary" onClick={onImport}>Import a résumé</button></div>
            </section>
        </div>
        {hasDraft && <section className="career-panel career-resume-strip"><div><h3>Continue your saved draft</h3><p>Pick up where you left off.</p></div><button type="button" className="career-primary" onClick={onEdit}>Continue editing</button></section>}
    </>;
}
