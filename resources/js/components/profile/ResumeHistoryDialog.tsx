import { useEffect, useState } from 'react';
import { ChevronDown, LoaderCircle, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { applicationUrl } from '@/lib/application-url';
import type { ResumeDocument } from './resumeFieldSchema';

export type ResumeHistoryContent = { fields: Record<string, string>; document: ResumeDocument; template_id: string | null };
type Version = { id: number; kind: string; saved_at: string; first: boolean; readable: boolean; changes: { label: string; before: string; after: string }[]; content: { label: string; text: string }[] };

const endpoint = (path = '') => applicationUrl(`/dashboard/resume-assistant/history${path}`);
const when = (value: string) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
/** Marks the lines that exist on one side only, so a small edit in a long section is easy to spot. */
function Lines({ text, other, empty, mark }: { text: string; other: string; empty: string; mark: 'removed' | 'added' }) {
    if (!text) return <p>{empty}</p>;
    const known = new Set(other.split('\n'));
    return <p>{text.split('\n').map((line, index) => <span key={index} className={line && !known.has(line) ? `is-${mark}` : undefined}>{line || '\u00a0'}</span>)}</p>;
}
const request = async (url: string, method = 'GET') => {
    const response = await fetch(url, { method, cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' } });
    if ([401, 419].includes(response.status)) throw new Error('Your session has expired. Sign in again to continue.');
    if (!response.ok) throw new Error('Your history is unavailable right now. Please try again.');
    return response;
};

/** Every save the member made, what changed in it, and a way back to it. */
export function ResumeHistoryDialog({ onClose, onRestore }: { onClose: () => void; onRestore: (content: ResumeHistoryContent, savedAt: string) => void }) {
    const [versions, setVersions] = useState<Version[] | null>(null);
    const [keep, setKeep] = useState(20);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState<number | 'clear' | null>(null);
    useEffect(() => {
        let active = true;
        request(endpoint()).then(response => response.json())
            .then(result => { if (active) { setVersions(result.versions); setKeep(result.keep); } })
            .catch(failure => { if (active) setError(failure instanceof Error ? failure.message : 'Your history is unavailable right now.'); });
        return () => { active = false; };
    }, []);
    const run = async (action: () => Promise<void>) => {
        if (busy) return;
        setBusy(true); setError('');
        try { await action(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Please try again.'); } finally { setBusy(false); }
    };
    const restore = (version: Version) => run(async () => { onRestore(await (await request(endpoint(`/${version.id}`))).json(), when(version.saved_at)); });
    const clear = () => run(async () => { await request(endpoint(), 'DELETE'); setVersions([]); setConfirm(null); });
    return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
        <DialogContent className="pmw-prototype pm-resume-builder-dialog pm-resume-history-dialog">
            <DialogHeader><DialogTitle>Résumé history</DialogTitle><DialogDescription>Each time you save, a private copy is kept here. Your last {keep} versions are available.</DialogDescription></DialogHeader>
            {error && <p role="alert" className="pm-error">{error}</p>}
            {!versions && !error && <p role="status" className="pm-resume-builder-meta"><LoaderCircle className="animate-spin" aria-hidden="true"/> Loading your history…</p>}
            {versions?.length === 0 && <p role="status" className="pm-resume-history-empty">No saved versions yet. Choose Save Draft and your first version will appear here.</p>}
            {!!versions?.length && <ol className="pm-resume-history-list">{versions.map((version, index) => <li key={version.id}>
                <div className="pm-resume-history-head">
                    <div><strong>{when(version.saved_at)}</strong><span className="pm-resume-history-tags">{index === 0 && <span className="is-latest">Latest</span>}<span>{version.kind === 'submit' ? 'Submitted to profile' : 'Draft'}</span></span></div>
                    {version.readable && confirm !== version.id && <button type="button" className="pm-button pm-button-outline" disabled={busy} aria-label={`Restore version from ${when(version.saved_at)}`} onClick={() => setConfirm(version.id)}><RotateCcw aria-hidden="true"/> Restore</button>}
                </div>
                {confirm === version.id && <div className="pm-resume-history-confirm" role="group" aria-label="Confirm restore"><p>Open this version in the editor? Any edits you have not saved will be replaced.</p><div><button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button><button type="button" className="pm-button" disabled={busy} onClick={() => restore(version)}>{busy ? 'Opening…' : 'Restore version'}</button></div></div>}
                {!version.readable ? <p className="pm-resume-builder-meta">This version can no longer be opened.</p> : <>
                    {version.first ? <p className="pm-resume-builder-meta">First saved version, so there is nothing earlier to compare it with. Its contents are below.</p>
                        : !version.changes.length ? <p className="pm-resume-builder-meta">No wording changes from the save before.</p>
                        : <div className="pm-resume-history-diff"><p className="pm-resume-builder-meta">Changed in this save: {version.changes.map(change => change.label).join(', ')}</p>
                            {version.changes.map(change => <div className="pm-resume-history-change" key={change.label}><h4>{change.label}</h4><div><span>Before</span><Lines text={change.before} other={change.after} empty="Empty" mark="removed"/></div><div className="is-after"><span>In this version</span><Lines text={change.after} other={change.before} empty="Removed" mark="added"/></div></div>)}
                        </div>}
                    <details open={version.first}><summary><span>View full version</span><ChevronDown aria-hidden="true"/></summary>
                        <dl className="pm-resume-history-full">{version.content.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.text}</dd></div>)}</dl>
                    </details>
                </>}
            </li>)}</ol>}
            <div className="pm-resume-builder-actions pm-resume-dialog-footer">
                {!!versions?.length && (confirm === 'clear'
                    ? <><span className="pm-resume-builder-meta">Delete all versions? This cannot be undone.</span><button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={() => setConfirm(null)}>Keep</button><button type="button" className="pm-button" disabled={busy} onClick={clear}>Delete all</button></>
                    : <button type="button" className="pm-resume-suggest" disabled={busy} onClick={() => setConfirm('clear')}>Clear history</button>)}
                {confirm !== 'clear' && <button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={onClose}>Close</button>}
            </div>
        </DialogContent>
    </Dialog>;
}
