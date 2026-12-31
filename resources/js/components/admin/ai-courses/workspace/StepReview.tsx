import { router, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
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
import { ChangeTag } from '@/components/admin/course-updates/ChangeList';
import { lessonChange } from './UpdateBanner';
import { stay, type WorkspaceStepProps } from './types';

/** One numbered part of the review. The number turns into a tick when the part is done. */
function ReviewStep({ number, title, status, done, children }: { number: number; title: string; status: string; done: boolean; children: ReactNode }) {
    return (
        <section className={done ? 'pm-acs-review-step is-done' : 'pm-acs-review-step'} id={`acs-review-${number}`} aria-label={`${number}. ${title}`}>
            <header>
                <span className="pm-acs-publish-number" aria-hidden="true">{done ? '✓' : number}</span>
                <h3>{title}</h3>
                <small>{status}</small>
            </header>
            {children}
        </section>
    );
}

const showStep = (number: number) => document.getElementById(`acs-review-${number}`)?.scrollIntoView({ block: 'start' });

/** Step 4: read and edit each lesson, check the course page and cover, send to review and approve. */
export function StepReview({
    draft,
    permissions,
    options,
    resetWarning,
    previewedCover,
    coverPanel,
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

    const total = draft.lessons.length;
    const removed = draft.update?.lessons.filter((lesson) => lesson.kind === 'removed') ?? [];
    const left = total - draft.reviewedCount;
    const approved = draft.stage === 'approved' || draft.stage === 'published';
    const lessonsDone = total > 0 && left === 0;
    const coverWaiting = !!draft.cover?.required && !coverReady(draft.cover);
    const waiting = draft.lessons.find((lesson) => !lesson.reviewed);
    const open = (lesson: number, step = '.pm-acs-review') => {
        setSelected(lesson);
        document.querySelector(step)?.scrollIntoView({ block: 'start' });
    };
    // The one thing to do now, in the order of the steps on screen.
    const next = approved ? null
        : waiting ? { text: `Read “${waiting.title}” and mark it reviewed.`, label: 'Open lesson', go: () => open(waiting.id) }
        : coverWaiting ? { text: 'The course needs its cover.', label: 'Go to the cover', go: () => showStep(2) }
        : editable ? { text: draft.canSubmit ? 'Every lesson is reviewed. Send the course to review.' : 'Something is still missing before the course can be sent to review.', label: 'Go to step 3', go: () => showStep(3) }
        : { text: 'Confirm the two checks and approve the course.', label: 'Go to step 4', go: () => showStep(4) };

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
                // Marking a lesson opens the next one, so the reviewer keeps going.
                onSuccess: () => { if (current && !current.reviewed && after && reviewable(after)) open(after.id); },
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
        <AcsCard title="Review & preview" className="pm-acs-review-card">
            <div className="pm-acs-review-next">
                {next ? (
                    <p role="status"><small>Do this next</small><b>{next.text}</b></p>
                ) : (
                    <p role="status">{draft.stage === 'published'
                        ? <><small>Learners see this version</small><b>Pick a lesson below to change it. After that, approve it and publish the update.</b></>
                        : <><small>All done</small><b>This course version is {draft.stageLabel.toLowerCase()}.</b></>}</p>
                )}
                {draft.stage === 'published' ? null : next ? <AcsButton variant="primary" onClick={next.go}>{next.label}</AcsButton>
                    : <AcsLink href={acsPaths.workspace(draft.id, 5)} variant="primary">Go to Publish &amp; Versions</AcsLink>}
            </div>

            <ReviewStep number={1} title="Read each lesson" done={lessonsDone} status={`${draft.reviewedCount} of ${total} reviewed`}>
                <div className="pm-acs-review-progress">
                    <progress value={draft.reviewedCount} max={Math.max(1, total)} aria-label="Lessons reviewed" />
                </div>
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
                                        <ChangeTag kind={lessonChange(draft, lesson)?.kind} moved={lessonChange(draft, lesson)?.moved} />
                                    </button>
                                ))}
                            </nav>
                            {removed.length > 0 && <p className="pm-acs-small">Removed in this update: {removed.map((lesson) => `“${lesson.title}”`).join(', ')}</p>}
                        </div>
                        <ReviewLesson key={current.id} draft={draft} lesson={current} options={options} resetWarning={resetWarning}
                            permissions={permissions} busy={busyLesson !== null}
                            onToggle={() => toggleReview(current.id)}
                            onNext={after && reviewable(after) ? () => open(after.id) : undefined} />
                    </div>
                ) : (
                    <p>No lessons to review.</p>
                )}
                {lessonError && <AcsState tone="warning" role="alert">{lessonError}</AcsState>}
            </ReviewStep>

            <ReviewStep number={2} title="Check the course page and cover" done={approved}
                status={coverWaiting ? 'Cover needed' : approved ? 'Checked' : 'Look it over'}>
                {total > 0 && <CourseDetailsPreview details={draft.details} tags={draft.brief.tags} />}
                {coverPanel}
            </ReviewStep>

            <ReviewStep number={3} title="Send to review" done={!editable} status={editable ? (draft.canSubmit ? 'Ready to send' : 'Not ready yet') : 'Sent'}>
                {!editable && <p className="pm-acs-small">The course is in the review queue or already approved.</p>}
                {editable && checkFailed && <AcsIssues qa={draft.qa} />}
                {editable && !draft.canSubmit && draft.submitBlockers.length > 0 && (
                    <AcsState tone="warning" role="status">
                        <b>Before sending to review:</b>
                        <br />
                        {draft.submitBlockers.join(' ')}
                    </AcsState>
                )}
                {editable && draft.canSubmit && (
                    <p className="pm-acs-small">This puts the course in the review queue. You can send it before or after the lessons are marked reviewed.</p>
                )}
                {permissions.canEdit && editable && (
                    <AcsActions>
                        <AcsButton variant="primary" disabled={!draft.canSubmit || submitting}
                            title={draft.canSubmit ? undefined : draft.submitBlockers.join(' ')} onClick={submit}>
                            {submitting ? <AcsSpinner>Checking and sending…</AcsSpinner> : 'Send to review'}
                        </AcsButton>
                    </AcsActions>
                )}
            </ReviewStep>

            <ReviewStep number={4} title="Approve" done={approved} status={approved ? 'Approved' : draft.stage === 'in_review' ? 'Waiting for approval' : 'After step 3'}>
                {editable && <p className="pm-acs-small">You can approve the course once it is sent to review.</p>}
                {draft.stage === 'in_review' && !permissions.canReview && <p className="pm-acs-small">A staff member with course publishing permission approves it.</p>}
                {draft.stage === 'in_review' && permissions.canReview && (
                    <AcsForm onSubmit={approve}>
                        <AcsCheck
                            name="content"
                            required
                            checked={approval.data.confirm_facts}
                            onChange={(event) => approval.setData('confirm_facts', event.target.checked)}
                        >
                            I checked the reading, example calculations and quiz answers.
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
                        {!canCheckCover && <AcsState tone="warning" role="status">Look at the finished cover in step 2 before approving this course.</AcsState>}
                        {left > 0 && <p className="pm-acs-small">{left === 1 ? '1 lesson still needs its review (step 1).' : `${left} lessons still need their review (step 1).`}</p>}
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
            </ReviewStep>
        </AcsCard>
    );
}
