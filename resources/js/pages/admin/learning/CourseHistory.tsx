import { router, usePage } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { AcsConfirmDialog } from '@/components/admin/ai-courses/AcsConfirmDialog';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import { AcsActions, AcsButton, AcsCard, AcsHero, AcsLink, AcsState, AcsTag } from '@/components/admin/ai-courses/AcsPrimitives';
import { ChangeList, changeSummary, ChangeTag } from '@/components/admin/course-updates/ChangeList';
import { count, type ChangeCounts, type ChangeKind, type FieldChange, type LessonChange, type UpdateCourse } from '@/components/admin/course-updates/types';
import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import { applicationUrl } from '@/lib/application-url';

type Version = {
    version: number; live: boolean; title: string; lessonCount: number; note: string | null; notified: boolean; overrideReason: string | null;
    publishedBy: string | null; publishedAt: string; source: string; counts: ChangeCounts | null; fields: string[];
    lessons: { title: string; kind: ChangeKind; moved: boolean }[];
};
type OpenVersion = {
    version: number; title: string; summary: string; overview: string; objectives: string[];
    lessons: { title: string; section: string; outcome: string; sections: { heading: string; body: string }[]; takeaway: string }[];
    since: { fields: FieldChange[]; lessons: LessonChange[]; total: number };
};
type Props = { course: UpdateCourse; editable: boolean; hasUnpublishedChanges: boolean; versions: Version[]; open: OpenVersion | null };

const when = (value: string) => new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function OpenedVersion({ course, open, live, onRestore }: { course: UpdateCourse; open: OpenVersion; live: boolean; onRestore?: () => void }) {
    return (
        <>
            <AcsCard title={`Version ${open.version}: ${open.title}`}>
                <p>{live ? 'This is what learners see now.' : 'This is how the course read then. Open a lesson to read it. Looking changes nothing.'}</p>
                {onRestore && <AcsActions><AcsButton onClick={onRestore}>Bring back this version</AcsButton></AcsActions>}
                {open.summary && <LessonFormattedText text={open.summary} />}
                {open.objectives.length > 0 && <><h3>Learning goals</h3><ul>{open.objectives.map((goal) => <li key={goal}>{goal}</li>)}</ul></>}
                <h3>Lessons</h3>
                <ul className="pm-acs-cu-list">
                    {open.lessons.map((lesson, index) => (
                        <li className="pm-acs-cu-row" key={index}>
                            <details>
                                <summary><span><b>{index + 1}. {lesson.title}</b>{lesson.section && <small>{lesson.section}</small>}</span><ChevronDown size={18} aria-hidden="true" /></summary>
                                <div className="pm-acs-cu-reading">
                                    {lesson.outcome && <p><b>By the end: </b>{lesson.outcome}</p>}
                                    {lesson.sections.map((section, part) => <section key={part}>{section.heading && <h4>{section.heading}</h4>}<LessonFormattedText text={section.body} /></section>)}
                                    {lesson.takeaway && <><h4>Key takeaways</h4><LessonFormattedText text={lesson.takeaway} /></>}
                                </div>
                            </details>
                        </li>
                    ))}
                </ul>
            </AcsCard>
            {!live && (
                <AcsCard title={`What changed from version ${open.version} to version ${course.version}`}>
                    <ChangeList fields={open.since.fields} lessons={open.since.lessons} />
                </AcsCard>
            )}
        </>
    );
}

/** Every published version of a course, newest first. */
export default function CourseHistory({ course, editable, hasUnpublishedChanges, versions, open }: Props) {
    const { flash, errors } = usePage<{ flash?: { status?: string }; errors?: Record<string, string> }>().props;
    const [restoring, setRestoring] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const error = Object.values(errors ?? {})[0];
    const openIsLive = versions.find((version) => version.version === open?.version)?.live ?? false;
    const restore = () => router.post(applicationUrl(`${course.historyHref}/${restoring}/restore`), {}, {
        onStart: () => setBusy(true),
        onFinish: () => { setBusy(false); setRestoring(null); },
    });
    return (
        <AcsPage title="Course history" active="/admin/learning/courses">
            <AcsHero action={editable ? <AcsLink href={course.workspaceHref ?? course.editHref} variant="outline">Edit course</AcsLink> : undefined}>
                <AcsLink href={open ? course.historyHref : '/admin/learning/ai-courses/all'}>{open ? 'All versions' : 'All Courses'}</AcsLink>
                <h2>{course.title}</h2>
                <p>{course.live ? `Learners see version ${course.version}` : 'Not published now'} · {count(course.learners, 'learner')}{hasUnpublishedChanges && ' · Has unpublished changes'}</p>
            </AcsHero>
            {flash?.status && <AcsState tone="success" role="status">{flash.status}</AcsState>}
            {error && <AcsState tone="error" role="alert">{error}</AcsState>}
            {open ? <OpenedVersion course={course} open={open} live={openIsLive} onRestore={editable && !openIsLive ? () => setRestoring(open.version) : undefined} /> : (
                <AcsCard title="Published versions">
                    {versions.length === 0 ? <p>No versions yet. The first one is kept when the course is published or changed.</p> : (
                        <ol className="pm-acs-cu-history">
                            {versions.map((version) => (
                                <li key={version.version}>
                                    <header>
                                        <h3>Version {version.version}</h3>
                                        {version.live && <AcsTag tone="green">{course.live ? 'Learners see this' : 'Latest'}</AcsTag>}
                                        {version.notified && <AcsTag tone="ink">Learners notified</AcsTag>}
                                    </header>
                                    <p className="pm-acs-small">{when(version.publishedAt)}{version.publishedBy && ` · ${version.publishedBy}`} · {count(version.lessonCount, 'lesson')}</p>
                                    {version.note && <p>{version.note}</p>}
                                    <p>{version.counts ? changeSummary(version.counts, version.fields.length) || 'No text changes' : 'First version kept'}</p>
                                    {version.overrideReason && <p className="pm-acs-small"><b>Published over the limits by a super admin: </b>{version.overrideReason}</p>}
                                    {(version.lessons.length > 0 || version.fields.length > 0) && (
                                        <details>
                                            <summary>What changed</summary>
                                            <ul>
                                                {version.lessons.map((lesson, index) => <li key={index}>{lesson.title} <ChangeTag kind={lesson.kind} moved={lesson.moved} /></li>)}
                                                {version.fields.map((field) => <li key={field}>{field}</li>)}
                                            </ul>
                                        </details>
                                    )}
                                    <AcsActions>
                                        <AcsLink href={`${course.historyHref}?version=${version.version}`} variant="outline">Read this version</AcsLink>
                                        {editable && !version.live && <AcsButton onClick={() => setRestoring(version.version)}>Bring back</AcsButton>}
                                    </AcsActions>
                                </li>
                            ))}
                        </ol>
                    )}
                </AcsCard>
            )}
            <AcsConfirmDialog open={restoring !== null} title={`Bring back version ${restoring ?? ''}?`} confirmLabel="Bring back" busy={busy} onConfirm={restore} onClose={() => setRestoring(null)}>
                <p>It becomes your unpublished changes. Learners see no difference until you check it and publish it.</p>
                {hasUnpublishedChanges && <p><b>Your current unpublished changes are replaced.</b></p>}
            </AcsConfirmDialog>
        </AcsPage>
    );
}
