import { Check, LoaderCircle } from 'lucide-react';

/** One submit button that moves through ready, saving and saved without changing width or losing keyboard focus. */
export function SaveButton({ busy, saved, label = 'Save changes', className = 'btn', disabled = false, onSave }: { busy: boolean; saved: boolean; label?: string; className?: string; disabled?: boolean; onSave?: () => void }) {
    const state = busy ? 'saving' : saved ? 'saved' : 'ready';
    return <button type={onSave ? 'button' : 'submit'} disabled={disabled} className={`${className} pm-save-button`} data-state={state} aria-disabled={busy || undefined}
        onClick={event => { if (busy) event.preventDefault(); else onSave?.(); }}>
        <span className="pm-save-face" data-face="ready" aria-hidden={state !== 'ready'}>{label}</span>
        <span className="pm-save-face" data-face="saving" aria-hidden={state !== 'saving'}><LoaderCircle size={17} aria-hidden="true"/>Saving…</span>
        <span className="pm-save-face" data-face="saved" aria-hidden={state !== 'saved'}><Check size={17} strokeWidth={3} aria-hidden="true"/>Saved</span>
    </button>;
}
