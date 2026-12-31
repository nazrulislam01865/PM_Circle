import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import type { AcsDraft, AcsLesson, AcsLessonVisual } from '@/types/ai-courses';
import { Fragment, useState, type ReactNode } from 'react';
import { AcsButton, AcsState, AcsTag } from '../AcsPrimitives';
import { AiEditPanel } from './AiEditPanel';
import { LessonPicture, LessonPicturesOff, pictureLabel, pictureMaking, useVisualDecision } from './LessonPicturesPanel';
import { SectionEditor, SectionHead, type SectionKey } from './SectionEditor';

const labels: Record<AcsLessonVisual['kind'], string> = {
    table: 'Table', chart: 'Bar chart', flow: 'Process', stat: 'Statistic', picture: 'Picture', image: 'Picture',
};

const tidy = (text: string) => text.replace(/\r\n/g, '\n').split('\n').map((line) => line.trimEnd()).join('\n');

/** The reading as learners will see it. Each visual is decided, and each part edited, where it stands. */
export function ReviewReading({ draft, lesson, canDecide, canGenerate, canEdit, warning }: {
    draft: AcsDraft; lesson: AcsLesson; canDecide: boolean; canGenerate: boolean; canEdit: boolean; warning?: string | null;
}) {
    const [editing, setEditing] = useState<SectionKey | null>(null);
    /** The part open in "Edit with AI", or 'reading' for all of it. */
    const [asking, setAsking] = useState<string | null>(null);
    const { busy, error, decide } = useVisualDecision(draft.id, lesson.id);
    const content = lesson.content;
    if (!content) return <p>No lesson content yet.</p>;
    // On a live or approved course every lesson is already marked reviewed, and its pictures can still be changed.
    const deciding = canDecide && (!lesson.reviewed || draft.stage === 'approved' || draft.stage === 'published');
    const waiting = lesson.visuals.filter((visual) => !visual.approved && visual.kind !== 'picture');

    const frame = (visual: AcsLessonVisual) => {
        const picture = lesson.pictures.find((item) => item.target === visual.target);
        const making = pictureMaking(picture);
        const missing = visual.kind === 'picture';
        // A picture AI made can be rejected and made again in the same place; anything else is taken out.
        const out = picture && !missing ? 'reject' as const : 'remove' as const;
        const outLabel = out === 'reject' ? 'Reject' : 'Remove';
        const label = labels[visual.kind];
        const change = picture && (
            <LessonPicture picture={picture} draftId={draft.id} lessonId={lesson.id} hideImage={!missing}
                canGenerate={canGenerate && !!draft.cover?.enabled} canRestore={canGenerate} />
        );
        return (
            <section className={`pm-acs-visual${visual.approved ? ' is-approved' : ''}`} aria-label={`${label} in ${visual.section}`}>
                <header>
                    <span className="pm-acs-visual-name">
                        <b>{label}</b>
                        <AcsTag tone={visual.approved ? 'green' : 'ink'}>
                            {pictureLabel(picture, visual)}
                        </AcsTag>
                    </span>
                    {deciding && (
                        <span className="pm-acs-visual-tools">
                            <AcsButton disabled={busy !== '' || picture?.status === 'running' || (making && !missing)} onClick={() => decide(out, [visual])}
                                aria-label={`${outLabel} ${label.toLowerCase()} from ${visual.section}`}>
                                {outLabel}
                            </AcsButton>
                            {!visual.approved && !missing && (
                                <AcsButton variant="primary" disabled={busy !== '' || making} onClick={() => decide('approve', [visual])}
                                    aria-label={`Approve ${label.toLowerCase()} in ${visual.section}`}>
                                    {busy === visual.id ? 'Saving…' : 'Approve'}
                                </AcsButton>
                            )}
                        </span>
                    )}
                </header>
                {!missing && <LessonFormattedText text={visual.source} />}
                {missing ? change : change && (
                    <details className="pm-acs-visual-change">
                        <summary>Edit, regenerate or go back</summary>
                        {change}
                    </details>
                )}
            </section>
        );
    };

    // Cut each section's text where its visuals stand, so every one is decided in context.
    const placed = new Set<string>();
    const sections = content.blocks.map((block) => {
        const text = tidy(block.text);
        const found = lesson.visuals
            .filter((visual) => !placed.has(visual.id) && visual.section === block.title)
            .map((visual) => ({ visual, at: text.indexOf(tidy(visual.source)) }))
            .filter((item) => item.at >= 0)
            .sort((a, b) => a.at - b.at);
        const parts: ReactNode[] = [];
        let from = 0;
        const words = (end: number) => {
            const piece = text.slice(from, end).trim();
            if (piece) parts.push(<LessonFormattedText key={`text-${from}`} text={piece} />);
        };
        for (const { visual, at } of found) {
            if (at < from) continue;
            words(at);
            placed.add(visual.id);
            parts.push(<Fragment key={visual.id}>{frame(visual)}</Fragment>);
            from = at + tidy(visual.source).length;
        }
        words(text.length);
        return parts;
    });
    const loose = lesson.visuals.filter((visual) => !placed.has(visual.id));
    // One part is edited at a time, so an open change is never lost behind another one.
    const free = canEdit && editing === null && asking === null;
    const edit = (key: SectionKey) => free ? () => setEditing(key) : undefined;
    const ask = (key: string, filled = true) => free && canGenerate && filled ? () => setAsking(key) : undefined;
    const panel = (key: string) => asking === key && (
        <AiEditPanel draftId={draft.id} lesson={lesson} start={key} warning={warning} onClose={() => setAsking(null)} />
    );
    const editor = editing !== null && (
        <SectionEditor key={String(editing)} draftId={draft.id} lesson={lesson} section={editing} warning={warning} onClose={() => setEditing(null)} />
    );

    return (
        <div className="pm-acs-reading">
            {waiting.length > 0 && canDecide && (
                <div className="pm-acs-reading-notice" role="status">
                    <span>
                        <b>{waiting.length} {waiting.length === 1 ? 'visual' : 'visuals'} to check</b>
                        <small className="pm-acs-small">AI added {waiting.length === 1 ? 'it' : 'them'}. Learners see only what you approve.</small>
                    </span>
                    {waiting.length > 1 && (
                        <AcsButton disabled={busy !== ''} onClick={() => decide('approve', waiting)}>
                            {busy === 'all' ? 'Saving…' : `Approve all ${waiting.length}`}
                        </AcsButton>
                    )}
                </div>
            )}
            {lesson.visuals.some((visual) => visual.kind === 'picture') && <LessonPicturesOff draft={draft} />}
            {error && <AcsState tone="warning" role="alert">{error}</AcsState>}
            {ask('reading') && (
                <div className="pm-acs-reading-notice pm-acs-ai-offer">
                    <span>
                        <b>Change this lesson with AI</b>
                        <small className="pm-acs-small">Say what you want different. You check it before it is saved.</small>
                    </span>
                    <AcsButton onClick={ask('reading')}>Edit with AI</AcsButton>
                </div>
            )}
            {panel('reading')}
            <p><b>Outcome:</b> {lesson.outcome}</p>
            {editing === 'readingHeading' ? editor : content.readingHeading && (
                <>
                    <SectionHead name="reading heading" onEdit={edit('readingHeading')} onAi={ask('reading_heading')}><h3>{content.readingHeading}</h3></SectionHead>
                    {panel('reading_heading')}
                </>
            )}
            {content.blocks.map((block, index) => (
                <Fragment key={index}>
                    {editing === index ? editor : (
                        <>
                            <SectionHead name={block.title} onEdit={edit(index)} onAi={ask(`block-${index}`, !!block.text.trim())}><h4>{block.title}</h4></SectionHead>
                            {panel(`block-${index}`)}
                            {sections[index]}
                        </>
                    )}
                </Fragment>
            ))}
            {loose.map((visual) => <Fragment key={visual.id}>{frame(visual)}</Fragment>)}
            {editing === 'takeaways' ? editor : (
                <>
                    <SectionHead name="key takeaways" onEdit={edit('takeaways')} onAi={ask('takeaways', content.takeaways.length > 0)}><h4>Key takeaways</h4></SectionHead>
                    {panel('takeaways')}
                    <ul>{content.takeaways.map((item, index) => <li key={index}>{item}</li>)}</ul>
                </>
            )}
            {editing === 'example' ? editor : content.example && (
                <>
                    <SectionHead name="example" onEdit={edit('example')} onAi={ask('example')}><h4>Example</h4></SectionHead>
                    {panel('example')}
                    <LessonFormattedText text={content.example} />
                </>
            )}
            {editing === 'whenToApply' ? editor : content.whenToApply && (
                <>
                    <SectionHead name="when to apply" onEdit={edit('whenToApply')} onAi={ask('when_to_apply')}><h4>When to apply</h4></SectionHead>
                    {panel('when_to_apply')}
                    <LessonFormattedText text={content.whenToApply} />
                </>
            )}
        </div>
    );
}
