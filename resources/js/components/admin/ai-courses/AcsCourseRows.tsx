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
function AcsDeleteCourse({ title, courseId, draftId, enrolled }: { title: string; courseId: number | null; draftId?: number; enrolled: number }) {
    const { can } = useAdminAccess();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    if (!can('courses.delete') || (courseId === null && draftId === undefined)) return null;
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
                Delete
            </AcsButton>
            {open && enrolled > 0 && (
                <CourseInUseDialog title={name} enrolled={enrolled} actionLabel="Go to Course library" onClose={close}
                    onAction={() => visit(`/admin/learning/courses?search=${encodeURIComponent(title.slice(0, 120))}`)} />
            )}
            {open && !enrolled && courseId !== null && (
                <DeleteContentDialog open kind="course" endpoint={`/admin/learning/courses/${courseId}`} onClose={close}
                    description={`${name} will be removed from the Course library${draftId === undefined ? '' : ', together with its AI draft,'} and unavailable to learners.`}
                    onDeleted={() => (draftId === undefined ? router.reload() : removeDraft())} />
            )}
            {courseId === null && (
                <AcsConfirmDialog open={open} title="Delete this draft?" confirmLabel="Delete draft" busy={busy} onConfirm={removeDraft} onClose={close}>
                    <p>{name} and its lesson drafts will be deleted. This cannot be undone.</p>
                </AcsConfirmDialog>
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
                {deletable && <AcsDeleteCourse title={draft.title} courseId={draft.courseId} draftId={draft.id} enrolled={draft.enrolledCount} />}
            </AcsActions>
        </article>
    );
}

/** Inventory row for a Course library course made outside AI authoring. */
export function AcsLibraryRow({ course }: { course: AcsBuiltInCourse }) {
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
                <AcsDeleteCourse title={course.title} courseId={course.id} enrolled={course.enrolledCount} />
            </AcsActions>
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
