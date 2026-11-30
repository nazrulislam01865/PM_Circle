import { Trash2 } from 'lucide-react';
import { useRef, useState, type RefObject } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export function ClearHistoryDialog({ open, busy, error, onClose, onConfirm, trigger }: {
    open: boolean; busy: boolean; error: string | null; onClose: () => void; onConfirm: (confirmation: string) => void;
    trigger: RefObject<HTMLButtonElement | null>;
}) {
    const [confirmation, setConfirmation] = useState('');
    const input = useRef<HTMLInputElement>(null);
    const dismiss = () => { if (!busy) { setConfirmation(''); onClose(); } };
    return <Dialog open={open} onOpenChange={next => { if (!next) dismiss(); }}>
        <DialogContent className="pm-guide-public-shell pm-activity-clear-dialog" showCloseButton={false}
            onOpenAutoFocus={event => { event.preventDefault(); setConfirmation(''); input.current?.focus(); }}
            onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }}
            onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
            onPointerDownOutside={event => event.preventDefault()}>
            <DialogTitle className="pm-activity-clear-dialog-title"><span className="pm-activity-clear-icon"><Trash2 aria-hidden="true"/></span>Clear activity history?</DialogTitle>
            <DialogDescription className="pm-activity-clear-description">This clears past entries from your Activity Log. Admin audit records, posts, comments, and exam results are kept.</DialogDescription>
            <form className="pm-activity-clear-form" onSubmit={event => { event.preventDefault(); if (confirmation === 'CLEAR' && !busy) onConfirm(confirmation); }}>
                <div className="pm-activity-clear-field">
                    <label htmlFor="activity-clear-confirmation" className="pm-guide-field-label">Type CLEAR to confirm</label>
                    <input ref={input} id="activity-clear-confirmation" className="pm-guide-control" placeholder="Type CLEAR" value={confirmation}
                        autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={32} disabled={busy}
                        onChange={event => setConfirmation(event.target.value)} onPaste={event => event.preventDefault()}
                        onDrop={event => event.preventDefault()} aria-describedby={error ? 'activity-clear-hint activity-clear-error' : 'activity-clear-hint'}/>
                    <p id="activity-clear-hint" className="pm-activity-clear-hint">Paste is disabled.</p>
                </div>
                {error && <p role="alert" id="activity-clear-error" className="pm-activity-clear-error">{error}</p>}
                <div className="pm-activity-clear-actions">
                    <button type="button" className="pm-guide-button is-outline pm-activity-clear-cancel" disabled={busy} onClick={dismiss}>Cancel</button>
                    <button type="submit" className="pm-guide-button pm-activity-clear-submit" disabled={busy || confirmation !== 'CLEAR'}>{busy ? 'Clearing…' : 'Clear history'}</button>
                </div>
            </form>
        </DialogContent>
    </Dialog>;
}
