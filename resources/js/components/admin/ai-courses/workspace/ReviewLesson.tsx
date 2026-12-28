import type { AcsDraft, AcsFormOptions, AcsLesson } from '@/types/ai-courses';
import { useState } from 'react';
import { AcsLessonEditor } from '../AcsLessonEditor';
import { AcsLessonPreview } from '../AcsLessonPreview';
import { AcsButton, AcsState } from '../AcsPrimitives';
import { ReviewReading } from './ReviewReading';

const tabs = [['reading', 'Reading & visuals'], ['questions', 'Quiz & practice'], ['edit', 'Edit']] as const;

export const reviewable = (lesson: AcsLesson) => !!lesson.content && !!lesson.outcome.trim() && !lesson.starter;

/** One line that says what a lesson still needs. */
export function lessonStatus(lesson: AcsLesson): string {
    if (lesson.reviewed) return 'Reviewed';
    if (!lesson.content) return 'Not written yet';
    if (lesson.starter) return 'Needs editing';
    if (lesson.pictures.some((picture) => picture.status === 'queued' || picture.status === 'running')) return 'Making pictures…';
    const open = lesson.visuals.filter((visual) => !visual.approved && visual.kind !== 'picture').length;
    return open ? `${open} ${open === 1 ? 'visual' : 'visuals'} to check` : 'Ready to mark';
}

export function ReviewLesson({ draft, lesson, options, resetWarning, permissions, busy, onToggle, onNext }: {
    draft: AcsDraft;
    lesson: AcsLesson;
    options: AcsFormOptions;
    resetWarning?: string | null;
    permissions: { canEdit: boolean; canReview: boolean; canCreate: boolean };
    busy: boolean;
    onToggle: () => void;
    onNext?: () => void;
}) {
    const [tab, setTab] = useState<(typeof tabs)[number][0]>(lesson.starter || !lesson.content ? 'edit' : 'reading');
    const shown = tabs.filter(([key]) => key !== 'edit' || permissions.canEdit);
    const canMark = reviewable(lesson) && permissions.canReview && draft.stage !== 'published';
    const blocker = !lesson.reviewed ? lesson.visualsBlocker : null;

    return (
        <article className="pm-acs-review-pane" id={`acs-lesson-${lesson.id}`} aria-label={lesson.title}>
            <header>
                <small>Lesson {lesson.position} · {lesson.minutes} min</small>
                <h3>{lesson.title}</h3>
            </header>
            <div className="pm-acs-review-tabs" role="group" aria-label="Lesson view">
                {shown.map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>
                ))}
            </div>
            {lesson.starter && (
                <AcsState tone="warning">
                    Starter draft. Add topic-specific reading and replace the generic quiz question before review.
                </AcsState>
            )}
            {tab === 'reading' && <ReviewReading draft={draft} lesson={lesson} canDecide={permissions.canReview} canGenerate={permissions.canCreate && permissions.canEdit} />}
            {tab === 'questions' && <AcsLessonPreview lesson={lesson} questionTypes={options.questionTypes} />}
            {/* Kept mounted so unsaved typing survives a look at another tab. */}
            {permissions.canEdit && (
                <div hidden={tab !== 'edit'}>
                    <AcsLessonEditor key={`${lesson.id}-${JSON.stringify(lesson.content)}`} draftId={draft.id} lesson={lesson} options={options} initiallyOpen
                        resetWarning={lesson.reviewed && !resetWarning ? 'This lesson is marked reviewed. Saving changed content clears its review.' : resetWarning} />
                </div>
            )}
            {(canMark || onNext) && (
                <footer>
                    <p className="pm-acs-small" role="status">
                        {lesson.reviewed ? 'You marked this lesson reviewed.' : blocker ?? 'Checked the reading and the quiz answers?'}
                    </p>
                    <span>
                        {canMark && (
                            <AcsButton variant={lesson.reviewed ? 'outline' : 'primary'} disabled={busy || !!blocker} onClick={onToggle}>
                                {busy ? 'Saving…' : lesson.reviewed ? 'Reopen review' : 'Mark reviewed'}
                            </AcsButton>
                        )}
                        {onNext && lesson.reviewed && <AcsButton variant="primary" onClick={onNext}>Next lesson</AcsButton>}
                    </span>
                </footer>
            )}
        </article>
    );
}
