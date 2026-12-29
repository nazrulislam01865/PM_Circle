import { router, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
import { AcsCheck, AcsForm } from '../AcsField';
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
import { PictureSetNotice } from './ImageTools';
import { lessonStatus, ReviewLesson, reviewable } from './ReviewLesson';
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
    const [selected, setSelected] = useState(() => (draft.lessons.find((lesson) => !lesson.reviewed) ?? draft.lessons[0])?.id);
    const current = draft.lessons.find((lesson) => lesson.id === selected) ?? draft.lessons[0];
    // The next lesson still waiting for review, looking forwards first.
    const after = current ? [...draft.lessons.slice(draft.lessons.indexOf(current) + 1), ...draft.lessons.slice(0, draft.lessons.indexOf(current))]
        .find((lesson) => !lesson.reviewed) : undefined;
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
            <div className="pm-acs-review-progress">
                <p><b>{draft.reviewedCount} of {draft.lessons.length} lessons reviewed</b></p>
                <progress value={draft.reviewedCount} max={Math.max(1, draft.lessons.length)} aria-label="Lessons reviewed" />
            </div>
            {draft.lessons.length > 0 && (
                <CourseDetailsPreview details={draft.details} tags={draft.brief.tags} />
            )}
            <PictureSetNotice draft={draft} canGenerate={permissions.canCreate && permissions.canEdit} />
            {current ? (
                <div className="pm-acs-review">
                    <div>
                        <nav className="pm-acs-review-list" aria-label="Lessons to review">
                            {draft.lessons.map((lesson) => (
                                <button key={lesson.id} type="button" aria-current={lesson.id === current.id ? 'true' : undefined}
                                    className={lesson.reviewed ? 'is-done' : undefined} onClick={() => setSelected(lesson.id)}>
                                    <span aria-hidden="true">{lesson.reviewed ? '✓' : lesson.position}</span>
                                    <span><b>{lesson.title}</b><small>{lessonStatus(lesson)}</small></span>
                                </button>
                            ))}
                        </nav>
                    </div>
                    <ReviewLesson key={current.id} draft={draft} lesson={current} options={options} resetWarning={resetWarning}
                        permissions={permissions} busy={busyLesson !== null}
                        onToggle={() => toggleReview(current.id)}
                        onNext={after && reviewable(after) ? () => { setSelected(after.id); document.querySelector('.pm-acs-review')?.scrollIntoView({ block: 'start' }); } : undefined} />
                </div>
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
                    <b>In review.</b> Mark every lesson reviewed, then confirm
                    both checks below to approve the course.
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
