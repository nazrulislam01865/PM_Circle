import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, LoaderCircle, Minimize2, SlidersHorizontal, Undo2 } from 'lucide-react';
import { defaultResumeLayout, fitSteps, type ResumeLayout } from './resumeLayout';
import type { ResumeLayoutControl } from './useResumeLayout';

export type ResumeSectionLength = { id: string; title: string; pages: number };
const choices = {
    pages: { title: 'Page goal', options: [['1', '1 page'], ['2', '2 pages'], ['3', '3 pages'], ['0', 'No limit']] },
    spacing: { title: 'Spacing', options: [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['compact', 'Compact'], ['tight', 'Tight']] },
    headings: { title: 'Heading size', options: [['large', 'Large'], ['medium', 'Medium'], ['small', 'Small']] },
    margins: { title: 'Page margins', options: [['wide', 'Wide'], ['normal', 'Normal'], ['narrow', 'Narrow']] },
};

/** Page count against the member's goal and one-tap fitting. The settings float over the résumé instead of pushing it down. */
export function ResumeLengthBar({ control, pages, longest, disabled = false, onFit, onSection }: { control: ResumeLayoutControl; pages: number; longest: ResumeSectionLength[]; disabled?: boolean; onFit: () => void; onSection?: (id: string) => void }) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const id = useId();
    const { value, status } = control;
    const over = value.pages > 0 && pages > value.pages;
    const canFit = over && fitSteps(value).length > 0;
    const set = (key: keyof ResumeLayout, next: string) => control.change({ ...value, [key]: key === 'pages' ? Number(next) : next } as ResumeLayout);
    useEffect(() => {
        if (!open) return;
        const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);
    return <div className="pm-resume-length" ref={root}>
        <button ref={trigger} type="button" className={`pm-resume-length-toggle${over ? ' is-over' : ''}`} aria-expanded={open} aria-controls={id} title="Page length and layout" onClick={() => setOpen(old => !old)}>
            <SlidersHorizontal aria-hidden="true"/><strong role="status">{pages === 1 ? '1 page' : `${pages} pages`}</strong><span className="pm-resume-length-word">Layout</span><ChevronDown aria-hidden="true"/>
        </button>
        {canFit && <button type="button" className="career-primary" disabled={disabled} onClick={onFit}><Minimize2 aria-hidden="true"/>{value.pages === 1 ? 'Fit to 1 page' : `Fit to ${value.pages} pages`}</button>}
        {control.canUndo && <button type="button" className="career-secondary" disabled={disabled} onClick={control.undo}><Undo2 aria-hidden="true"/>Undo</button>}
        {open && <div className="pm-resume-length-panel" id={id} role="group" aria-label="Résumé layout">
            {over && !canFit && <div className="pm-resume-length-advice">
                <p>The layout is as tight as it can be while staying readable. Shorten the longest sections to remove a page:</p>
                <ul>{longest.map(section => <li key={section.id}>{onSection
                    ? <button type="button" className="career-secondary" disabled={disabled} onClick={() => { setOpen(false); onSection(section.id); }}><span>{section.title}</span><small>{`${section.pages} of a page`}</small></button>
                    : <span><span>{section.title}</span> <small>{`${section.pages} of a page`}</small></span>}</li>)}</ul>
            </div>}
            {(Object.keys(choices) as (keyof typeof choices)[]).map(key => <div key={key} className="pm-resume-length-choice" role="group" aria-labelledby={`${id}-${key}`}>
                <span id={`${id}-${key}`}>{choices[key].title}</span>
                <div>{choices[key].options.map(([option, title]) => <button key={option} type="button" aria-pressed={String(value[key]) === option} disabled={disabled} onClick={() => set(key, option)}>{title}</button>)}</div>
            </div>)}
            <div className="pm-resume-length-foot">
                <p>Used in the preview, PDF and Word. Body text stays at 10 pt so it is easy to read.</p>
                <span role="status">{status === 'saving' ? <><LoaderCircle className="pm-activity-spin" aria-hidden="true"/>Saving…</> : status === 'saved' ? 'Saved' : null}</span>
                {status === 'error' && <span role="alert" className="pm-error">Not saved. <button type="button" className="career-secondary" onClick={control.retry}>Try again</button></span>}
                <button type="button" className="career-secondary" disabled={disabled || (Object.keys(choices) as (keyof typeof choices)[]).every(key => value[key] === defaultResumeLayout[key])} onClick={() => control.change({ ...defaultResumeLayout, order: value.order, columns: value.columns })}>Reset</button>
            </div>
        </div>}
    </div>;
}

