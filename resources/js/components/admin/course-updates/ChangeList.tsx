import { ChevronDown } from 'lucide-react';
import { useMemo } from 'react';
import { AcsTag } from '../ai-courses/AcsPrimitives';
import { count, type ChangeCounts, type ChangeKind, type ChangePart, type FieldChange, type LessonChange } from './types';
import { wordDiff, type DiffRun } from './wordDiff';

const names: Record<ChangeKind, string> = {
    new: 'New', updated: 'Changed', small: 'Small fix', pictures: 'Picture changed', removed: 'Removed', same: 'Same',
};

export function ChangeTag({ kind, moved = false }: { kind?: ChangeKind; moved?: boolean }) {
    if (!kind || (kind === 'same' && !moved)) return null;
    return <AcsTag tone={kind === 'new' ? 'green' : kind === 'updated' ? undefined : 'ink'}>{kind === 'same' ? 'Moved' : names[kind]}</AcsTag>;
}

/** "2 new lessons · 1 changed lesson · 1 removed lesson" */
export function changeSummary(counts: ChangeCounts, fields: number): string {
    return [
        counts.new && count(counts.new, 'new lesson'),
        counts.updated && count(counts.updated, 'changed lesson'),
        counts.removed && count(counts.removed, 'removed lesson'),
        counts.small && count(counts.small, 'lesson with small fixes', 'lessons with small fixes'),
        counts.pictures && count(counts.pictures, 'lesson with new pictures', 'lessons with new pictures'),
        counts.moved && count(counts.moved, 'moved lesson'),
        fields && count(fields, 'course detail'),
    ].filter(Boolean).join(' · ');
}

function Side({ label, runs, mark: Mark, empty }: { label: string; runs: DiffRun[]; mark: 'del' | 'ins'; empty: string }) {
    return (
        <div className={`pm-acs-cu-side is-${Mark}`}>
            <small>{label}</small>
            <p>{runs.some((run) => run.text) ? runs.map((run, index) => run.changed ? <Mark key={index}>{run.text}</Mark> : <span key={index}>{run.text}</span>) : <em>{empty}</em>}</p>
        </div>
    );
}

function Part({ part }: { part: ChangePart }) {
    const diff = useMemo(() => wordDiff(part.before, part.after), [part.before, part.after]);
    return (
        <li>
            <h4>{part.label} <ChangeTag kind={part.kind} /></h4>
            {part.kind === 'pictures'
                ? <p className="pm-acs-small">Only the picture changed. Learners get no badge for this.</p>
                : <div className="pm-acs-cu-sides">
                    <Side label="Before" runs={diff.before} mark="del" empty="Not there before" />
                    <Side label="After" runs={diff.after} mark="ins" empty="Taken out" />
                </div>}
        </li>
    );
}

function Row({ title, meta, kind, moved, parts, note }: { title: string; meta?: string; kind: ChangeKind; moved?: boolean; parts: ChangePart[]; note?: string }) {
    const head = <><span><b>{title}</b>{meta && <small>{meta}</small>}</span><span className="pm-acs-cu-tags"><ChangeTag kind={kind} />{moved && <AcsTag tone="ink">Moved</AcsTag>}</span></>;
    if (!parts.length) return <li className="pm-acs-cu-row"><div>{head}</div>{note && <p className="pm-acs-small">{note}</p>}</li>;
    return (
        <li className="pm-acs-cu-row">
            <details>
                <summary>{head}<ChevronDown size={18} aria-hidden="true" /></summary>
                <ul className="pm-acs-cu-parts">{parts.map((part, index) => <Part key={index} part={part} />)}</ul>
            </details>
        </li>
    );
}

/** Everything that differs, one line per lesson; opening a line shows the text before and after. */
export function ChangeList({ fields, lessons }: { fields: FieldChange[]; lessons: LessonChange[] }) {
    const changed = lessons.filter((lesson) => lesson.kind !== 'same' || lesson.moved);
    if (!fields.length && !changed.length) return <p>Nothing is different.</p>;
    return (
        <ul className="pm-acs-cu-list">
            {changed.map((lesson, index) => (
                <Row key={`${lesson.uid ?? lesson.title}-${index}`} title={lesson.title} kind={lesson.kind} moved={lesson.moved && lesson.kind !== 'same'} parts={lesson.parts}
                    meta={lesson.position ? `Lesson ${lesson.position}${lesson.section ? ` · ${lesson.section}` : ''}` : lesson.section || undefined}
                    note={lesson.kind === 'new' ? 'A lesson that was not in the course before.'
                        : lesson.kind === 'removed' ? 'Learners no longer see this lesson. Those who worked on it keep their notes and highlights.'
                        : 'Only its place in the course changed.'} />
            ))}
            {fields.map((field) => <Row key={field.key} title={field.label} meta="Course details" kind={field.kind} parts={[field]} />)}
        </ul>
    );
}
