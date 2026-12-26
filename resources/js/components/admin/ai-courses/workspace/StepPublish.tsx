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
    const [category, setCategory] = useState(draft.category ?? '');
    const categories = [
        { value: '', label: 'Choose a category' },
        ...formOptions.topics,
    ];
    const canChooseCategory =
        permissions.isAdminView &&
        permissions.canPublish &&
        (draft.stage === 'approved' || draft.stage === 'published');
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
    const publishBlocked =
        !permissions.canPublish || full || busy || category === '';

    return (
        <>
            <AcsCard title="Publish & versions">
                <p>
                    Only an approved version can enter the learner catalogue.
                    Existing learners keep access to their enrolled version.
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
                            onChange={(event) =>
                                setCategory(event.target.value)
                            }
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
                            , then reload this page.
                        </p>
                    </div>
                )}
                {permissions.isAdminView ? (
                    <AcsActions>
                        {draft.stage === 'approved' && (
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
                                        options,
                                    )
                                }
                            >
                                Publish to catalogue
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
                                    Reopen draft
                                </AcsButton>
                            )}
                        {permissions.canEdit && (
                            <AcsButton
                                disabled={busy}
                                onClick={() => setDiscarding(true)}
                            >
                                Discard draft
                            </AcsButton>
                        )}
                    </AcsActions>
                ) : (
                    <p>Only Admin can publish.</p>
                )}
                {permissions.isAdminView &&
                    draft.stage === 'approved' &&
                    !permissions.publishEnabled && (
                        <AcsState tone="warning">
                            Publishing is switched off for the Free launch.
                            Approved versions wait here until it is turned on.
                        </AcsState>
                    )}
                {permissions.isAdminView &&
                    draft.stage === 'approved' &&
                    permissions.publishEnabled &&
                    !permissions.canReview && (
                        <AcsState tone="warning">
                            Publishing needs the course publish permission.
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
