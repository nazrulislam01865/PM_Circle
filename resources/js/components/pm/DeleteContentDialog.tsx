import { applicationUrl } from '@/lib/application-url';
import { Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export type DeleteResult = { deleted: boolean; post_comments_count?: number; thread_retained?: boolean; root_replies_count?: number };
type Kind = 'post' | 'comment' | 'answer' | 'course';
const copy: Record<Kind, { title: string; description: string }> = {
    post: { title: 'Delete this post?', description: 'This removes your post and its discussion from the Community Feed.' },
    comment: { title: 'Delete this comment?', description: 'Your comment will be removed. Any replies will remain.' },
    course: { title: 'Delete this course?', description: 'This removes the course from the library and makes it unavailable to learners. Existing learner records and certificates will be retained.' },
    answer: { title: 'Delete your challenge answer?', description: 'Your answer and its improvement feedback will be removed from your view.' },
};

/** Shared member deletion dialog; never mutate the view until the server confirms success. */
export function DeleteContentDialog({ open, kind, endpoint, description, onClose, onDeleted }: {
    open: boolean; kind: Kind; endpoint: string; description?: string; onClose: () => void; onDeleted?: (result: DeleteResult) => void;
}) {
    const id = useId();
    const [confirmation, setConfirmation] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = useRef(false);
    const input = useRef<HTMLInputElement>(null);
    const cancel = useRef<HTMLButtonElement>(null);
    const typed = kind !== 'comment';
    const dismiss = () => { if (!pending.current) { setConfirmation(''); setError(''); onClose(); } };
    const submit = async () => {
        if (pending.current || (typed && confirmation.trim().toLowerCase() !== 'delete')) return;
        pending.current = true; setBusy(true); setError('');
        let result: DeleteResult | null = null;
        try {
            const response = await fetch(applicationUrl(endpoint), {
                method: 'DELETE', credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
                ...(typed ? { body: JSON.stringify({ confirmation: confirmation.trim() }) } : {}),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || data?.deleted !== true) {
                const retry = response.headers.get('Retry-After');
                throw new Error(response.status === 419 ? 'Session expired. Refresh and try again.' : response.status === 429 ? `Too many requests. Please retry${retry && /^\d+$/.test(retry) ? ` in ${retry} seconds` : ' later'}.` : response.status === 403 ? 'You cannot delete this content.' : response.status === 404 ? 'This content is no longer available. Refresh the page.' : response.status === 409 && kind === 'course' ? 'This course has enrolled learners or retained AI history. Archive it instead.' : response.status === 422 ? 'Type DELETE to confirm (any letter case).' : 'Unable to complete deletion. Please try again.');
            }
            result = data;
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to complete deletion.'); }
        finally { pending.current = false; setBusy(false); }
        if (result) { dismiss(); onDeleted?.(result); }
    };
    return <Dialog open={open} onOpenChange={next => { if (!next) dismiss(); }}>
        <DialogContent className={`pm-guide-public-shell pm-activity-clear-dialog pm-content-confirm-dialog${kind === 'answer' ? ' pm-content-confirm-dialog--answer' : ''}`} showCloseButton={kind === 'answer' && !busy}
            onOpenAutoFocus={event => { event.preventDefault(); setConfirmation(''); setError(''); (typed ? input.current : cancel.current)?.focus(); }}
            onEscapeKeyDown={event => { if (pending.current) event.preventDefault(); }} onPointerDownOutside={event => event.preventDefault()}>
            <DialogTitle className="pm-activity-clear-dialog-title"><span className="pm-activity-clear-icon"><Trash2 aria-hidden="true"/></span>{copy[kind].title}</DialogTitle>
            <DialogDescription className="pm-activity-clear-description">{description ?? copy[kind].description}</DialogDescription>
            <form className="pm-activity-clear-form" onSubmit={event => event.preventDefault()}>
                {typed && <div className="pm-activity-clear-field">
                    <label htmlFor={id} className="pm-guide-field-label">Type DELETE to confirm</label>
                    <input ref={input} id={id} className="pm-guide-control" placeholder="Type DELETE" value={confirmation} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={32} disabled={busy}
                        onChange={event => setConfirmation(event.target.value)} onPaste={event => event.preventDefault()} onDrop={event => event.preventDefault()} aria-describedby={`${id}-hint`}/>
                    <p id={`${id}-hint`} className="pm-activity-clear-hint">Paste is disabled.</p>
                </div>}
                {error && <p role="alert" className="pm-activity-clear-error">{error}</p>}
                <div className="pm-activity-clear-actions">
                    <button ref={cancel} type="button" className="pm-guide-button is-outline pm-activity-clear-cancel" disabled={busy} onClick={dismiss}>Cancel</button>
                    <button type="button" className="pm-guide-button pm-activity-clear-submit" disabled={busy || (typed && confirmation.trim().toLowerCase() !== 'delete')} onClick={() => { void submit(); }}>{busy ? 'Deleting…' : `Delete ${kind}`}</button>
                </div>
            </form>
        </DialogContent>
    </Dialog>;
}
