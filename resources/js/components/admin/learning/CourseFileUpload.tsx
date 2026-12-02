import { imageUploadGuidance, type ImageUploadKind } from '@/components/pm/imageUploadGuidance';
import { FileText, UploadCloud, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';

type Props = {
    imageKind?: ImageUploadKind;
    label: string;
    file: File | null;
    accept: string;
    maxMb: number;
    formats: string;
    chooseLabel: string;
    onChange: (file: File | null) => void;
    disabled?: boolean;
    error?: string;
};

/** A controlled, accessible single-file picker shared by lesson imports and resources. */
export function CourseFileUpload({ imageKind, label, file, accept, maxMb, formats, chooseLabel, onChange, disabled = false, error }: Props) {
    const id = useId();
    const input = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    const [localError, setLocalError] = useState('');
    const choose = (files: FileList | null) => {
        if (disabled || !files?.length) return;
        const next = files[0];
        const extension = next.name.lastIndexOf('.') > 0 ? next.name.slice(next.name.lastIndexOf('.')).toLowerCase() : '';
        const message = files.length !== 1 ? 'Choose one file at a time.'
            : !accept.split(',').includes(extension) ? `Choose a supported file: ${formats}.`
            : next.size === 0 ? 'The selected file is empty.'
            : next.size > maxMb * 1024 * 1024 ? `The file must be ${maxMb} MB or smaller.` : '';
        setLocalError(message);
        onChange(message ? null : next);
        if (input.current) input.current.value = '';
    };
    const clear = () => { setLocalError(''); onChange(null); if (input.current) input.current.value = ''; };
    const message = localError || error;
    return <div className="pm-admin-field pm-course-file-field">
        <label htmlFor={id} className="pm-course-file-label">{label}</label>
        <div className={`pm-course-file-drop${dragging && !disabled ? ' is-dragging' : ''}${file ? ' has-file' : ''}`} aria-disabled={disabled || undefined}
            onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'; if (!disabled) setDragging(true); }}
            onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
            onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files); }}>
            <input ref={input} id={id} className="pm-course-file-input" type="file" accept={accept} tabIndex={-1} disabled={disabled} aria-describedby={`${id}-hint${message ? ` ${id}-error` : ''}`} aria-invalid={!!message || undefined} onChange={event => choose(event.target.files)}/>
            {file ? <div className="pm-course-file-selection">
                <FileText size={24} aria-hidden="true"/>
                <div className="pm-course-file-name" role="status"><strong>{file.name}</strong><small>{file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.ceil(file.size / 1024))} KB`}</small></div>
                <div className="pm-course-file-actions"><button type="button" className="pm-admin-button" disabled={disabled} onClick={() => input.current?.click()}>Replace file</button><button type="button" className="pm-admin-button" disabled={disabled} onClick={clear} aria-label="Remove selected file"><X size={16} aria-hidden="true"/> Remove</button></div>
            </div> : <div className="pm-course-file-empty">
                <UploadCloud size={28} aria-hidden="true"/>
                <strong>Drag and drop a file here</strong>
                <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={disabled} onClick={() => input.current?.click()}>{chooseLabel}</button>
            </div>}
            <small id={`${id}-hint`} className="pm-admin-meta">{formats} · Up to {maxMb} MB{imageKind && ` · ${imageUploadGuidance[imageKind]}`}</small>
        </div>
        {message && <small id={`${id}-error`} className="pm-admin-error" role="alert">{message}</small>}
    </div>;
}
