import { useEffect, useId, useState } from 'react';
import { applicationUrl } from '@/lib/application-url';

type Props = { label: string; src?: string; file: File | null; onFile: (file: File | null) => void; onRemove?: () => void; error?: string };
/** Local file selection only; saving uses the current settings form and module authorization. */
export function SectionArtworkPicker({ label, src, file, onFile, onRemove, error }: Props) {
    const id = useId();
    const [preview, setPreview] = useState('');
    const [invalid, setInvalid] = useState('');
    useEffect(() => {
        if (!file) { setPreview(''); return; }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);
    return <div className="pm-admin-field">
        <label htmlFor={id}>{label}</label>
        {(preview || src) && <img src={preview || applicationUrl(src!)} alt={label+' preview'} style={{ maxWidth: 160, maxHeight: 88, objectFit: 'contain' }}/>}
        <input id={id} type="file" accept="image/png,image/jpeg,image/webp" aria-describedby={id+'-hint'} onChange={event => {
            const selected = event.target.files?.[0]; event.target.value = '';
            if (!selected) return;
            if (!['image/png','image/jpeg','image/webp'].includes(selected.type) || selected.size > 2*1024*1024) { setInvalid('Choose a PNG, JPEG or WebP up to 2 MB.'); return; }
            setInvalid(''); onFile(selected);
        }}/>
        <small id={id+'-hint'}>JPG, PNG or WebP; up to 2 MB and 4096 pixels per side. Changes apply when you save.</small>
        {file ? <button type="button" className="pm-admin-button" onClick={()=>{setInvalid('');onFile(null);}}>Cancel selection</button> : src && onRemove && <button type="button" className="pm-admin-button" onClick={onRemove}>Remove custom artwork</button>}
        {(invalid || error) && <small role="alert" className="pm-admin-error">{invalid || error}</small>}
    </div>;
}
