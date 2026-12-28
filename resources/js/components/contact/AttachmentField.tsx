import { Paperclip, X } from 'lucide-react';
import { useRef, useState } from 'react';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_BYTES = 5 * 1024 * 1024;

/** One optional file, with the allowed types and size written beside the button. */
export function AttachmentField({ id, file, onChange, error, disabled }: { id: string; file: File | null; onChange: (file: File | null) => void; error?: string; disabled?: boolean }) {
    const input = useRef<HTMLInputElement>(null);
    const [rejected, setRejected] = useState(false);
    const message = rejected ? 'Choose one JPG, PNG, WebP or PDF file up to 5 MB.' : error;
    function select(next?: File) {
        if (!next) return;
        const bad = !TYPES.includes(next.type) || next.size === 0 || next.size > MAX_BYTES;
        setRejected(bad);
        if (!bad) onChange(next);
    }
    return <div className="pm-attachment" role="group" aria-labelledby={`${id}-label`}>
        <span id={`${id}-label`} className="pm-attachment-label">Attachment</span>
        <div className="pm-attachment-row">
            <input ref={input} id={id} type="file" hidden accept={TYPES.join(',')} disabled={disabled} onChange={e => { select(e.target.files?.[0]); e.target.value = ''; }}/>
            <button type="button" className="btn outline pm-attachment-button" disabled={disabled} aria-describedby={`${id}-hint`} onClick={() => input.current?.click()}><Paperclip size={16} aria-hidden="true"/>Add attachment</button>
            <span id={`${id}-hint`} className="pm-attachment-hint">Optional · JPG, PNG, WebP or PDF · Max 5 MB</span>
        </div>
        {file && <p className="pm-attachment-file"><span translate="no">{file.name}</span><button type="button" disabled={disabled} aria-label="Remove attachment" onClick={() => onChange(null)}><X size={16} aria-hidden="true"/></button></p>}
        {message && <p className="pm-error" role="alert">{message}</p>}
    </div>;
}
