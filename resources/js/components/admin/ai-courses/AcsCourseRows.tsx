import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useState } from 'react';
import type {
    AcsBuiltInCourse,
    AcsDraftSummary,
    AcsPermissions,
    AcsRelease,
} from '@/types/ai-courses';
import { DeleteContentDialog } from '@/components/pm/DeleteContentDialog';
import { AcsConfirmDialog } from './AcsConfirmDialog';
import { AcsRollupLine } from './AcsData';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsLink,
    AcsTag,
    AcsVersionRow,
} from './AcsPrimitives';
import { acsPaths, acsUrl } from './routes';

const visit = (href: string) => router.visit(applicationUrl(href));

/** Inventory row for one authoring draft (All Courses and Review Queue). */
export function AcsDraftRow({
    draft,
    permissions,
}: {
    draft: AcsDraftSummary;
    permissions: AcsPermissions;
}) {
    const [discarding, setDiscarding] = useState(false);
    const [busy, setBusy] = useState(false);
    const canDiscard = permissions.isAdminView && permissions.canEdit;
    const done = draft.stage === 'approved' || draft.stage === 'published';
    const action =
        draft.stage === 'in_review'
            ? { label: 'Review', step: 4, primary: true }
            : draft.stage === 'approved'
              ? {
                    label: permissions.canPublish
                        ? 'Open publishing'
                        : 'View publishing status',
                    step: 5,
                    primary: false,
                }
              : {
                    label:
                        draft.stage === 'published'
                            ? 'Open workspace'
                            : 'Continue draft',
                    step: undefined,
                    primary: false,
                };
    return (
        <article className="pm-acs-card pm-acs-course-row">
            <div>
                <h3>{draft.title || 'Untitled course'}</h3>
                <p>
                    <AcsTag>AI generated</AcsTag>{' '}
                    <AcsTag tone={done ? 'green' : 'ink'}>
                        {draft.stageLabel}
                    </AcsTag>{' '}
                    <AcsTag tone="ink">{draft.tier}</AcsTag>{' '}
                    <span className="pm-acs-small">
                        {draft.lessonCount} lessons · {draft.reviewedCount}{' '}
                        reviewed
                    </span>
                </p>
                {draft.stage === 'approved' && !permissions.canPublish && (
                    <p className="pm-acs-small">
                        {permissions.publishEnabled
                            ? 'Approved. A staff member with course publishing permission can release it.'
                            : 'Approved. AI course publishing is switched off for this site.'}
                    </p>
                )}
                {draft.hasRelease && <AcsRollupLine rollup={draft.rollup} />}
            </div>
            <AcsActions>
                <AcsLink
                    href={acsPaths.workspace(draft.id, action.step)}
                    variant={action.primary ? 'primary' : 'outline'}
                >
                    {action.label}
                </AcsLink>
                {draft.hasRelease && (
                    <AcsButton
                        onClick={() =>
                            visit(draft.analyticsHref || acsPaths.analytics)
                        }
                    >
                        Analytics
                    </AcsButton>
                )}
                {canDiscard && (
                    <AcsButton
                        disabled={busy}
                        onClick={() => setDiscarding(true)}
                    >
                        Delete draft
                    </AcsButton>
                )}
            </AcsActions>
            <AcsConfirmDialog
                open={discarding}
                title="Delete this draft?"
                confirmLabel="Delete draft"
                busy={busy}
                onConfirm={() =>
                    router.delete(acsUrl.destroy(draft.id), {
                        preserveScroll: true,
                        onStart: () => setBusy(true),
                        onFinish: () => {
                            setBusy(false);
                            setDiscarding(false);
                        },
                    })
                }
                onClose={() => setDiscarding(false)}
            >
                <p>
                    The draft and its lessons are permanently deleted and
                    cannot be recovered. Any version already published to the
                    catalogue stays available to learners.
                </p>
            </AcsConfirmDialog>
        </article>
    );
}

/** Inventory row for a Course library course made outside AI authoring. */
export function AcsLibraryRow({
    course,
    permissions,
}: {
    course: AcsBuiltInCourse;
    permissions: AcsPermissions;
}) {
    const [deleting, setDeleting] = useState(false);
    // Deletion is blocked by the server once learners are enrolled (archive instead),
    // so the option is only offered for admins on a course with no enrolments.
    const canDelete = permissions.isAdminView && course.rollup.enrolled === 0;
    return (
        <article className="pm-acs-card pm-acs-course-row">
            <div>
                <h3>{course.title || 'Untitled course'}</h3>
                <p>
                    <AcsTag tone="ink">Course library</AcsTag>{' '}
                    <AcsTag tone={course.isPublished ? 'green' : 'ink'}>
                        {course.isPublished ? 'Published' : 'Draft'}
                    </AcsTag>{' '}
                    <AcsTag tone="ink">{tierLabel(course.accessTier)}</AcsTag>{' '}
                    <span className="pm-acs-small">
                        {[
                            course.level,
                            course.minutes ? `${course.minutes} min` : '',
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                </p>
                {course.isPublished && <AcsRollupLine rollup={course.rollup} />}
            </div>
            <AcsActions>
                {course.editHref && (
                    <AcsLink href={course.editHref} variant="outline">
                        Edit in library
                    </AcsLink>
                )}
                {course.learnerHref && (
                    <AcsLink href={course.learnerHref} variant="outline">
                        Learner view
                    </AcsLink>
                )}
                {course.analyticsHref && (
                    <AcsButton onClick={() => visit(course.analyticsHref!)}>
                        Analytics
                    </AcsButton>
                )}
                {canDelete && (
                    <AcsButton onClick={() => setDeleting(true)}>
                        Delete course
                    </AcsButton>
                )}
            </AcsActions>
            {canDelete && (
                <DeleteContentDialog
                    open={deleting}
                    kind="course"
                    endpoint={`/admin/learning/courses/${course.id}`}
                    onClose={() => setDeleting(false)}
                    onDeleted={() => router.reload()}
                />
            )}
        </article>
    );
}

const tierLabel = (tier: string) =>
    tier ? tier.charAt(0).toUpperCase() + tier.slice(1) : 'Free';

/**
 * "Published & archived versions" card. Archiving asks for confirmation first
 * (an approved fix; the prototype archived immediately).
 */
export function AcsReleaseList({
    releases,
    permissions,
    archivedOnly = false,
}: {
    releases: AcsRelease[];
    permissions: AcsPermissions;
    archivedOnly?: boolean;
}) {
    const [pending, setPending] = useState<AcsRelease | null>(null);
    const [busy, setBusy] = useState(false);
    const rows = archivedOnly
        ? releases.filter((release) => release.archived)
        : releases;
    const archive = () => {
        if (!pending) return;
        router.post(
            acsUrl.archiveRelease(pending.id),
            {},
            {
                preserveScroll: true,
                onStart: () => setBusy(true),
                onFinish: () => {
                    setBusy(false);
                    setPending(null);
                },
            },
        );
    };
    return (
        <AcsCard
            title={
                archivedOnly
                    ? 'Archived versions'
                    : 'Published & archived versions'
            }
        >
            {rows.length ? (
                rows.map((release) => (
                    <AcsVersionRow key={release.id}>
                        <div>
                            <b>{release.title}</b>
                            <p className="pm-acs-small">
                                v{release.revision} · {release.tier} ·{' '}
                                {release.archived ? 'Archived' : 'In catalogue'}
                            </p>
                        </div>
                        <AcsActions>
                            <AcsButton
                                onClick={() => visit(release.analyticsHref)}
                            >
                                Analytics
                            </AcsButton>
                            {!release.archived && release.learnerHref && (
                                <AcsLink href={release.learnerHref}>
                                    Learner view
                                </AcsLink>
                            )}
                            {!release.archived &&
                                permissions.isAdminView &&
                                permissions.canReview && (
                                    <AcsButton
                                        onClick={() => setPending(release)}
                                    >
                                        Archive
                                    </AcsButton>
                                )}
                        </AcsActions>
                    </AcsVersionRow>
                ))
            ) : (
                <p>
                    No matching releases yet. Built-in courses are listed under
                    All Courses.
                </p>
            )}
            <AcsConfirmDialog
                open={!!pending}
                title="Archive this version?"
                confirmLabel="Archive version"
                busy={busy}
                onConfirm={archive}
                onClose={() => setPending(null)}
            >
                <p>
                    It leaves the learner catalogue. Learners already enrolled
                    keep access to this version.
                </p>
            </AcsConfirmDialog>
        </AcsCard>
    );
}
