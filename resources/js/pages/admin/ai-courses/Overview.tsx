import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsHero,
    AcsLink,
    AcsTag,
} from '@/components/admin/ai-courses/AcsPrimitives';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import type { AcsOverviewProps } from '@/types/ai-courses';

/** Course section landing: "What needs your attention?" */
export default function Overview({
    permissions,
    lastDraft,
    inReview,
    approved,
    issueCount,
    latestIssueDraftId,
    links,
}: AcsOverviewProps) {
    const open = (draft: number, step?: number) =>
        router.visit(applicationUrl(acsPaths.workspace(draft, step)));
    const activity = [
        [links.analytics, 'Course Analytics'],
        [links.challengeActivity, 'Challenge activity'],
        [links.newsActivity, 'News activity'],
        [links.aiUsage, 'AI Usage & Limits'],
    ].filter((item): item is [string, string] => !!item[0]);

    return (
        <AcsPage title="Course overview" active={acsPaths.overview}>
            <AcsHero
                action={
                    permissions.isAdminView ? (
                        <AcsLink href={acsPaths.create} variant="primary">
                            + Create Course
                        </AcsLink>
                    ) : (
                        <AcsLink href={acsPaths.review} variant="primary">
                            Open Review Queue
                        </AcsLink>
                    )
                }
            >
                <AcsTag tone="green">Admin workspace</AcsTag>
                <h2>What needs your attention?</h2>
                <p>
                    Jump straight into your course work, review queue, or a
                    generation issue.
                </p>
            </AcsHero>
            <div className="pm-acs-shortcuts">
                <AcsCard title="Continue last draft">
                    {lastDraft ? (
                        <>
                            <p>{lastDraft.title || 'Untitled course'}</p>
                            <AcsActions>
                                <AcsButton onClick={() => open(lastDraft.id)}>
                                    Continue drafting
                                </AcsButton>
                            </AcsActions>
                        </>
                    ) : (
                        <>
                            <p>No draft in progress.</p>
                            <AcsLink href={acsPaths.index}>All Courses</AcsLink>
                        </>
                    )}
                </AcsCard>
                <AcsCard title="Needs review">
                    <p>
                        <b>{inReview}</b> waiting for review · <b>{approved}</b>{' '}
                        approved
                    </p>
                    <AcsActions>
                        <AcsLink href={acsPaths.review} variant="outline">
                            Open Review Queue
                        </AcsLink>
                    </AcsActions>
                </AcsCard>
                <AcsCard title="Generation issues">
                    <p>
                        <b>{issueCount}</b> course drafts need a job check
                    </p>
                    {issueCount && latestIssueDraftId ? (
                        <AcsActions>
                            <AcsButton
                                onClick={() => open(latestIssueDraftId, 3)}
                            >
                                Inspect latest issue
                            </AcsButton>
                        </AcsActions>
                    ) : (
                        links.testLab && (
                            <AcsActions>
                                <AcsLink href={links.testLab} variant="outline">
                                    Open Test Lab
                                </AcsLink>
                            </AcsActions>
                        )
                    )}
                </AcsCard>
            </div>
            <AcsCard title="Module activity">
                <p>
                    Detailed data stays inside each module. Course signals come
                    from platform enrolments, progress and reviews.
                </p>
                {activity.length > 0 && (
                    <AcsActions>
                        {activity.map(([href, label]) => (
                            <AcsLink key={label} href={href} variant="outline">
                                {label}
                            </AcsLink>
                        ))}
                    </AcsActions>
                )}
            </AcsCard>
        </AcsPage>
    );
}
