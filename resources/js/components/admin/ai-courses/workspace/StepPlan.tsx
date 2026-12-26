import { router, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
import type { AcsDraft, AcsLesson } from '@/types/ai-courses';
import { AcsConfirmDialog } from '../AcsConfirmDialog';
import { AcsFields, AcsForm, AcsInput } from '../AcsField';
import { AcsJobBanner } from '../AcsJobBanner';
import { AcsApprovalWarning } from '../AcsLessonEditor';
import { AcsLessonRow } from '../AcsLessonRow';
import { AcsActions, AcsButton, AcsCard, AcsNotice } from '../AcsPrimitives';
import { useAcsToast } from '../AcsToast';
import { acsUrl } from '../routes';
import { stay, type WorkspaceStepProps } from './types';

/** "Edit outline & ordering" for one lesson: fields plus move and remove controls. */
function OutlineEditor({
    draft,
    lesson,
    index,
    resetWarning,
    onRemove,
}: {
    draft: AcsDraft;
    lesson: AcsLesson;
    index: number;
    resetWarning: string | null;
    onRemove: (lesson: AcsLesson) => void;
}) {
    const toast = useAcsToast();
    const form = useForm({
        title: lesson.title,
        module: lesson.module || lesson.content?.module || 'Core lessons',
        outcome: lesson.outcome,
        minutes: String(lesson.minutes),
    });
    const [moving, setMoving] = useState(false);
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const minutes = Number(form.data.minutes);
        const title = form.data.title.trim(),
            outcome = form.data.outcome.trim(),
            module = form.data.module.trim();
        if (
            !title ||
            !outcome ||
            !module ||
            !Number.isInteger(minutes) ||
            minutes < 1 ||
            minutes > 120
        ) {
            toast('Enter a title, outcome and 1 to 120 minutes.', 'error');
            return;
        }
        form.transform(() => ({ title, module, outcome, minutes }));
        form.put(acsUrl.lesson(draft.id, lesson.id), stay);
    }
    const move = (direction: 'up' | 'down') =>
        router.post(
            acsUrl.lessonMove(draft.id, lesson.id),
            { direction },
            {
                ...stay,
                onStart: () => setMoving(true),
                onFinish: () => setMoving(false),
            },
        );
    return (
        <details className="pm-acs-editor">
            <summary>Edit outline &amp; ordering</summary>
            <AcsForm onSubmit={submit}>
                {resetWarning && (
                    <AcsApprovalWarning>{resetWarning}</AcsApprovalWarning>
                )}
                <AcsFields>
                    <AcsInput
                        label="Lesson title"
                        name="title"
                        required
                        value={form.data.title}
                        onChange={(event) =>
                            form.setData('title', event.target.value)
                        }
                    />
                    <AcsInput
                        label="Section / module"
                        name="module"
                        required
                        value={form.data.module}
                        onChange={(event) =>
                            form.setData('module', event.target.value)
                        }
                    />
                    <AcsInput
                        label="Learning outcome"
                        name="outcome"
                        required
                        value={form.data.outcome}
                        onChange={(event) =>
                            form.setData('outcome', event.target.value)
                        }
                    />
                    <AcsInput
                        label="Minutes"
                        name="minutes"
                        type="number"
                        min={1}
                        max={120}
                        required
                        value={form.data.minutes}
                        onChange={(event) =>
                            form.setData('minutes', event.target.value)
                        }
                    />
                </AcsFields>
                <AcsActions>
                    <AcsButton
                        disabled={index === 0 || moving}
                        onClick={() => move('up')}
                    >
                        Move up
                    </AcsButton>
                    <AcsButton
                        disabled={index === draft.lessons.length - 1 || moving}
                        onClick={() => move('down')}
                    >
                        Move down
                    </AcsButton>
                    <AcsButton onClick={() => onRemove(lesson)}>
                        Remove lesson
                    </AcsButton>
                    <AcsButton
                        type="submit"
                        variant="primary"
                        disabled={form.processing}
                    >
                        Save outline changes
                    </AcsButton>
                </AcsActions>
            </AcsForm>
        </details>
    );
}

/** Step 2: confirm the lesson sequence, generate an AI outline or add blank lessons. */
export function StepPlan({
    draft,
    permissions,
    settings,
    resetWarning,
    jobActive,
}: WorkspaceStepProps) {
    const [removing, setRemoving] = useState<AcsLesson | null>(null);
    const [busy, setBusy] = useState(false);
    const [focusId, setFocusId] = useState<number | null>(null);
    const before = useRef<number[]>([]);
    const job = draft.latestJob?.step === 'outline' ? draft.latestJob : null;
    const canGenerate = permissions.canCreate && permissions.canEdit;
    const options = {
        ...stay,
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    };

    const generate = (retry = false) =>
        router.post(
            acsUrl.outline(draft.id),
            retry ? { retry: true } : {},
            options,
        );
    const addBlank = () => {
        before.current = draft.lessons.map((lesson) => lesson.id);
        router.post(
            acsUrl.lessons(draft.id),
            {},
            {
                ...options,
                onSuccess: (page) => {
                    const lessons =
                        (page.props as unknown as { draft?: AcsDraft }).draft
                            ?.lessons ?? [];
                    setFocusId(
                        lessons.find(
                            (lesson) => !before.current.includes(lesson.id),
                        )?.id ?? null,
                    );
                },
            },
        );
    };
    const remove = () => {
        if (!removing) return;
        router.delete(acsUrl.lesson(draft.id, removing.id), {
            ...stay,
            onStart: () => setBusy(true),
            onFinish: () => {
                setBusy(false);
                setRemoving(null);
            },
        });
    };

    return (
        <AcsCard title="Lesson plan">
            <p>
                Confirm the lesson sequence before drafting reading, practice,
                cue cards and quizzes.
            </p>
            {permissions.canEdit && (
                <AcsActions>
                    {draft.brief?.mode !== 'manual' && canGenerate && (
                        <AcsButton
                            variant="primary"
                            disabled={
                                !draft.briefComplete ||
                                draft.lessons.length > 0 ||
                                busy ||
                                jobActive
                            }
                            onClick={() => generate()}
                        >
                            Generate AI outline ({draft.brief?.count ?? 0})
                        </AcsButton>
                    )}
                    <AcsButton
                        disabled={
                            !draft.briefComplete ||
                            draft.lessons.length >= settings.maxLessons ||
                            busy
                        }
                        onClick={addBlank}
                    >
                        Add blank lesson
                    </AcsButton>
                </AcsActions>
            )}
            {job && (
                <AcsJobBanner
                    job={job}
                    canRetry={canGenerate && !jobActive}
                    busy={busy}
                    onRetry={() => generate(true)}
                />
            )}
            {draft.lessons.length ? (
                draft.lessons.map((lesson, index) => (
                    <AcsLessonRow
                        key={lesson.id}
                        lesson={lesson}
                        focus={focusId === lesson.id}
                    >
                        {permissions.canEdit && (
                            <OutlineEditor
                                key={`${lesson.id}-${lesson.title}-${lesson.module}-${lesson.outcome}-${lesson.minutes}`}
                                draft={draft}
                                lesson={lesson}
                                index={index}
                                resetWarning={resetWarning}
                                onRemove={setRemoving}
                            />
                        )}
                        <p>
                            <b>Learning outcome:</b>{' '}
                            {lesson.outcome || 'Not set'}
                        </p>
                    </AcsLessonRow>
                ))
            ) : (
                <AcsNotice>
                    No lessons yet. Start with an outline or add a blank lesson.
                </AcsNotice>
            )}
            <AcsConfirmDialog
                open={!!removing}
                title="Remove this lesson from the draft?"
                confirmLabel="Remove from draft"
                busy={busy}
                onConfirm={remove}
                onClose={() => setRemoving(null)}
            >
                <p>Previously published versions are unchanged.</p>
            </AcsConfirmDialog>
        </AcsCard>
    );
}
