import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, GripVertical, LayoutList } from 'lucide-react';
import { moveResumePart, type ResumeColumn } from './resumeLayout';
import type { ResumeLayoutControl } from './useResumeLayout';

export type ResumePart = { id: string; title: string; column: ResumeColumn };

/** Lets a member put the parts of their résumé where they want them, by dragging or with one-tap buttons. */
export function ResumeArrangePanel({ control, parts, order, twoColumns, disabled = false }: { control: ResumeLayoutControl; parts: ResumePart[]; order: string[]; twoColumns: boolean; disabled?: boolean }) {
    const [open, setOpen] = useState(false);
    const [dragging, setDragging] = useState<string | null>(null);
    const [message, setMessage] = useState('');
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const focus = useRef<string | null>(null);
    const stopDrag = useRef<(() => void) | null>(null);
    const id = useId();
    const latest = useRef({ control, order, parts });
    latest.current = { control, order, parts };
    const moved = !!control.value.order?.length || Object.keys(control.value.columns ?? {}).length > 0;

    /** Puts a part in a column, before or after another part. */
    const place = (part: string, column: ResumeColumn, target: string | null, after: boolean) => {
        const now = latest.current;
        const current = now.parts.find(item => item.id === part);
        if (!current) return;
        const next = target === null ? now.order : moveResumePart(now.order, part, target, after);
        const columnChanged = twoColumns && current.column !== column;
        if (!columnChanged && next.join() === now.order.join()) return;
        now.control.change({ ...now.control.value, order: next, columns: columnChanged ? { ...now.control.value.columns, [part]: column } : now.control.value.columns });
    };
    const step = (part: ResumePart, by: -1 | 1, control: string) => {
        const group = parts.filter(item => item.column === part.column);
        const other = group[group.findIndex(item => item.id === part.id) + by];
        if (!other) return;
        focus.current = `${part.id}:${control}`;
        place(part.id, part.column, other.id, by > 0);
        setMessage(`${part.title}: ${by < 0 ? 'moved up' : 'moved down'}`);
    };
    const swap = (part: ResumePart, control: string) => {
        focus.current = `${part.id}:${control}`;
        const column = part.column === 'side' ? 'main' : 'side';
        place(part.id, column, null, true);
        setMessage(`${part.title}: ${column === 'side' ? 'moved to the side column' : 'moved to the main column'}`);
    };
    const keys = (part: ResumePart) => (event: KeyboardEvent) => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') step(part, event.key === 'ArrowUp' ? -1 : 1, 'grip');
        else if (twoColumns && ((event.key === 'ArrowLeft' && part.column === 'main') || (event.key === 'ArrowRight' && part.column === 'side'))) swap(part, 'grip');
        else return;
        event.preventDefault();
    };
    // Listens on the window because a row that changes column is drawn again, which would drop pointer capture.
    const drag = (part: string) => (event: PointerEvent) => {
        if (disabled || event.button !== 0) return;
        event.preventDefault();
        setDragging(part);
        const move = (pointer: globalThis.PointerEvent) => {
            const under = document.elementFromPoint(pointer.clientX, pointer.clientY);
            const list = under?.closest<HTMLElement>('[data-arrange-column]');
            if (!list || !root.current?.contains(list)) return;
            const column = list.dataset.arrangeColumn as ResumeColumn;
            const row = under?.closest<HTMLElement>('[data-arrange-id]');
            if (row?.dataset.arrangeId === part) return;
            const box = row?.getBoundingClientRect();
            place(part, column, row?.dataset.arrangeId ?? null, !!box && pointer.clientY > box.top + box.height / 2);
        };
        const stop = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop);
            stopDrag.current = null; setDragging(null);
        };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop);
        stopDrag.current = stop;
    };
    useEffect(() => () => stopDrag.current?.(), []);
    // Keyboard users stay on the part they just moved.
    useEffect(() => {
        if (!focus.current) return;
        const [part, name] = focus.current.split(':');
        focus.current = null;
        const row = root.current?.querySelector(`[data-arrange-id="${part}"]`);
        const button = row?.querySelector<HTMLButtonElement>(`[data-arrange-button="${name}"]`);
        (button && !button.disabled ? button : row?.querySelector<HTMLButtonElement>('[data-arrange-button="grip"]'))?.focus();
    });
    useEffect(() => {
        if (!open) return;
        const outside = (event: globalThis.PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
        const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);

    const list = (column: ResumeColumn, title?: string) => {
        const group = twoColumns ? parts.filter(part => part.column === column) : parts;
        return <div className="pm-resume-arrange-column">
            {title && <strong>{title}</strong>}
            <ul data-arrange-column={column} aria-label={title ?? 'Section order'}>
                {group.map((part, index) => <li key={part.id} data-arrange-id={part.id} className={dragging === part.id ? 'is-dragging' : undefined}>
                    <button type="button" className="pm-resume-arrange-grip" data-arrange-button="grip" aria-label={`Drag ${part.title}, or use the arrow keys`} disabled={disabled} onPointerDown={drag(part.id)} onKeyDown={keys(part)}><GripVertical aria-hidden="true"/></button>
                    <span>{part.title}</span>
                    <button type="button" data-arrange-button="up" aria-label={`Move ${part.title} up`} title="Move up" disabled={disabled || index === 0} onClick={() => step(part, -1, 'up')}><ArrowUp aria-hidden="true"/></button>
                    <button type="button" data-arrange-button="down" aria-label={`Move ${part.title} down`} title="Move down" disabled={disabled || index === group.length - 1} onClick={() => step(part, 1, 'down')}><ArrowDown aria-hidden="true"/></button>
                    {twoColumns && <button type="button" data-arrange-button="swap" aria-label={column === 'side' ? `Move ${part.title} to the main column` : `Move ${part.title} to the side column`} title={column === 'side' ? 'Move to main column' : 'Move to side column'} disabled={disabled} onClick={() => swap(part, 'swap')}>{column === 'side' ? <ArrowRight aria-hidden="true"/> : <ArrowLeft aria-hidden="true"/>}</button>}
                </li>)}
                {!group.length && <li className="pm-resume-arrange-empty">Drop a section here</li>}
            </ul>
        </div>;
    };
    return <div className="pm-resume-length pm-resume-arrange" ref={root}>
        <button ref={trigger} type="button" className="pm-resume-length-toggle" aria-expanded={open} aria-controls={id} title="Arrange sections" aria-label="Arrange sections" onClick={() => setOpen(old => !old)}>
            <LayoutList aria-hidden="true"/><span className="pm-resume-arrange-word">Arrange</span><ChevronDown aria-hidden="true"/>
        </button>
        {open && <div className="pm-resume-length-panel pm-resume-arrange-panel" id={id} role="group" aria-label="Arrange sections">
            <p>Drag a section, or use its arrows. Your name and contacts stay at the top.</p>
            {twoColumns ? <>{list('side', 'Side column')}{list('main', 'Main column')}</> : list('main')}
            <div className="pm-resume-length-foot">
                <p>Used in the preview, PDF and Word.</p>
                {control.status === 'error' && <span role="alert" className="pm-error">Not saved. <button type="button" className="career-secondary" onClick={control.retry}>Try again</button></span>}
                <span role="status">{control.status === 'saving' ? 'Saving…' : control.status === 'saved' ? 'Saved' : null}</span>
                <button type="button" className="career-secondary" disabled={disabled || !moved} onClick={() => control.change({ ...control.value, order: [], columns: {} })}>Reset order</button>
            </div>
            <span className="sr-only" aria-live="polite">{message}</span>
        </div>}
    </div>;
}
