import { router } from '@inertiajs/react';
import { Fragment, useState } from 'react';
import type { AcsLesson } from '@/types/ai-courses';
import { AcsIssues } from '../AcsData';
import { AcsLessonEditor } from '../AcsLessonEditor';
import { AcsJobBanner } from '../AcsJobBanner';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsLink,
    AcsSpinner,
    AcsVersionRow,
} from '../AcsPrimitives';
import { acsUrl } from '../routes';
import { CourseDetailsCard } from './CourseDetailsCard';
import { PictureSetNotice } from './ImageTools';
import { LessonPicturesPanel } from './LessonPicturesPanel';
import { stay, type WorkspaceStepProps } from './types';

/** Step 3: draft missing lessons with the AI provider, then run the structure test. */
export function StepGenerate({
    draft,
    permissions,
    connection,
    options: formOptions,
    resetWarning,
    jobActive,
}: WorkspaceStepProps) {
    const [busy, setBusy] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const options = {
        ...stay,
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    };
    const canGenerate = permissions.canCreate && permissions.canEdit;
    // Lessons from an outline or a lesson plan can be drafted; blank lessons are written by hand.
    const pending = draft.lessons.some(
        (lesson) => lesson.seed === 'ai' && !lesson.content,
    );
    const lessonJob =
        jobActive && draft.latestJob?.step === 'lessons'
            ? draft.latestJob
            : null;
    const lessonStatus = (lesson: AcsLesson) => {
        if (lesson.content) return 'Draft ready';
        if (lesson.seed !== 'ai') return 'Manual lesson';
        if (lessonJob && lessonJob.currentLessonId === lesson.id)
            return <AcsSpinner>Generating…</AcsSpinner>;
        if (
            lessonJob &&
            (lessonJob.lessonId === null || lessonJob.lessonId === lesson.id)
        )
            return 'Waiting in queue';
        return 'Not generated';
    };
    const draftLessons = (lesson?: number, retry = false) =>
        router.post(
            acsUrl.drafts(draft.id),
            {
                ...(lesson ? { lesson } : {}),
                ...(retry ? { retry: true } : {}),
            },
            options,
        );

    return (
        <>
            <AcsCard title="Generate lesson drafts">
                <p>
                    <b>AI connection:</b> {connection.status}{' '}
                    {connection.status !== 'Ready' && (
                        <AcsLink href={connection.setupHref}>
                            Open AI Setup
                        </AcsLink>
                    )}
                </p>
                <p>
                    Only missing lesson drafts are generated. Saved edits are
                    never overwritten.
                </p>
                {canGenerate && (
                    <AcsActions>
                        <AcsButton
                            variant="primary"
                            disabled={!pending || busy || jobActive}
                            onClick={() => draftLessons()}
                        >
                            {jobActive && lessonJob ? (
                                <AcsSpinner>Generating…</AcsSpinner>
                            ) : (
                                'Draft missing lessons'
                            )}
                        </AcsButton>
                    </AcsActions>
                )}
                <AcsJobBanner
                    job={draft.latestJob}
                    canRetry={canGenerate && !jobActive}
                    busy={busy}
                    onRetry={() =>
                        draft.latestJob?.step === 'details'
                            ? router.post(
                                  acsUrl.details(draft.id),
                                  { retry: true },
                                  options,
                              )
                            : draftLessons(
                            draft.latestJob?.lessonId ?? undefined,
                            true,
                        )
                    }
                />
                <PictureSetNotice draft={draft} canGenerate={canGenerate} />
                {draft.lessons.map((lesson) => (
                    <Fragment key={lesson.id}>
                        <AcsVersionRow as="div">
                            <span>
                                <b>{lesson.title}</b>
                                <small> · {lessonStatus(lesson)}</small>
                            </span>
                            <AcsActions>
                                {permissions.canEdit && (
                                    <AcsButton
                                        aria-expanded={editingId === lesson.id}
                                        onClick={() => setEditingId(editingId === lesson.id ? null : lesson.id)}
                                    >
                                        {editingId === lesson.id ? 'Close editor' : 'Edit lesson content'}
                                    </AcsButton>
                                )}
                                {canGenerate && !lesson.content && lesson.seed === 'ai' && !jobActive && (
                                    <AcsButton disabled={busy || jobActive} onClick={() => draftLessons(lesson.id)}>
                                        Draft this lesson
                                    </AcsButton>
                                )}
                            </AcsActions>
                        </AcsVersionRow>
                        <LessonPicturesPanel draft={draft} lesson={lesson} canGenerate={canGenerate} canDecide={permissions.canReview} />
                        {permissions.canEdit && editingId === lesson.id && (
                            <AcsLessonEditor
                                key={JSON.stringify(lesson.content)}
                                draftId={draft.id}
                                lesson={lesson}
                                options={formOptions}
                                resetWarning={resetWarning}
                                initiallyOpen
                            />
                        )}
                    </Fragment>
                ))}
            </AcsCard>
            <CourseDetailsCard
                draft={draft}
                options={formOptions}
                resetWarning={resetWarning}
                canEdit={permissions.canEdit}
                canGenerate={canGenerate}
                jobActive={jobActive}
            />
            <AcsCard title="Course structure test">
                <p>
                    Checks required learning blocks, correct-answer structure
                    and unfinished starter content. It does not verify facts,
                    citations or teaching quality.
                </p>
                {permissions.canEdit && (
                    <AcsActions>
                        <AcsButton
                            variant={draft.qa ? 'outline' : 'primary'}
                            disabled={busy}
                            onClick={() =>
                                router.post(
                                    acsUrl.checks(draft.id),
                                    {},
                                    options,
                                )
                            }
                        >
                            Run course checks
                        </AcsButton>
                    </AcsActions>
                )}
                <AcsIssues qa={draft.qa} />
            </AcsCard>
        </>
    );
}
