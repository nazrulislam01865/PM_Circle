import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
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

/** Inventory row for one authoring draft (All Courses and Review Queue). */
export function AcsDraftRow({
    draft,
    permissions, actions, archived = false, inactiveDraft = false, detail,
}: {
    actions?: ReactNode; detail?: ReactNode; archived?: boolean; inactiveDraft?: boolean;
    draft: AcsDraftSummary;
    permissions: AcsPermissions;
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
                {detail}
                <h3>{draft.title || 'Untitled course'}</h3>
                <p>
                    <AcsTag>AI generated</AcsTag>{' '}
                    <AcsTag tone={done ? 'green' : 'ink'}>
                        {archived ? 'Archived' : draft.stageLabel}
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
                {!inactiveDraft && <AcsLink
                    href={acsPaths.workspace(draft.id, action.step)}
                    variant={action.primary ? 'primary' : 'outline'}
                >
                    {action.label}
                </AcsLink>}
                {actions}
                {draft.hasRelease && (
                    <AcsButton
                        onClick={() =>
                            visit(draft.analyticsHref || acsPaths.analytics)
                        }
                    >
                        Analytics
                    </AcsButton>
                )}
            </AcsActions>
        </article>
    );
}

/** Inventory row for a Course library course made outside AI authoring. */
export function AcsLibraryRow({ course, actions, archived = false, detail }: { course: AcsBuiltInCourse; actions?: ReactNode; archived?: boolean; detail?: ReactNode }) {
    return (
        <article className="pm-acs-card pm-acs-course-row">
            <div>
                {detail}
                <h3>{course.title || 'Untitled course'}</h3>
                <p>
                    <AcsTag tone="ink">Course library</AcsTag>{' '}
                    <AcsTag tone={course.isPublished ? 'green' : 'ink'}>
                        {archived ? 'Archived' : course.isPublished ? 'Published' : 'Draft'}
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
                {(course.isPublished || archived) && <AcsRollupLine rollup={course.rollup} />}
            </div>
            <AcsActions>
                {course.editHref && (
                    <AcsLink href={course.editHref} variant="outline">
                        Edit in library
                    </AcsLink>
                )}
                {actions}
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
