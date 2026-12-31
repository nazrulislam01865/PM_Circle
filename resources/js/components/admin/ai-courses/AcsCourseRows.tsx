import { applicationUrl } from '@/lib/application-url';
import { CourseInUseDialog } from '@/components/admin/learning/CourseInUseDialog';
import { DeleteContentDialog } from '@/components/pm/DeleteContentDialog';
import { useAdminAccess } from '@/lib/admin-access';
import { router } from '@inertiajs/react';
import { useState } from 'react';
import type {
    AcsBuiltInCourse,
    AcsDraftSummary,
    AcsPermissions,
    AcsRelease,
} from '@/types/ai-courses';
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

/**
 * Delete for one All Courses row. A course with enrolled people keeps the button, but it only explains
 * that the course must be archived in the Course library instead.
 */
function AcsDeleteCourse({ title, courseId, draftId, enrolled }: { title: string; courseId: number; draftId?: number; enrolled: number }) {
    const { can } = useAdminAccess();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    if (!can('courses.delete')) return null;
    const close = () => setOpen(false);
    const name = title || 'Untitled course';
    const removeDraft = () =>
        router.delete(acsUrl.destroy(draftId!), {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => { setBusy(false); close(); },
        });
    return (
        <>
            <AcsButton className={enrolled ? 'is-unavailable' : undefined} aria-disabled={enrolled > 0 || undefined} disabled={busy}
                title={enrolled ? 'People are enrolled. Archive this course instead.' : undefined} aria-label={`Delete ${name}`} onClick={() => setOpen(true)}>
                Delete course
            </AcsButton>
            {open && enrolled > 0 && (
                <CourseInUseDialog title={name} enrolled={enrolled} actionLabel="Go to Course library" onClose={close}
                    onAction={() => visit(`/admin/learning/courses?search=${encodeURIComponent(title.slice(0, 120))}`)} />
            )}
            {open && !enrolled && (
                <DeleteContentDialog open kind="course" endpoint={`/admin/learning/courses/${courseId}`} onClose={close}
                    description={`${name} will be removed from the Course library${draftId === undefined ? '' : ', together with its AI draft,'} and unavailable to learners.`}
                    onDeleted={() => (draftId === undefined ? router.reload() : removeDraft())} />
            )}
        </>
    );
}

/** Inventory row for one authoring draft (All Courses and Review Queue). */
export function AcsDraftRow({
    draft,
    permissions,
    deletable = false,
}: {
    draft: AcsDraftSummary;
    permissions: AcsPermissions;
    deletable?: boolean;
}) {
    const [discarding, setDiscarding] = useState(false);
    const [busy, setBusy] = useState(false);
    const canDiscard = permissions.isAdminView && permissions.canEdit;
    const { can } = useAdminAccess();
    // On All Courses a published draft is removed together with its library course.
    const deletesCourse = deletable && draft.courseId !== null && can('courses.delete');
    const done = draft.stage === 'approved' || draft.stage === 'published';
    const canEdit = permissions.canEdit && draft.canEdit;
    // A course that is written opens where its lessons are read and edited; an unfinished one where it was left.
    const written = done || draft.stage === 'in_review';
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
              : canEdit
                ? null
                : { label: 'Open workspace', step: undefined, primary: false };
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
                    {draft.hasRelease && draft.stage !== 'published' && <><AcsTag>Unpublished changes</AcsTag>{' '}</>}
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
                {canEdit && (
                    <AcsLink
                        href={acsPaths.workspace(draft.id, written ? 4 : undefined)}
                        variant={action?.primary ? 'outline' : 'primary'}
                    >
                        Edit course
                    </AcsLink>
                )}
                {action && (
                    <AcsLink
                        href={acsPaths.workspace(draft.id, action.step)}
                        variant={action.primary ? 'primary' : 'outline'}
                    >
                        {action.label}
                    </AcsLink>
                )}
                {draft.hasRelease && (
                    <AcsButton
                        onClick={() =>
                            visit(draft.analyticsHref || acsPaths.analytics)
                        }
                    >
                        Analytics
                    </AcsButton>
                )}
                {draft.historyHref && <AcsLink href={draft.historyHref} variant="outline">History</AcsLink>}
                {deletesCourse ? (
                    <AcsDeleteCourse title={draft.title} courseId={draft.courseId!} draftId={draft.id} enrolled={draft.enrolledCount} />
                ) : canDiscard && (
                    <AcsButton disabled={busy} onClick={() => setDiscarding(true)}>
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
                    {course.hasUnpublishedChanges && <><AcsTag>Unpublished changes</AcsTag>{' '}</>}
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
                    <AcsLink href={course.editHref} variant="primary">
                        Edit course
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
                {course.isPublished && course.historyHref && <AcsLink href={course.historyHref} variant="outline">History</AcsLink>}
                {permissions.isAdminView && (
                    <AcsDeleteCourse title={course.title} courseId={course.id} enrolled={course.enrolledCount} />
                )}
            </AcsActions>
        </article>
    );
}

const tierLabel = (tier: string) =>
    tier ? tier.charAt(0).toUpperCase() + tier.slice(1) : 'Free';

/**
 * "All versions" card. Archiving asks for confirmation first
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
                    : 'All versions'
            }
        >
            {rows.length ? (
                rows.map((release) => (
                    <AcsVersionRow key={release.id}>
                        <div>
                            <b>{release.title}</b>
                            <p className="pm-acs-small">
                                v{release.revision} · {release.tier} ·{' '}
                                {!release.archived
                                    ? 'Learners see this'
                                    : releases.some((other) => other.draftId === release.draftId && other.revision > release.revision)
                                      ? 'Earlier version'
                                      : 'Archived'}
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
