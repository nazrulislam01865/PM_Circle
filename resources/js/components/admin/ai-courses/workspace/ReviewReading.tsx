import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import type { AcsDraft, AcsLesson, AcsLessonVisual } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { Fragment, useState, type ReactNode } from 'react';
import { AcsButton, AcsState, AcsTag } from '../AcsPrimitives';
import { acsUrl } from '../routes';
import { LessonPicture, LessonPicturesOff } from './LessonPicturesPanel';
import { stay } from './types';

const labels: Record<AcsLessonVisual['kind'], string> = {
    table: 'Table', chart: 'Bar chart', flow: 'Process', stat: 'Statistic', picture: 'Picture', image: 'Picture',
};

const tidy = (text: string) => text.replace(/\r\n/g, '\n').split('\n').map((line) => line.trimEnd()).join('\n');

/** The reading as learners will see it, with each visual framed where it stands and decided there. */
export function ReviewReading({ draft, lesson, canDecide, canGenerate }: { draft: AcsDraft; lesson: AcsLesson; canDecide: boolean; canGenerate: boolean }) {
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const content = lesson.content;
    if (!content) return <p>No lesson content yet.</p>;
    const open = draft.stage !== 'approved' && draft.stage !== 'published';
    const deciding = canDecide && open && !lesson.reviewed;
    const waiting = lesson.visuals.filter((visual) => !visual.approved && visual.kind !== 'picture');
    const decide = (action: 'approve' | 'remove', visuals: AcsLessonVisual[]) => {
        setError('');
        router.post(acsUrl.lessonVisuals(draft.id, lesson.id), { action, visuals: visuals.map((visual) => visual.id) }, {
            ...stay,
            onStart: () => setBusy(visuals.length > 1 ? 'all' : visuals[0].id),
            onError: (errors) => setError(String(errors.visual ?? Object.values(errors)[0] ?? 'Could not save your decision.')),
            onFinish: () => setBusy(''),
        });
    };

    const frame = (visual: AcsLessonVisual) => {
        const picture = lesson.pictures.find((item) => item.target === visual.target);
        const making = picture?.status === 'queued' || picture?.status === 'running';
        const missing = visual.kind === 'picture';
        const label = labels[visual.kind];
        const change = picture && (
            <LessonPicture picture={picture} draftId={draft.id} lessonId={lesson.id} hideImage={!missing}
                canGenerate={canGenerate && open && !!draft.cover?.enabled} />
        );
        return (
            <section className={`pm-acs-visual${visual.approved ? ' is-approved' : ''}`} aria-label={`${label} in ${visual.section}`}>
                <header>
                    <span className="pm-acs-visual-name">
                        <b>{label}</b>
                        <AcsTag tone={visual.approved ? 'green' : 'ink'}>
                            {visual.approved ? 'Approved' : making ? 'Being made' : missing ? 'Not generated' : 'Check this'}
                        </AcsTag>
                    </span>
                    {deciding && (
                        <span className="pm-acs-visual-tools">
                            <AcsButton disabled={busy !== '' || picture?.status === 'running'} onClick={() => decide('remove', [visual])}
                                aria-label={`Remove ${label.toLowerCase()} from ${visual.section}`}>
                                Remove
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
                {missing ? change : change && open && (
                    <details className="pm-acs-visual-change">
                        <summary>Change this picture</summary>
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

    return (
        <div className="pm-acs-reading">
            {waiting.length > 0 && canDecide && open && (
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
            <p><b>Outcome:</b> {lesson.outcome}</p>
            {content.readingHeading && <h3>{content.readingHeading}</h3>}
            {content.blocks.map((block, index) => (
                <Fragment key={index}>
                    <h4>{block.title}</h4>
                    {sections[index]}
                </Fragment>
            ))}
            {loose.map((visual) => <Fragment key={visual.id}>{frame(visual)}</Fragment>)}
            <h4>Key takeaways</h4>
            <ul>{content.takeaways.map((item, index) => <li key={index}>{item}</li>)}</ul>
            {content.example && <><h4>Example</h4><LessonFormattedText text={content.example} /></>}
            {content.whenToApply && <><h4>When to apply</h4><LessonFormattedText text={content.whenToApply} /></>}
        </div>
    );
}
