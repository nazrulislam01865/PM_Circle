import { router, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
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
import { CourseDetailsPreview } from './CourseDetailsCard';
import { coverReady } from './cover-state';
import { stay, type WorkspaceStepProps } from './types';

/** Step 4: edit and preview each lesson, mark lessons reviewed, send to review and approve. */
export function StepReview({
    draft,
    permissions,
    options,
    resetWarning,
    previewedCover,
}: WorkspaceStepProps) {
    const [busyLesson, setBusyLesson] = useState<number | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const lessonRequest = useRef(false);
    const [lessonError, setLessonError] = useState('');
    const approval = useForm({ confirm_facts: false, confirm_learner: false, cover_version: null as string | null });
    const approvalError = Object.values(approval.errors)[0];
    const currentCover = draft.cover?.version ?? null;
    const canCheckCover = !draft.cover?.required || (coverReady(draft.cover) && previewedCover === currentCover);
    const learnerChecked = approval.data.confirm_learner && canCheckCover &&
        (!draft.cover?.required || approval.data.cover_version === currentCover);
    const checkFailed = !!draft.qa?.current && !draft.qa.passing;
    const editable = ['draft', 'outline', 'lessons'].includes(draft.stage);

    const toggleReview = (lesson: number) => {
        if (lessonRequest.current) return;
        lessonRequest.current = true;
        setBusyLesson(lesson);
        setLessonError('');
        router.post(
            acsUrl.lessonReview(draft.id, lesson),
            {},
            {
                ...stay,
                onError: (errors) => setLessonError(String(errors.review ?? Object.values(errors)[0] ?? 'Could not update the lesson review.')),
                onFinish: () => { lessonRequest.current = false; setBusyLesson(null); },
            },
        );
    };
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
            !learnerChecked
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
            {draft.lessons.length > 0 && (
                <CourseDetailsPreview
                    details={draft.details}
                    tags={draft.brief.tags}
                />
            )}
            {draft.lessons.length ? (
                draft.lessons.map((lesson) => (
                    <AcsLessonRow key={lesson.id} lesson={lesson}
                        action={lesson.content && lesson.outcome.trim() && !lesson.starter &&
                            permissions.canReview && draft.stage !== 'published' && (
                            <AcsButton variant={lesson.reviewed ? 'outline' : 'primary'}
                                disabled={busyLesson !== null}
                                aria-label={`${lesson.reviewed ? 'Reopen review for' : 'Mark reviewed:'} ${lesson.title}`}
                                onClick={() => toggleReview(lesson.id)}>
                                {busyLesson === lesson.id ? 'Saving…' : lesson.reviewed ? 'Reopen review' : 'Mark reviewed'}
                            </AcsButton>
                        )}>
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
                    </AcsLessonRow>
                ))
            ) : (
                <p>No lessons to review.</p>
            )}
            {lessonError && <AcsState tone="warning" role="alert">{lessonError}</AcsState>}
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
                        disabled={!canCheckCover}
                        checked={learnerChecked}
                        onChange={(event) => approval.setData({
                            ...approval.data,
                            confirm_learner: event.target.checked,
                            cover_version: event.target.checked && draft.cover?.required ? currentCover : null,
                        })}
                    >
                        {draft.cover?.required
                            ? 'I checked the course plan, learner experience and that the cover matches this course.'
                            : 'I checked the course plan and learner experience.'}
                    </AcsCheck>
                    {!canCheckCover && <AcsState tone="warning" role="status">Review the ready cover above before approving this course.</AcsState>}
                    {approvalError && <AcsState tone="warning" role="alert">
                        {approvalError}{' '}<AcsButton onClick={() => router.reload({ only: ['draft'] })}>Refresh review</AcsButton>
                    </AcsState>}
                    <AcsActions>
                        <AcsButton
                            type="submit"
                            variant="primary"
                            disabled={
                                !draft.canApprove ||
                                !approval.data.confirm_facts ||
                                !learnerChecked ||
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
