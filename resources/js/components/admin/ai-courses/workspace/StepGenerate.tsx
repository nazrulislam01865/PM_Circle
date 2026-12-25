import { router } from '@inertiajs/react';
import { useState } from 'react';
import type { AcsLesson } from '@/types/ai-courses';
import { AcsIssues } from '../AcsData';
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
import { stay, type WorkspaceStepProps } from './types';

/** Step 3: draft missing lessons with the AI provider, then run the structure test. */
export function StepGenerate({
    draft,
    permissions,
    connection,
    jobActive,
}: WorkspaceStepProps) {
    const [busy, setBusy] = useState(false);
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
                        draftLessons(
                            draft.latestJob?.lessonId ?? undefined,
                            true,
                        )
                    }
                />
                {draft.lessons.map((lesson) => (
                    <AcsVersionRow as="div" key={lesson.id}>
                        <span>
                            <b>{lesson.title}</b>
                            <small> · {lessonStatus(lesson)}</small>
                        </span>
                        {canGenerate &&
                            !lesson.content &&
                            lesson.seed === 'ai' &&
                            !jobActive && (
                                <AcsButton
                                    disabled={busy || jobActive}
                                    onClick={() => draftLessons(lesson.id)}
                                >
                                    Draft this lesson
                                </AcsButton>
                            )}
                    </AcsVersionRow>
                ))}
            </AcsCard>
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
