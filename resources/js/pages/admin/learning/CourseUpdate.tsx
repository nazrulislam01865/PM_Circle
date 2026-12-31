import { router, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { AcsConfirmDialog } from '@/components/admin/ai-courses/AcsConfirmDialog';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import { AcsActions, AcsButton, AcsCard, AcsHero, AcsLink, AcsState } from '@/components/admin/ai-courses/AcsPrimitives';
import { ChangeList, changeSummary } from '@/components/admin/course-updates/ChangeList';
import { limitsMet, TellLearners, UpdateLimits, useUpdateAnswers } from '@/components/admin/course-updates/PublishUpdate';
import { count, type CourseUpdatePlan, type UpdateCourse } from '@/components/admin/course-updates/types';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';

type Props = { course: UpdateCourse; revision: string | null; outdated: boolean; update: CourseUpdatePlan | null };

/** Course library: check what changed, tell learners, publish. Learners see none of it before that. */
export default function CourseUpdate({ course, revision, outdated, update }: Props) {
    const { can } = useAdminAccess();
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    const form = useUpdateAnswers(update);
    const [busy, setBusy] = useState(false);
    const [discarding, setDiscarding] = useState(false);
    const [error, setError] = useState('');
    const [refused, setRefused] = useState('');
    const sending = useRef(false);
    const url = applicationUrl(course.reviewHref);
    const send = (method: 'post' | 'delete', path: string, data: Record<string, string | boolean | null> = {}) => {
        if (sending.current) return;
        sending.current = true;
        setBusy(true);
        setError('');
        router.visit(path, {
            method, data, preserveScroll: 'errors',
            onError: (errors) => {
                setRefused(String(errors.limits ?? ''));
                const { limits: _limits, copy: _copy, ...rest } = errors;
                setError(String(Object.values(rest)[0] ?? ''));
            },
            onFinish: () => { sending.current = false; setBusy(false); setDiscarding(false); },
        });
    };
    return (
        <AcsPage title="Review and publish update" active="/admin/learning/courses">
            <AcsHero action={<AcsLink href={course.historyHref} variant="outline">Course history</AcsLink>}>
                <AcsLink href={course.editHref}>Back to editing</AcsLink>
                <h2>{course.title}</h2>
                <p>{course.live ? `Learners see version ${course.version}` : 'Not published now'} · {count(course.learners, 'learner')}</p>
            </AcsHero>
            {flash?.status && <AcsState tone="success" role="status">{flash.status}</AcsState>}
            {!update || !revision ? (
                <AcsCard title="No unpublished changes">
                    <p>Learners already see the latest version of this course.</p>
                    <AcsActions><AcsLink href={course.editHref} variant="primary">Edit course</AcsLink></AcsActions>
                </AcsCard>
            ) : (
                <>
                    {outdated && <AcsState tone="warning" role="status">Another update went live after these changes were started. Check the list below: publishing replaces what learners see now.</AcsState>}
                    <AcsCard title="1. Check what changed">
                        <p>{changeSummary(update.counts, update.fields.length) || 'Nothing is different from what learners see.'}</p>
                        <p className="pm-acs-small">Open a line to compare the text before and after.</p>
                        <ChangeList fields={update.fields} lessons={update.lessons} />
                        <AcsActions>
                            <AcsLink href={course.editHref} variant="outline">Keep editing</AcsLink>
                            <AcsButton disabled={busy} onClick={() => setDiscarding(true)}>Discard changes</AcsButton>
                        </AcsActions>
                    </AcsCard>
                    {update.total > 0 && (
                        <>
                            <AcsCard title="2. Tell learners"><TellLearners update={update} learners={course.learners} form={form} disabled={busy} /></AcsCard>
                            <AcsCard title="3. Publish">
                                <p>Learners see the update right away. Lessons they finished, notes, highlights and certificates are kept.</p>
                                <UpdateLimits update={update} refused={refused} form={form} busy={busy} onCopy={can('courses.create') ? () => send('post', `${url}/new-course`) : undefined} />
                                {error && <AcsState tone="error" role="alert">{error}</AcsState>}
                                {can('courses.publish') ? (
                                    <AcsActions>
                                        <AcsButton variant="primary" disabled={busy || !limitsMet(update, form.answers)}
                                            onClick={() => send('post', url, { revision, ...form.answers })}>
                                            {busy ? 'Checking and publishing…' : `Publish version ${update.nextVersion}`}
                                        </AcsButton>
                                    </AcsActions>
                                ) : <AcsState tone="warning">Your changes are saved. A staff member with course publishing permission publishes them.</AcsState>}
                            </AcsCard>
                        </>
                    )}
                    <AcsConfirmDialog open={discarding} title="Discard these changes?" confirmLabel="Discard changes" busy={busy} onConfirm={() => send('delete', url)} onClose={() => setDiscarding(false)}>
                        <p>The editor goes back to what learners see now. Your unpublished changes cannot be recovered.</p>
                    </AcsConfirmDialog>
                </>
            )}
        </AcsPage>
    );
}
