import {
    AcsFunnelRow,
    AcsMetric,
    AcsMetrics,
    AcsTable,
} from '@/components/admin/ai-courses/AcsData';
import {
    AcsFields,
    AcsForm,
    AcsSelect,
} from '@/components/admin/ai-courses/AcsField';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsNotice,
    AcsTag,
    AcsVersionRow,
} from '@/components/admin/ai-courses/AcsPrimitives';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import type {
    AcsAnalyticsProps,
    AcsAnalyticsTab,
    AcsFeedback,
    AcsFunnel,
    AcsLearnerRow,
    AcsLessonProgress,
    AcsOption,
} from '@/types/ai-courses';

const periods: AcsOption[] = [
    { value: '7', label: 'Last 7 days' },
    { value: '30', label: 'Last 30 days' },
    { value: 'all', label: 'All time' },
];
const scopes: AcsOption[] = [
    { value: 'version', label: 'Selected version' },
    { value: 'family', label: 'All versions of this course' },
];
const defaultSources: AcsOption[] = [
    { value: 'platform', label: 'Platform records' },
];

function Performance({
    funnel,
    lessons,
    family,
}: {
    funnel: AcsFunnel;
    lessons: AcsLessonProgress[] | null;
    family: boolean;
}) {
    const max = Math.max(
        1,
        funnel.viewed,
        funnel.enrolled,
        funnel.started,
        funnel.completed,
    );
    return (
        <>
            <AcsCard title="Learning funnel">
                <p>
                    Unique learners in this cohort. The period uses the first
                    course view, or first enrolment if no view was recorded.
                </p>
                <AcsMetrics>
                    <AcsMetric label="Viewing" value={funnel.viewed} />
                    <AcsMetric label="Enrolled" value={funnel.enrolled} />
                    <AcsMetric label="Started" value={funnel.started} />
                    <AcsMetric
                        label="Progressing"
                        value={funnel.progressing}
                        hint="At least one lesson complete, course not finished"
                    />
                    <AcsMetric label="Completed" value={funnel.completed} />
                </AcsMetrics>
                <AcsFunnelRow label="Viewed" value={funnel.viewed} max={max} />
                <AcsFunnelRow
                    label="Enrolled"
                    value={funnel.enrolled}
                    max={max}
                />
                <AcsFunnelRow
                    label="Started"
                    value={funnel.started}
                    max={max}
                />
                <AcsFunnelRow
                    label="Completed"
                    value={funnel.completed}
                    max={max}
                />
                {funnel.viewed ? (
                    <p className="pm-acs-small">
                        Viewed and enrolled: {funnel.viewToEnrolPct ?? 0}% of
                        recorded viewers.
                    </p>
                ) : (
                    <AcsNotice>No course views in this cohort.</AcsNotice>
                )}
            </AcsCard>
            <AcsCard title="Lesson progress">
                {family ? (
                    <p>
                        Choose one version to compare individual lessons.
                        Different versions can have different lesson structures.
                    </p>
                ) : lessons?.length ? (
                    <>
                        <p>
                            “Not yet complete” is a signal to review, not proof
                            the learner dropped out.
                        </p>
                        <AcsTable
                            head={[
                                'Lesson',
                                'Started',
                                'Complete',
                                'Not yet complete',
                            ]}
                            rows={lessons.map((lesson) => [
                                lesson.title,
                                lesson.started,
                                lesson.complete,
                                lesson.started - lesson.complete,
                            ])}
                        />
                    </>
                ) : (
                    <p>No lessons yet.</p>
                )}
            </AcsCard>
        </>
    );
}

function Learners({
    learners,
    adminView,
}: {
    learners: AcsLearnerRow[] | null;
    adminView: boolean;
}) {
    if (!adminView)
        return (
            <AcsCard title="Learners">
                <AcsNotice>
                    This drill-down is available only in Admin view. Reviewers
                    can see aggregate performance.
                </AcsNotice>
            </AcsCard>
        );
    const rows = learners ?? [];
    return (
        <AcsCard title="Learners">
            <p>
                Enrolled learners only. No names, private notes, highlights, or
                quiz responses are shown.
            </p>
            {rows.length ? (
                <AcsTable
                    head={[
                        'Learner code',
                        'Status',
                        'Enrolled',
                        'Lessons complete',
                        'Last recorded milestone',
                    ]}
                    rows={rows.map((row) => [
                        row.code,
                        row.status,
                        row.enrolledAt ?? '—',
                        `${row.lessonsComplete} / ${row.lessonsTotal}`,
                        row.lastMilestone ?? '—',
                    ])}
                />
            ) : (
                <p>No enrolments in this cohort.</p>
            )}
        </AcsCard>
    );
}

function Feedback({ feedback }: { feedback: AcsFeedback | null }) {
    const f = feedback ?? {
        ratingAverage: null,
        ratingCount: 0,
        likes: 0,
        helpfulYes: 0,
        helpfulResponses: 0,
        notHelpful: 0,
        openIssues: 0,
        reports: [],
    };
    return (
        <>
            <AcsCard title="Feedback signals">
                <AcsMetrics>
                    <AcsMetric
                        label="Average rating"
                        value={
                            f.ratingCount && f.ratingAverage !== null
                                ? `${f.ratingAverage.toFixed(1)} / 5`
                                : '—'
                        }
                        hint={`${f.ratingCount} ratings`}
                    />
                    <AcsMetric label="Likes" value={f.likes} />
                    <AcsMetric
                        label="Helpful"
                        value={`${f.helpfulYes} / ${f.helpfulResponses}`}
                        hint="Yes votes / responses"
                    />
                    <AcsMetric label="Not yet helpful" value={f.notHelpful} />
                    <AcsMetric label="Open issues" value={f.openIssues} />
                </AcsMetrics>
                <p className="pm-acs-small">
                    Likes, helpful responses and ratings are separate signals. A
                    small number of ratings is not a reliable trend.
                </p>
            </AcsCard>
            <AcsCard title="Issue reports">
                {f.reports.length ? (
                    f.reports.map((report) => (
                        <AcsVersionRow
                            key={report.key}
                            className="pm-acs-report"
                        >
                            <div>
                                <b>{report.kind}</b>{' '}
                                <AcsTag
                                    tone={
                                        report.status === 'Resolved'
                                            ? 'green'
                                            : 'ink'
                                    }
                                >
                                    {report.status}
                                </AcsTag>
                                <p className="pm-acs-small">
                                    {report.key} · {report.date} ·{' '}
                                    {report.lesson ?? 'Course-level'}
                                </p>
                                <p>{report.note}</p>
                            </div>
                        </AcsVersionRow>
                    ))
                ) : (
                    <p>No issues for this course and data filter.</p>
                )}
            </AcsCard>
        </>
    );
}

/** Course Analytics: funnel, lesson progress, anonymous learners (Admin view) and feedback. */
export default function Analytics({
    permissions,
    filters,
    courses,
    funnel,
    lessons,
    learners,
    feedback,
    sources,
}: AcsAnalyticsProps) {
    const [draft, setDraft] = useState({
        course: filters.course,
        period: filters.period as string,
        source: filters.source as string,
        scope: filters.scope as string,
    });
    const tabs: [AcsAnalyticsTab, string][] = [
        ['performance', 'Performance'],
        ...(permissions.isAdminView
            ? [['learners', 'Learners'] as [AcsAnalyticsTab, string]]
            : []),
        ['feedback', 'Feedback'],
    ];
    const go = (query: Record<string, string>) =>
        router.get(applicationUrl(acsPaths.analytics), query, {
            preserveScroll: true,
        });
    const apply = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        go({ ...draft, tab: filters.tab });
    };
    const sourceOptions = sources?.length ? sources : defaultSources;

    if (!courses.length)
        return (
            <AcsPage title="Course Analytics" active={acsPaths.analytics}>
                <p>No courses available.</p>
            </AcsPage>
        );

    return (
        <AcsPage title="Course Analytics" active={acsPaths.analytics}>
            <AcsNotice>
                <b>Platform data.</b> Counts come from signed-in learners’
                course views, enrolments, progress and reviews. Learner names
                and private notes are never shown.
            </AcsNotice>
            <AcsCard title="Course & cohort">
                <AcsForm onSubmit={apply}>
                    <AcsFields>
                        <AcsSelect
                            label="Course version"
                            name="course"
                            options={courses}
                            value={draft.course}
                            onChange={(event) =>
                                setDraft({
                                    ...draft,
                                    course: event.target.value,
                                })
                            }
                        />
                        <AcsSelect
                            label="Cohort window"
                            name="period"
                            options={periods}
                            value={draft.period}
                            onChange={(event) =>
                                setDraft({
                                    ...draft,
                                    period: event.target.value,
                                })
                            }
                        />
                        <AcsSelect
                            label="Data source"
                            name="source"
                            options={sourceOptions}
                            value={draft.source}
                            onChange={(event) =>
                                setDraft({
                                    ...draft,
                                    source: event.target.value,
                                })
                            }
                        />
                        <AcsSelect
                            label="Version scope"
                            name="scope"
                            options={scopes}
                            value={draft.scope}
                            onChange={(event) =>
                                setDraft({
                                    ...draft,
                                    scope: event.target.value,
                                })
                            }
                        />
                    </AcsFields>
                    <AcsActions>
                        <AcsButton type="submit" variant="primary">
                            Apply filters
                        </AcsButton>
                    </AcsActions>
                </AcsForm>
            </AcsCard>
            <nav className="pm-acs-nav" aria-label="Course data views">
                {tabs.map(([key, label]) => (
                    <AcsButton
                        key={key}
                        active={filters.tab === key}
                        aria-pressed={filters.tab === key}
                        onClick={() => go({ ...filters, tab: key })}
                    >
                        {label}
                    </AcsButton>
                ))}
            </nav>
            {filters.tab === 'learners' ? (
                <Learners
                    learners={learners}
                    adminView={permissions.isAdminView}
                />
            ) : filters.tab === 'feedback' ? (
                <Feedback feedback={feedback} />
            ) : (
                <Performance
                    funnel={funnel}
                    lessons={lessons}
                    family={filters.scope === 'family'}
                />
            )}
        </AcsPage>
    );
}
