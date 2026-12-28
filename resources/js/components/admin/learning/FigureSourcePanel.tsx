import { Trash2 } from 'lucide-react';

/** Changes the saved lines of the figure selected in the lesson editor. */
export function FigureSourcePanel({ source, onChange, onUpdate, onRemove }: { source: string; onChange: (source: string) => void; onUpdate: () => void; onRemove: () => void }) {
    return (
        <div className="pm-rich-image-controls" role="group" aria-label="Selected figure">
            <label className="pm-admin-field pm-rich-figure-source">
                <span>Figure content. Parts are separated by |</span>
                <textarea rows={Math.min(10, source.split('\n').length + 1)} value={source} onChange={(event) => onChange(event.target.value)} />
            </label>
            <button type="button" className="pm-admin-button pm-admin-button-primary" onClick={onUpdate}>Update figure</button>
            <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={onRemove}><Trash2 size={16} aria-hidden="true" /> Remove figure</button>
        </div>
    );
}
