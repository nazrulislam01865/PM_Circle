import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AcsLesson } from '@/types/ai-courses';
import { AcsTag } from './AcsPrimitives';

/** Lesson status badge, in the prototype's precedence order. */
export function acsLessonBadge(lesson: AcsLesson): {
    label: string;
    tone: 'green' | 'ink';
} {
    if (lesson.reviewed) return { label: 'Reviewed', tone: 'green' };
    if (lesson.starter) return { label: 'Starter · Edit needed', tone: 'ink' };
    if (lesson.content) return { label: 'Needs review', tone: 'ink' };
    return { label: 'Outline', tone: 'ink' };
}

/**
 * Expandable lesson (`details.ac-lesson`). The open state survives Inertia reloads, so a
 * lesson stays open after saving or reviewing it. `focus` opens it and focuses its summary.
 */
export function AcsLessonRow({
    lesson,
    children,
    focus = false,
    action,
}: {
    lesson: AcsLesson;
    children: ReactNode;
    focus?: boolean;
    action?: ReactNode;
}) {
    const [open, setOpen] = useState(focus);
    const summary = useRef<HTMLElement>(null);
    const badge = acsLessonBadge(lesson);

    useEffect(() => {
        if (!focus) return;
        setOpen(true);
        summary.current?.focus();
    }, [focus]);

    const heading = (
        <>
            <span>
                <b>{lesson.title}</b>
                <small>
                    {lesson.minutes} min ·{' '}
                    {lesson.module ||
                        lesson.content?.module ||
                        'Core lessons'}
                </small>
            </span>
            <AcsTag tone={badge.tone}>{badge.label}</AcsTag>
        </>
    );
    if (action) {
        const bodyId = `acs-lesson-review-body-${lesson.id}`;
        return (
            <section className="pm-acs-lesson" id={`acs-lesson-${lesson.id}`}>
                <div className="pm-acs-review-heading">
                    <button type="button" className="pm-acs-review-toggle"
                        aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
                        {heading}
                        <span aria-hidden="true">{open ? '−' : '+'}</span>
                    </button>
                    <div className="pm-acs-review-action">{action}</div>
                </div>
                <div className="pm-acs-lesson-body" id={bodyId} hidden={!open}>{children}</div>
            </section>
        );
    }
    return (
        <details
            className="pm-acs-lesson"
            id={`acs-lesson-${lesson.id}`}
            open={open}
            onToggle={(event) => setOpen(event.currentTarget.open)}
        >
            <summary ref={summary}>
                {heading}
            </summary>
            <div className="pm-acs-lesson-body">{children}</div>
        </details>
    );
}
