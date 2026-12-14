import { Bookmark } from 'lucide-react';

/** The same Save/Saved action for scenario and insight cards and details. */
export function SaveContentAction({ saved, busy, onToggle, subject, className = 'pm-home-action', iconSize = 16 }: {
    saved: boolean; busy: boolean; onToggle: () => void; subject: string; className?: string; iconSize?: number;
}) {
    return <button type="button" disabled={busy} className={`${className} pm-save-content-action${iconSize === 15 ? ' pm-save-content-action--compact' : ''}${saved ? ' is-selected' : ''}`.trim()}
        aria-pressed={saved} aria-label={saved ? `Remove saved ${subject}` : `Save ${subject}`} onClick={onToggle}>
        <Bookmark size={iconSize} fill={saved ? 'currentColor' : 'none'} aria-hidden="true"/><span>{saved ? 'Saved' : 'Save'}</span>
    </button>;
}
