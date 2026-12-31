import { applicationUrl } from '@/lib/application-url';
import { imageUploadGuidance, type ImageUploadKind } from '@/components/pm/imageUploadGuidance';
import { shrinkImage } from '@/components/pm/shrinkImage';
import { ImagePlus, UploadCloud, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type Props = {
    imageKind?: ImageUploadKind;
    id: string;
    label: string;
    file: File | null;
    existingUrl?: string | null;
    removeExisting: boolean;
    onChange: (file: File | null, removeExisting: boolean) => void;
    buttonClass: string;
    disabled?: boolean;
    error?: string;
    hint?: string;
    acceptedTypes?: readonly string[];
    maxBytes?: number;
    invalidFileMessage?: string;
    /** Optional replacement preview and reset wording for default-backed assets. */
    fallbackUrl?: string;
    canRemoveExisting?: boolean;
    removeLabel?: string;
    undoLabel?: string;
    selectLabel?: string;
    /** Make a large picture smaller in the browser, so server upload limits do not reject it. */
    shrink?: boolean;
};

/** Select media locally; the parent submits it with its normal form. */
export function ImageUploadField({ imageKind = 'flexible', id, label, file, existingUrl, removeExisting, onChange, buttonClass, disabled, error, hint,
    acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'], maxBytes = 5 * 1024 * 1024,
    invalidFileMessage = 'Choose one JPG, PNG or WebP image up to 5 MB.',
    fallbackUrl, canRemoveExisting = Boolean(existingUrl), removeLabel = 'Remove image', undoLabel = 'Undo removal', selectLabel, shrink = false,
}: Props) {
    const input = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [localError, setLocalError] = useState('');
    const [dragging, setDragging] = useState(false);
    useEffect(() => {
        if (!file) { setPreview(null); setLocalError(''); return; }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);
    const image = file ? preview : removeExisting ? fallbackUrl : existingUrl;
    const message = localError || error;
    async function select(files: FileList | null) {
        if (disabled || !files?.length) return;
        const single = files.length === 1;
        const next = shrink ? await shrinkImage(files[0]) : files[0];
        if (!single || !acceptedTypes.includes(next.type) || next.size > maxBytes || next.size === 0) {
            setLocalError(invalidFileMessage);
            return;
        }
        setLocalError('');
        onChange(next, false);
    }
    return <div className="pm-image-upload" role="group" aria-labelledby={`${id}-label`}>
        <div id={`${id}-label`} className="pm-image-upload-label">{label}</div>
        <div className={`pm-image-upload-zone${dragging ? ' is-dragging' : ''}`} onDragOver={e => { e.preventDefault(); if (!disabled) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); void select(e.dataTransfer.files); }}>
            {image ? <img className="pm-image-upload-preview" src={applicationUrl(image)} alt={`${label} preview`}/> : <div className="pm-image-upload-placeholder"><ImagePlus aria-hidden="true"/><span>{removeExisting ? 'Image will be removed when saved' : 'No image selected'}</span></div>}
            <div className="pm-image-upload-info">
                <strong>{file ? file.name : removeExisting && fallbackUrl ? 'Default image (pending save)' : image ? 'Current image' : 'Drag and drop an image here'}</strong>
                <small id={`${id}-hint`}>{hint ?? 'JPG, PNG or WebP · Up to 5 MB · Max 6000 × 6000 pixels'} · {imageUploadGuidance[imageKind]}</small>
                <input ref={input} id={id} type="file" hidden accept={acceptedTypes.join(',')} disabled={disabled} onChange={e => { void select(e.target.files); e.target.value = ''; }}/>
                <div className="pm-image-upload-actions">
                    <button className={buttonClass} type="button" disabled={disabled} aria-describedby={`${id}-hint${message ? ` ${id}-error` : ''}`} onClick={() => input.current?.click()}><UploadCloud aria-hidden="true"/>{selectLabel ?? (image ? 'Replace image' : 'Choose image')}</button>
                    {file ? <button className={buttonClass} type="button" disabled={disabled} onClick={() => { setLocalError(''); onChange(null, false); }}><X aria-hidden="true"/>Clear selection</button> : removeExisting ? <button className={buttonClass} type="button" disabled={disabled} onClick={() => { setLocalError(''); onChange(null, false); }}>{undoLabel}</button> : image && canRemoveExisting ? <button className={buttonClass} type="button" disabled={disabled} onClick={() => { setLocalError(''); onChange(null, true); }}><X aria-hidden="true"/>{removeLabel}</button> : null}
                </div>
            </div>
        </div>
        {message && <p className="pm-image-upload-error" id={`${id}-error`} role="alert">{message}</p>}
    </div>;
}
