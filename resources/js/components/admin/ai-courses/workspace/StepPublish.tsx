import { router } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
import { AcsConfirmDialog } from '../AcsConfirmDialog';
import { limitsMet, TellLearners, UpdateLimits, useUpdateAnswers } from '@/components/admin/course-updates/PublishUpdate';
import { AcsCheck, AcsSelect } from '../AcsField';
import { AcsReleaseList } from '../AcsCourseRows';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsLink,
    AcsState,
} from '../AcsPrimitives';
import { acsPaths, acsUrl } from '../routes';
import { coverBlocksRelease, coverPending, coverReady } from './cover-state';
import type { WorkspaceStepProps } from './types';

function PublishStep({ number, title, done, optional, children }: { number: number; title: string; done: boolean; optional?: boolean; children: ReactNode }) {
    return (
        <li className={done ? 'is-done' : undefined}>
            <span className="pm-acs-publish-number" aria-hidden="true">{done ? '✓' : number}</span>
            <div>
                <h3>
                    {title}
                    {optional && <small> (optional)</small>}
                    {done && <span className="sr-only"> (done)</span>}
                </h3>
                {children}
            </div>
        </li>
    );
}

/** Step 5: publish an approved version, reopen the draft, or discard it; then the release history. */
export function StepPublish({
    draft,
    permissions,
    settings,
    releases,
    options: formOptions,
}: WorkspaceStepProps) {
    const [busy, setBusy] = useState(false);
    const [publishError, setPublishError] = useState('');
    const [category, setCategory] = useState(draft.category ?? '');
    const categories = [
        { value: '', label: 'Choose a category' },
        ...formOptions.topics,
    ];
    // From the second version on, publishing is an update of a course that may already have learners.
    const update = draft.update ?? null;
    const form = useUpdateAnswers(update);
    const [refused, setRefused] = useState('');
    const [library, setLibrary] = useState<'keep' | 'replace' | ''>('');
    const conflicts = update?.libraryConflicts ?? [];
    const categoryLocked = !!update?.limits.applies;
    const canChooseCategory =
        permissions.canPublish && draft.stage === 'approved' && !categoryLocked;
    const [discarding, setDiscarding] = useState(false);
    const options = {
        preserveScroll: true,
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    };
    const full = releases.length >= settings.maxReleases;
    const latest = releases.find(
        (release) => !release.archived && release.learnerHref,
    );
    const coverBlocked = coverBlocksRelease(draft.cover);
    const publishBlocked =
        !permissions.canPublish || full || busy || category === '' || coverBlocked;

    const published = draft.stage === 'published';
    const approved = draft.stage === 'approved' || published;
    const cover = draft.cover;
    const canReopen = permissions.canEdit && (permissions.canReview || permissions.isAdminView);
    const coverStepDone = !coverBlocked;
    const categoryLabel = categories.find((item) => item.value === category && category !== '')?.label;
    // The first thing still in the way, in the order of the steps on screen.
    const waitingFor = !approved ? 'Approve the course first (step 1).'
        : !coverStepDone ? 'Add the course cover first (step 2).'
        : category === '' ? 'Choose a category first (step 3).'
        : conflicts.length > 0 && library === '' ? 'Choose which text to use first (step 4).'
        : null;
    const reopen = () => router.post(acsUrl.reopen(draft.id), {}, options);
    const publish = () =>
        router.post(acsUrl.publish(draft.id), { category, ...(update ? form.answers : {}), ...(library ? { library } : {}) }, {
            ...options,
            onBefore: () => { setPublishError(''); setRefused(''); },
            onError: (errors) => {
                setRefused(String(errors.limits ?? ''));
                if (!errors.limits) setPublishError(String(errors.publish || errors.category || errors.library || Object.values(errors)[0] || 'Could not publish the course.'));
            },
        });

    return (
        <>
            <AcsCard title={published ? 'Your course is live' : update ? `Publish version ${update.nextVersion}` : 'Publish your course'}>
                {published ? (
                    <>
                        {latest && (
                            <AcsState tone="success" role="status">
                                Published to the catalogue as version {latest.revision}.
                            </AcsState>
                        )}
                        {latest?.learnerHref && (
                            <AcsActions>
                                <AcsLink href={latest.learnerHref} variant="primary">
                                    See it as a learner
                                </AcsLink>
                            </AcsActions>
                        )}
                    </>
                ) : (
                    <>
                        <p>Work through the steps from top to bottom. The Publish button turns on when they are done.</p>
                        <ol className="pm-acs-publish-steps">
                            <PublishStep number={1} title="Course approved" done={approved}>
                                {approved ? (
                                    <p>Every lesson is reviewed and the course is approved.</p>
                                ) : (
                                    <>
                                        <p>
                                            {draft.stage === 'in_review'
                                                ? `${draft.reviewedCount} of ${draft.lessons.length} lessons reviewed. Review the rest, then approve the course.`
                                                : 'Finish every lesson draft, send the course to review, then approve it.'}
                                        </p>
                                        <AcsActions>
                                            <AcsLink href={acsPaths.workspace(draft.id, 4)} variant="primary">
                                                Go to Review &amp; Preview
                                            </AcsLink>
                                        </AcsActions>
                                    </>
                                )}
                            </PublishStep>
                            <PublishStep number={2} title="Course cover" done={coverStepDone} optional={!cover?.required}>
                                {cover && coverReady(cover) ? (
                                    <img className="pm-acs-publish-cover" src={cover.previewUrl ?? ''} alt={`Cover of ${draft.title}`} />
                                ) : (
                                    <p>
                                        {cover?.status === 'stale' ? 'The course changed after this cover was made, so it needs a new one.'
                                            : coverPending(cover) ? 'The cover is being made. This page updates by itself.'
                                            : cover?.required ? 'A cover is needed before publishing.'
                                            : 'No cover. You can publish without one.'}
                                    </p>
                                )}
                                {!coverStepDone && !coverPending(cover) && (
                                    <AcsActions>
                                        {draft.progress.maxStep >= 3 && (
                                            <AcsLink href={acsPaths.workspace(draft.id, 3)} variant="primary">
                                                Make the cover in Generate &amp; Test
                                            </AcsLink>
                                        )}
                                    </AcsActions>
                                )}
                            </PublishStep>
                            <PublishStep number={3} title="Catalogue category" done={category !== '' && approved}>
                                {canChooseCategory ? (
                                    <div className="pm-acs-form">
                                        <AcsSelect
                                            label="Where learners find this course"
                                            name="category"
                                            required
                                            value={category}
                                            options={categories}
                                            onChange={(event) => {
                                                setCategory(event.target.value);
                                                setPublishError('');
                                            }}
                                        />
                                        <p className="pm-acs-small">
                                            {draft.category === null && <>The course topic “{draft.topic}” is not a category. </>}
                                            No category fits?{' '}
                                            <AcsLink href={draft.categoriesHref}>Add one in Master data</AcsLink>
                                            , then use “Back to your course” at the top of that page.
                                        </p>
                                    </div>
                                ) : (
                                    <p>{categoryLocked ? <>{categoryLabel}. People have joined this course, so its category stays the same.</> : categoryLabel ?? 'You choose this after the course is approved.'}</p>
                                )}
                            </PublishStep>
                            {update && (
                                <PublishStep number={4} title="Tell learners what’s new" done={false}>
                                    {conflicts.length > 0 && (
                                        <div className="pm-acs-form pm-acs-stack" role="radiogroup" aria-label="Which text to use">
                                            <p><b>Changed here and in the Course library: </b>{conflicts.join(', ')}. Which one should learners see?</p>
                                            <AcsCheck type="radio" name="library" checked={library === 'keep'} onChange={() => setLibrary('keep')}>Keep the Course library text</AcsCheck>
                                            <AcsCheck type="radio" name="library" checked={library === 'replace'} onChange={() => setLibrary('replace')}>Use the text from here</AcsCheck>
                                        </div>
                                    )}
                                    {update.libraryKept.length > 0 && <p className="pm-acs-small">Edits made in the Course library stay: {update.libraryKept.join(', ')}.</p>}
                                    {update.libraryPending && (
                                        <AcsState tone="warning">The Course library also has unpublished changes for this course. <AcsLink href={update.libraryHref}>Open them</AcsLink></AcsState>
                                    )}
                                    <TellLearners update={update} learners={update.learners} form={form} disabled={busy} />
                                </PublishStep>
                            )}
                            <PublishStep number={update ? 5 : 4} title="Publish" done={false}>
                                <p>{update ? 'Learners see the update right away. Lessons they finished, notes, highlights and certificates are kept.' : 'Learners can then find the course in the catalogue.'}</p>
                                {update && (
                                    <UpdateLimits update={update} refused={refused} form={form} busy={busy}
                                        onCopy={permissions.canCreate ? () => router.post(acsUrl.saveAsNew(draft.id), {}, options) : undefined} />
                                )}
                                {publishError && (
                                    <AcsState tone="warning" role="alert">{publishError}</AcsState>
                                )}
                                {draft.stage === 'approved' && !permissions.publishEnabled && (
                                    <AcsState tone="warning">
                                        AI course publishing is switched off. Ask the site operator to set <code>PMWAYPOINT_AI_COURSES_PUBLISH=true</code> and
                                        refresh the Laravel configuration, then return here. This does not enable paid checkout.
                                    </AcsState>
                                )}
                                {draft.stage === 'approved' && permissions.publishEnabled && !permissions.canReview && (
                                    <AcsState tone="warning">A staff member with course publishing permission must publish it.</AcsState>
                                )}
                                {full && <AcsState tone="warning">Release history is full for this course.</AcsState>}
                                <AcsActions>
                                    <AcsButton variant="primary" disabled={publishBlocked || waitingFor !== null || (update !== null && !limitsMet(update, form.answers))} onClick={publish}>
                                        {busy ? (update ? 'Checking and publishing…' : 'Please wait…') : update ? `Publish version ${update.nextVersion}` : 'Publish to catalogue'}
                                    </AcsButton>
                                </AcsActions>
                                {waitingFor && <p className="pm-acs-small">{waitingFor}</p>}
                            </PublishStep>
                        </ol>
                    </>
                )}
                {(canReopen || (permissions.isAdminView && permissions.canEdit)) && (
                    <div className="pm-acs-publish-other">
                        <p className="pm-acs-small">
                            {published ? 'Need to change something? Edit it, approve the change and publish an update. Learners keep seeing this version until then.' : 'Other actions'}
                        </p>
                        <AcsActions>
                            {published && permissions.canEdit && <AcsLink href={acsPaths.workspace(draft.id, 4)} variant="outline">Edit course</AcsLink>}
                            {['in_review', 'approved'].includes(draft.stage) && canReopen && (
                                <AcsButton disabled={busy} onClick={reopen}>Reopen draft</AcsButton>
                            )}
                            {/* A live course has Discard changes at the top; its draft is needed for the next update. */}
                            {!draft.update?.live && permissions.isAdminView && permissions.canEdit && (
                                <AcsButton disabled={busy} onClick={() => setDiscarding(true)}>Discard draft</AcsButton>
                            )}
                        </AcsActions>
                    </div>
                )}
                {!published && latest?.learnerHref && (
                    <p className="pm-acs-small">
                        <AcsLink href={latest.learnerHref}>Open last published learner view</AcsLink>
                    </p>
                )}
            </AcsCard>
            <AcsReleaseList releases={releases} permissions={permissions} />
            <AcsConfirmDialog
                open={discarding}
                title="Discard the current draft?"
                confirmLabel="Discard draft"
                busy={busy}
                onConfirm={() =>
                    router.delete(acsUrl.destroy(draft.id), {
                        onStart: () => setBusy(true),
                        onFinish: () => {
                            setBusy(false);
                            setDiscarding(false);
                        },
                    })
                }
                onClose={() => setDiscarding(false)}
            >
                <p>Any version already published will stay in the catalogue.</p>
            </AcsConfirmDialog>
        </>
    );
}
