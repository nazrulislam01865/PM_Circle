import { router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { AcsCheck, AcsForm } from '../AcsField';
import { AcsLessonEditor } from '../AcsLessonEditor';
import { AcsLessonPreview } from '../AcsLessonPreview';
import { AcsLessonRow } from '../AcsLessonRow';
import { AcsIssues } from '../AcsData';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsLink,
    AcsSpinner,
    AcsState,
} from '../AcsPrimitives';
import { acsPaths, acsUrl } from '../routes';
import { stay, type WorkspaceStepProps } from './types';

/** Step 4: edit and preview each lesson, mark lessons reviewed, send to review and approve. */
export function StepReview({
    draft,
    permissions,
    options,
    resetWarning,
}: WorkspaceStepProps) {
    const [busyLesson, setBusyLesson] = useState<number | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const approval = useForm({ confirm_facts: false, confirm_learner: false });
    const checkFailed = !!draft.qa?.current && !draft.qa.passing;
    const editable = ['draft', 'outline', 'lessons'].includes(draft.stage);

    const toggleReview = (lesson: number) =>
        router.post(
            acsUrl.lessonReview(draft.id, lesson),
            {},
            {
                ...stay,
                onStart: () => setBusyLesson(lesson),
                onFinish: () => setBusyLesson(null),
            },
        );
    const submit = () =>
        router.post(
            acsUrl.submit(draft.id),
            {},
            {
                preserveScroll: true,
                onStart: () => setSubmitting(true),
                onFinish: () => setSubmitting(false),
            },
        );
    function approve(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (
            !draft.canApprove ||
            !approval.data.confirm_facts ||
            !approval.data.confirm_learner
        )
            return;
        approval.post(acsUrl.approve(draft.id), { preserveScroll: true });
    }

    return (
        <AcsCard title="Review & preview">
            <p>
                <b>
                    {draft.reviewedCount} of {draft.lessons.length} lessons
                    reviewed.
                </b>{' '}
                Check explanations, facts and referenced evidence, not just
                whether the generation succeeded.
            </p>
            {draft.lessons.length ? (
                draft.lessons.map((lesson) => (
                    <AcsLessonRow key={lesson.id} lesson={lesson}>
                        {permissions.canEdit && (
                            <AcsLessonEditor
                                key={`${lesson.id}-${JSON.stringify(lesson.content)}`}
                                draftId={draft.id}
                                lesson={lesson}
                                options={options}
                                resetWarning={
                                    lesson.reviewed && !resetWarning
                                        ? 'This lesson is marked reviewed. Saving changed content clears its review.'
                                        : resetWarning
                                }
                            />
                        )}
                        {lesson.starter && (
                            <AcsState tone="warning">
                                Starter draft. Add topic-specific reading and
                                replace the generic quiz question before review.
                            </AcsState>
                        )}
                        <AcsLessonPreview
                            lesson={lesson}
                            questionTypes={options.questionTypes}
                        />
                        {lesson.content &&
                            !lesson.starter &&
                            permissions.canReview &&
                            draft.stage !== 'published' && (
                                <AcsActions>
                                    <AcsButton
                                        variant={
                                            lesson.reviewed
                                                ? 'outline'
                                                : 'primary'
                                        }
                                        disabled={busyLesson === lesson.id}
                                        onClick={() => toggleReview(lesson.id)}
                                    >
                                        {lesson.reviewed
                                            ? 'Reopen lesson review'
                                            : 'Mark lesson reviewed'}
                                    </AcsButton>
                                </AcsActions>
                            )}
                    </AcsLessonRow>
                ))
            ) : (
                <p>No lessons to review.</p>
            )}
            {editable && checkFailed && <AcsIssues qa={draft.qa} />}
            {editable &&
                !draft.canSubmit &&
                draft.submitBlockers.length > 0 && (
                    <AcsState tone="warning" role="status">
                        <b>Before sending to review:</b>
                        <br />
                        {draft.submitBlockers.join(' ')}
                    </AcsState>
                )}
            {editable && draft.canSubmit && (
                <p className="pm-acs-small">
                    The current draft passed its structure test. Choose Send to
                    review to add it to the review queue. Lessons can be marked
                    reviewed before or after sending.
                </p>
            )}
            {draft.stage === 'in_review' && (
                <AcsState tone="neutral" role="status">
                    <b>In review.</b> Mark every lesson reviewed (
                    {draft.reviewedCount} of {draft.lessons.length} done), then
                    confirm both checks below to approve the course.
                </AcsState>
            )}
            {(draft.stage === 'approved' || draft.stage === 'published') && (
                <AcsState tone="success" role="status">
                    This course version is {draft.stageLabel.toLowerCase()}.{' '}
                    <AcsLink href={acsPaths.workspace(draft.id, 5)}>
                        Go to Publish &amp; Versions
                    </AcsLink>
                </AcsState>
            )}
            {draft.stage === 'in_review' && permissions.canReview && (
                <AcsForm onSubmit={approve}>
                    <AcsCheck
                        name="content"
                        required
                        checked={approval.data.confirm_facts}
                        onChange={(event) =>
                            approval.setData(
                                'confirm_facts',
                                event.target.checked,
                            )
                        }
                    >
                        I checked the reading, example calculations and quiz
                        answers.
                    </AcsCheck>
                    <AcsCheck
                        name="access"
                        required
                        checked={approval.data.confirm_learner}
                        onChange={(event) =>
                            approval.setData(
                                'confirm_learner',
                                event.target.checked,
                            )
                        }
                    >
                        I checked the course plan and learner experience.
                    </AcsCheck>
                    <AcsActions>
                        <AcsButton
                            type="submit"
                            variant="primary"
                            disabled={
                                !draft.canApprove ||
                                !approval.data.confirm_facts ||
                                !approval.data.confirm_learner ||
                                approval.processing
                            }
                        >
                            Approve course for publishing
                        </AcsButton>
                    </AcsActions>
                </AcsForm>
            )}
            {permissions.canEdit && editable && (
                <AcsActions>
                    <AcsButton
                        variant="primary"
                        disabled={!draft.canSubmit || submitting}
                        title={
                            draft.canSubmit
                                ? undefined
                                : draft.submitBlockers.join(' ')
                        }
                        onClick={submit}
                    >
                        {submitting ? (
                            <AcsSpinner>Checking and sending…</AcsSpinner>
                        ) : (
                            'Send to review'
                        )}
                    </AcsButton>
                </AcsActions>
            )}
        </AcsCard>
    );
}
