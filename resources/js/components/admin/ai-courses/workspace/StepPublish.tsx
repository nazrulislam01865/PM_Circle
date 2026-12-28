import { router } from '@inertiajs/react';
import { useState } from 'react';
import { AcsConfirmDialog } from '../AcsConfirmDialog';
import { AcsSelect } from '../AcsField';
import { AcsReleaseList } from '../AcsCourseRows';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsLink,
    AcsState,
    AcsTag,
} from '../AcsPrimitives';
import { acsPaths, acsUrl } from '../routes';
import { coverBlocksRelease } from './cover-state';
import type { WorkspaceStepProps } from './types';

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
    const canChooseCategory =
        permissions.canPublish && draft.stage === 'approved';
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

    return (
        <>
            <AcsCard title="Publish & versions">
                <p>
                    Only an approved version can enter the learner catalogue.
                    Publishing updates the learner catalogue and adds a release to the version history below.
                </p>
                <p>
                    <AcsTag
                        tone={
                            draft.stage === 'approved' ||
                            draft.stage === 'published'
                                ? 'green'
                                : 'ink'
                        }
                    >
                        {draft.stageLabel}
                    </AcsTag>
                </p>
                {['draft', 'outline', 'lessons'].includes(draft.stage) && (
                    <AcsState tone="warning" role="status">
                        This course is not approved yet. Finish every lesson
                        draft, then use <b>Send to review</b> on{' '}
                        <AcsLink href={acsPaths.workspace(draft.id, 4)}>
                            Review &amp; Preview
                        </AcsLink>
                        . After every lesson is marked reviewed and the course
                        is approved, it can be published here.
                    </AcsState>
                )}
                {draft.stage === 'in_review' && (
                    <AcsState tone="neutral" role="status">
                        In review: {draft.reviewedCount} of{' '}
                        {draft.lessons.length} lessons reviewed. Approve the
                        course on{' '}
                        <AcsLink href={acsPaths.workspace(draft.id, 4)}>
                            Review &amp; Preview
                        </AcsLink>{' '}
                        to publish it.
                    </AcsState>
                )}
                {canChooseCategory && (
                    <div className="pm-acs-form">
                        <AcsSelect
                            label="Catalogue category"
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
                            {draft.category === null ? (
                                <>
                                    The course topic “{draft.topic}” is not a
                                    course category, so choose where learners
                                    find it.{' '}
                                </>
                            ) : (
                                <>Where learners find this course. </>
                            )}
                            No category fits?{' '}
                            <AcsLink href={draft.categoriesHref}>
                                Add one in Master data
                            </AcsLink>
                            , then use “Back to your course” at the top of that page.
                        </p>
                    </div>
                )}
                {coverBlocked && draft.stage !== 'published' && (
                    <AcsState tone="warning" role="status">Publishing needs a ready cover for this course version.</AcsState>
                )}
                {publishError && (
                    <AcsState tone="warning" role="alert">{publishError}</AcsState>
                )}
                {(permissions.canReview || permissions.isAdminView) && (
                    <AcsActions>
                        {draft.stage === 'approved' && permissions.canReview && (
                            <AcsButton
                                variant="primary"
                                disabled={publishBlocked}
                                title={
                                    category === ''
                                        ? 'Choose a catalogue category first.'
                                        : undefined
                                }
                                onClick={() =>
                                    router.post(
                                        acsUrl.publish(draft.id),
                                        { category },
                                        {
                                            ...options,
                                            onBefore: () => setPublishError(''),
                                            onError: (errors) => setPublishError(String(errors.publish || errors.category || Object.values(errors)[0] || 'Could not publish the course.')),
                                        },
                                    )
                                }
                            >
                                {busy ? 'Please wait…' : 'Publish to catalogue'}
                            </AcsButton>
                        )}
                        {['in_review', 'approved', 'published'].includes(
                            draft.stage,
                        ) &&
                            permissions.canEdit && (
                                <AcsButton
                                    disabled={busy}
                                    onClick={() =>
                                        router.post(
                                            acsUrl.reopen(draft.id),
                                            {},
                                            options,
                                        )
                                    }
                                >
                                    {draft.cover && draft.cover.status === 'missing' ? 'Reopen to add a cover' : 'Reopen draft'}
                                </AcsButton>
                            )}
                        {permissions.isAdminView && permissions.canEdit && (
                            <AcsButton
                                disabled={busy}
                                onClick={() => setDiscarding(true)}
                            >
                                Discard draft
                            </AcsButton>
                        )}
                    </AcsActions>
                )}
                {draft.stage === 'approved' &&
                    !permissions.publishEnabled && (
                        <AcsState tone="warning">
                            This draft is approved but not published. AI course publishing is switched off.
                            Ask the site operator to set <code>PMWAYPOINT_AI_COURSES_PUBLISH=true</code> and refresh the Laravel configuration,
                            then return here. This does not enable paid checkout.
                        </AcsState>
                    )}
                {draft.stage === 'approved' &&
                    permissions.publishEnabled &&
                    !permissions.canReview && (
                        <AcsState tone="warning">
                            This draft is approved. A staff member with course publishing permission must publish it.
                        </AcsState>
                    )}
                {draft.stage === 'published' && latest && (
                    <AcsState tone="success" role="status">
                        Published to the catalogue as version {latest.revision}.
                    </AcsState>
                )}
                {latest?.learnerHref && (
                    <p>
                        <AcsLink href={latest.learnerHref}>
                            Open last published learner view
                        </AcsLink>
                    </p>
                )}
                {full && (
                    <AcsState tone="warning">
                        Release history is full for this course.
                    </AcsState>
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
