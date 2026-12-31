import { ChangeList, changeSummary } from '@/components/admin/course-updates/ChangeList';
import { count } from '@/components/admin/course-updates/types';
import type { AcsDraft, AcsPermissions, AcsStep } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useState } from 'react';
import { AcsConfirmDialog } from '../AcsConfirmDialog';
import { AcsActions, AcsButton, AcsCard, AcsLink } from '../AcsPrimitives';
import { acsPaths, acsUrl } from '../routes';

/** Top of the workspace for a course that has been published: what learners see, and what is waiting. */
export function UpdateBanner({ draft, step, permissions }: { draft: AcsDraft; step: AcsStep; permissions: AcsPermissions }) {
    const [open, setOpen] = useState(false);
    const [discarding, setDiscarding] = useState(false);
    const [busy, setBusy] = useState(false);
    const update = draft.update;
    if (!update) return null;
    const waiting = draft.stage !== 'published';
    return (
        <AcsCard className="pm-acs-cu-banner">
            <header>
                <div role="status">
                    <b>{update.live ? `Learners see version ${update.version}.` : `Version ${update.version} is not in the catalogue now.`}{' '}
                        {update.total > 0 ? `You have ${count(update.total, 'unpublished change')}.` : waiting ? 'Your draft reads the same as that version.' : 'There are no unpublished changes.'}</b>
                    <small>{update.total > 0 ? changeSummary(update.counts, update.fields.length)
                        : 'Edit any lesson, picture or detail. Nothing changes for learners until you publish an update.'}</small>
                </div>
                <AcsActions>
                    {update.total > 0 && <AcsButton aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide changes' : 'Review changes'}</AcsButton>}
                    {step === 5 && !waiting && <AcsLink href={acsPaths.workspace(draft.id, 4)} variant="primary">Edit course</AcsLink>}
                    {waiting && permissions.canEdit && <AcsButton disabled={busy || update.working} onClick={() => setDiscarding(true)}>Discard changes</AcsButton>}
                    <AcsLink href={update.historyHref} variant="outline">History</AcsLink>
                </AcsActions>
            </header>
            {open && update.total > 0 && <ChangeList fields={update.fields} lessons={update.lessons} />}
            <AcsConfirmDialog open={discarding} title="Discard your changes?" confirmLabel="Discard changes" busy={busy} onClose={() => setDiscarding(false)}
                onConfirm={() => router.post(acsUrl.discardChanges(draft.id), {}, {
                    onStart: () => setBusy(true),
                    onFinish: () => { setBusy(false); setDiscarding(false); },
                })}>
                <p>The course goes back to version {update.version}, which learners see now. Your unpublished changes cannot be recovered.</p>
            </AcsConfirmDialog>
        </AcsCard>
    );
}

/** The change of one lesson in this draft. */
export const lessonChange = (draft: AcsDraft, lesson: { title: string; position: number }) => {
    const rows = draft.update?.lessons.filter((row) => row.kind !== 'removed' && row.title === lesson.title) ?? [];
    return rows.find((row) => row.position === lesson.position) ?? rows[0];
};
