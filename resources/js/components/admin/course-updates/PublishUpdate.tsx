import { useState } from 'react';
import { AcsCheck, AcsTextarea } from '../ai-courses/AcsField';
import { AcsConfirmDialog } from '../ai-courses/AcsConfirmDialog';
import { AcsActions, AcsButton, AcsState } from '../ai-courses/AcsPrimitives';
import { count, type CourseUpdatePlan } from './types';

export type UpdateAnswers = { note: string; notify: boolean; override_reason: string };

/** What the author answers before an update goes live. */
export function useUpdateAnswers(update: CourseUpdatePlan | null | undefined) {
    const [note, setNote] = useState('');
    // Untouched, the box follows what changed: on for new or rewritten lessons, off for small fixes.
    const [notify, setNotify] = useState<boolean | null>(null);
    const [reason, setReason] = useState('');
    const answers: UpdateAnswers = { note: note.trim(), notify: notify ?? update?.notifyDefault ?? false, override_reason: reason.trim() };
    return { answers, note, setNote, setNotify, reason, setReason };
}

/** The short "What's new" text and whether learners get a notification. */
export function TellLearners({ update, learners, form, disabled }: { update: CourseUpdatePlan; learners: number; form: ReturnType<typeof useUpdateAnswers>; disabled?: boolean }) {
    return (
        <div className="pm-acs-form pm-acs-stack">
            <AcsTextarea label="What’s new (optional, learners read this on the course page)" name="note" rows={2} maxLength={1000} value={form.note} disabled={disabled}
                placeholder="E.g. Added a lesson on risk registers and clearer examples in lesson 3." onChange={(event) => form.setNote(event.target.value)} />
            {learners > 0 && (
                <>
                    <AcsCheck name="notify" checked={form.answers.notify} disabled={disabled} onChange={(event) => form.setNotify(event.target.checked)}>
                        Notify {count(learners, 'learner')} about this update
                    </AcsCheck>
                    <p className="pm-acs-small">
                        {update.notifyDefault ? 'They get one message for the whole update. Anyone who turned off course messages is skipped.'
                            : 'Off, because these are small changes. Turn it on if learners should know.'}
                    </p>
                </>
            )}
        </div>
    );
}

/** The limits on rewriting a course people have joined, and what to do when an update goes over them. */
export function UpdateLimits({ update, refused, form, busy, onCopy }: {
    update: CourseUpdatePlan;
    /** Why the last try was refused. */
    refused: string;
    form: ReturnType<typeof useUpdateAnswers>;
    busy: boolean;
    /** Left out for someone who may not create courses. */
    onCopy?: () => void;
}) {
    const [copying, setCopying] = useState(false);
    const { limits } = update;
    if (!limits.applies) return null;
    const problems = limits.blockers.length ? limits.blockers.map((blocker) => blocker.message) : refused ? refused.split('\n') : [];
    const missing = limits.goals.filter((goal) => !goal.kept);
    return (
        <div className="pm-acs-cu-limits">
            {problems.length > 0 ? (
                <div className="pm-acs-state pm-acs-state--warning" role="alert">
                    <b>This update cannot be published yet</b>
                    <ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
                </div>
            ) : (
                <AcsState tone="success">Within the limits so far.{limits.needsAi && ' When you publish, AI compares the update with the first version. This uses a few tokens.'}</AcsState>
            )}
            <details>
                <summary>What can I change in a course people have joined?</summary>
                <ul>
                    <li>You can reword the summary, explanations, examples and pictures, and add as many lessons as you like.</li>
                    <li>The course name, category, level and language stay as they are. It can move to a plan more people have, not fewer.</li>
                    <li>{limits.removable > 0 ? `At most ${limits.removable} of the ${limits.originalLessons} original lessons can be removed.` : 'This course is too short to remove original lessons.'} Removed so far: {limits.removedLessons}.</li>
                    <li>Every original learning goal must still be taught{missing.length > 0 && <>. No longer in the goal list: {missing.map((goal) => `“${goal.text}”`).join(', ')}. AI checks whether a lesson still teaches {missing.length === 1 ? 'it' : 'them'}</>}.</li>
                    <li>If it becomes a different subject, save it as a new course instead.</li>
                </ul>
            </details>
            {problems.length > 0 && onCopy && (
                <>
                    <p>Is this really a different course? Keep the original for its learners and continue with a copy.</p>
                    <AcsActions><AcsButton disabled={busy} onClick={() => setCopying(true)}>Save as a new course</AcsButton></AcsActions>
                    <AcsConfirmDialog open={copying} title="Save as a new course?" confirmLabel="Save as a new course" busy={busy} onConfirm={() => { setCopying(false); onCopy(); }} onClose={() => setCopying(false)}>
                        <p>Your changes move to a new, unpublished course. The original goes back to what its learners see now. Nobody is moved or notified.</p>
                    </AcsConfirmDialog>
                </>
            )}
            {problems.length > 0 && update.mayOverride && (
                <div className="pm-acs-form pm-acs-stack">
                    <AcsTextarea label="Publish anyway (super admin only)" name="override_reason" rows={2} maxLength={2000} value={form.reason} disabled={busy}
                        placeholder="Write why this update is needed. The reason is kept in the course history." onChange={(event) => form.setReason(event.target.value)} />
                    {form.reason !== '' && form.answers.override_reason.length < 10 && <p className="pm-acs-small">Write at least 10 characters.</p>}
                </div>
            )}
        </div>
    );
}

/** Publishing waits until the limits are met, or a super admin has written a reason. */
export const limitsMet = (update: CourseUpdatePlan, answers: UpdateAnswers) =>
    !update.limits.blockers.length || (update.mayOverride && answers.override_reason.length >= 10);
