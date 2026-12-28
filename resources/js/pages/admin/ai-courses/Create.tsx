import {
    AcsCheck,
    AcsFields,
    AcsFieldset,
    AcsInput,
    AcsSelect,
    AcsTextarea,
    acsLanguages,
    acsLevels,
    acsOptions,
    acsTiers,
    acsTones,
    acsVisuals,
} from '@/components/admin/ai-courses/AcsField';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsLink,
    AcsNotice,
} from '@/components/admin/ai-courses/AcsPrimitives';
import { AcsTagInput } from '@/components/admin/ai-courses/AcsTagInput';
import { useAcsToast } from '@/components/admin/ai-courses/AcsToast';
import { acsPaths, acsUrl } from '@/components/admin/ai-courses/routes';
import { useForm } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AcsCreateProps } from '@/types/ai-courses';

type PlanRow = {
    uid: number;
    title: string;
    module: string;
    outcome: string;
    minutes: string;
};
const split = (value: string) =>
    value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
let rowSeq = 0;
const blankRow = (): PlanRow => ({
    uid: ++rowSeq,
    title: '',
    module: '',
    outcome: '',
    minutes: '7',
});

/** Entries are kept for this browser tab, so leaving (for example to set up AI) does not lose them. */
const SAVED = 'pm-acs-course-brief';
function savedEntries<T>(blank: T): T {
    try {
        const stored = window.sessionStorage.getItem(SAVED);
        return stored ? { ...blank, ...(JSON.parse(stored) as Partial<T>) } : blank;
    } catch {
        return blank;
    }
}
const forgetEntries = () => {
    try {
        window.sessionStorage.removeItem(SAVED);
    } catch {
        // Storage can be unavailable; there is then nothing to forget.
    }
};

/** Create the brief form: the error copy matches the prototype's toasts. */
function BriefForm({
    limit,
    options,
}: {
    limit: number;
    options: AcsCreateProps['options'];
}) {
    const toast = useAcsToast();
    const addButton = useRef<HTMLButtonElement>(null);
    const rowsRef = useRef<HTMLDivElement>(null);
    const [focusRow, setFocusRow] = useState<number | null>(null);
    const levels = acsOptions(options.levels, acsLevels);
    const tiers = acsOptions(options.tiers, acsTiers);
    const languages = acsOptions(options.languages, acsLanguages);
    const tones = acsOptions(options.tones, acsTones);
    const visuals = acsOptions(options.visuals, acsVisuals);
    const [blank] = useState(() => ({
        title: '',
        topic: '',
        audience: '',
        level: levels[0]?.value ?? '',
        tier: tiers[0]?.value ?? '',
        language: languages[0]?.value ?? '',
        blurb: '',
        goals: '',
        prerequisites: '',
        context: '',
        tone: tones[0]?.value ?? '',
        visual: visuals[0]?.value ?? '',
        references: '',
        constraints: '',
        tags: [] as string[],
        cover_auto: false,
        cover_prompt: '',
        mode: 'ai' as 'ai' | 'manual',
        count: String(Math.min(4, limit)),
        minutes: '7',
        rows: [blankRow()] as PlanRow[],
    }));
    const [initial] = useState(() => {
        const entries = savedEntries(blank);
        rowSeq = Math.max(rowSeq, ...entries.rows.map((row) => row.uid));
        return entries;
    });
    const [restored, setRestored] = useState(initial !== blank);
    const form = useForm(initial);
    const d = form.data;
    useEffect(() => {
        if (JSON.stringify(d) === JSON.stringify(blank)) return forgetEntries();
        try {
            window.sessionStorage.setItem(SAVED, JSON.stringify(d));
        } catch {
            // Without storage the form still works; it just is not remembered.
        }
    }, [d, blank]);
    const startOver = () => {
        forgetEntries();
        setRestored(false);
        form.setData(blank);
    };
    const manual = d.mode === 'manual';
    const text = (
        key:
            | 'title'
            | 'topic'
            | 'audience'
            | 'level'
            | 'tier'
            | 'language'
            | 'blurb'
            | 'goals'
            | 'prerequisites'
            | 'context'
            | 'tone'
            | 'visual'
            | 'references'
            | 'constraints'
            | 'cover_prompt'
            | 'count'
            | 'minutes',
    ) => ({
        value: d[key],
        onChange: (event: { target: { value: string } }) =>
            form.setData(key, event.target.value),
    });
    const setRow = (
        uid: number,
        key: keyof Omit<PlanRow, 'uid'>,
        value: string,
    ) =>
        form.setData(
            'rows',
            d.rows.map((row) =>
                row.uid === uid ? { ...row, [key]: value } : row,
            ),
        );

    useEffect(() => {
        if (focusRow === null) return;
        rowsRef.current
            ?.querySelector<HTMLInputElement>(`[data-row="${focusRow}"] input`)
            ?.focus();
        setFocusRow(null);
    }, [focusRow]);

    function addRow() {
        if (d.rows.length >= limit) return;
        const row = blankRow();
        form.setData('rows', [...d.rows, row]);
        setFocusRow(row.uid);
    }
    function removeRow(uid: number) {
        if (d.rows.length <= 1) return;
        form.setData(
            'rows',
            d.rows.filter((row) => row.uid !== uid),
        );
        addButton.current?.focus();
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const t = (value: string) => value.trim();
        const core = [
            t(d.title),
            t(d.topic),
            t(d.audience),
            t(d.blurb),
            d.tier,
            d.level,
        ];
        if (
            core.some((value) => !value) ||
            !d.language ||
            !['ai', 'manual'].includes(d.mode)
        )
            return toast(
                'Complete the course information and select a valid planning mode.',
                'error',
            );
        const goals = split(d.goals);
        if (goals.length < 1)
            return toast(
                'Enter at least one learning outcome, one per line.',
                'error',
            );
        const references = split(d.references);
        const fallbackModule =
            d.language === 'Bangla' ? 'মূল পাঠ' : 'Core lessons';
        const lessons = manual
            ? d.rows.map((row) => ({
                  title: t(row.title),
                  module: t(row.module) || fallbackModule,
                  outcome: t(row.outcome),
                  minutes: Number(row.minutes),
              }))
            : [];
        const count = manual ? lessons.length : Number(d.count);
        const minutes = manual
            ? Math.round(
                  lessons.reduce((sum, lesson) => sum + lesson.minutes, 0) /
                      Math.max(1, lessons.length),
              )
            : Number(d.minutes);
        if (
            !Number.isInteger(count) ||
            count < 1 ||
            count > limit ||
            !Number.isInteger(minutes) ||
            minutes < 1 ||
            minutes > 120
        )
            return toast(
                'Stay within the lesson limit and set 1–120 minutes per lesson.',
                'error',
            );
        if (
            lessons.some(
                (lesson) =>
                    !lesson.title ||
                    !lesson.outcome ||
                    !Number.isInteger(lesson.minutes) ||
                    lesson.minutes < 1 ||
                    lesson.minutes > 120,
            )
        )
            return toast(
                'Every manual lesson needs a title, outcome and duration.',
                'error',
            );
        form.transform(() => ({
            title: t(d.title),
            topic: t(d.topic),
            audience: t(d.audience),
            level: d.level,
            tier: d.tier,
            language: d.language,
            blurb: t(d.blurb),
            goals: goals.join('\n'),
            prerequisites: t(d.prerequisites),
            context: t(d.context),
            tone: d.tone,
            visual: d.visual,
            references: references.join('\n'),
            constraints: t(d.constraints),
            tags: d.tags,
            cover_auto: d.cover_auto,
            cover_prompt: d.cover_auto ? t(d.cover_prompt) : '',
            mode: d.mode,
            count,
            minutes,
            lessons,
        }));
        form.post(acsUrl.store(), { onSuccess: forgetEntries });
    }

    return (
        <form
            className="pm-acs-stack pm-acs-form pm-acs-create"
            onSubmit={submit}
        >
            {restored && (
                <AcsNotice>
                    Your earlier entries are back.{' '}
                    <AcsButton variant="outline" onClick={startOver}>
                        Start over
                    </AcsButton>
                </AcsNotice>
            )}
            <AcsCard title="1. Course information">
                <AcsFields>
                    <AcsInput
                        label="Course title"
                        name="title"
                        required
                        placeholder="e.g. Stakeholder Management for New PMs"
                        {...text('title')}
                    />
                    <AcsInput
                        label="Topic / category"
                        name="topic"
                        required
                        placeholder="e.g. Stakeholder Management"
                        list="acs-create-topics"
                        {...text('topic')}
                    />
                    <AcsInput
                        label="Who is this for?"
                        name="audience"
                        required
                        placeholder="e.g. New project coordinators in Bangladesh"
                        {...text('audience')}
                    />
                    <AcsSelect
                        label="Difficulty"
                        name="level"
                        options={levels}
                        {...text('level')}
                    />
                    <AcsSelect
                        label="Access plan"
                        name="tier"
                        options={tiers}
                        {...text('tier')}
                    />
                    <AcsSelect
                        label="Lesson language"
                        name="language"
                        options={languages}
                        {...text('language')}
                    />
                </AcsFields>
                <datalist id="acs-create-topics">
                    {options.topics.map((topic) => (
                        <option key={topic.value} value={topic.label} />
                    ))}
                </datalist>
                <AcsTextarea
                    label="Catalogue description"
                    name="blurb"
                    required
                    placeholder="What will people gain, and why is it useful?"
                    {...text('blurb')}
                />
                <AcsTagInput
                    label="Suggested tags (optional)"
                    hint="Press Enter or comma after each tag. They help people find the course. Leave it empty and AI suggests tags for you."
                    value={d.tags}
                    suggestions={options.tags}
                    error={form.errors.tags}
                    onChange={(tags) => form.setData('tags', tags)}
                />
            </AcsCard>
            <AcsCard title="2. Learning brief">
                <AcsTextarea
                    label="Learning outcomes (one per line)"
                    name="goals"
                    required
                    placeholder={
                        'Map stakeholders by influence and interest\nWrite a decision request with an owner and deadline'
                    }
                    {...text('goals')}
                />
                <p className="pm-acs-small">
                    Use observable verbs like map, calculate, compare, or write.
                    Add as many outcomes as the course needs.
                </p>
                <AcsFields>
                    <AcsTextarea
                        label="Prerequisites (optional)"
                        name="prerequisites"
                        placeholder="None, or what learners should already know"
                        {...text('prerequisites')}
                    />
                    <AcsTextarea
                        label="Work context or case study (optional)"
                        name="context"
                        placeholder="E.g. a fictional Dhaka warehouse rolling out a delivery tracker"
                        {...text('context')}
                    />
                    <AcsSelect
                        label="Teaching style"
                        name="tone"
                        options={tones}
                        {...text('tone')}
                    />
                    <AcsSelect
                        label="Visual aids to consider"
                        name="visual"
                        options={visuals}
                        {...text('visual')}
                    />
                </AcsFields>
                <AcsTextarea
                    label="Reference titles, links or short notes (optional, one per line)"
                    name="references"
                    placeholder="Use public sources or fictional examples. No private materials."
                    {...text('references')}
                />
                <AcsTextarea
                    label="Must cover / avoid (optional)"
                    name="constraints"
                    placeholder="E.g. Include a communication trade-off; avoid unsupported statistics."
                    {...text('constraints')}
                />
                <p className="pm-acs-small">
                    Web addresses you add here become clickable references for
                    learners. Each lesson includes formatted reading, key
                    takeaways, an example, practice, cue cards and questions
                    with explained answers.
                </p>
            </AcsCard>
            <AcsCard title="3. Lesson plan">
                <AcsFieldset legend="Who should design the outline?">
                    <label className="pm-acs-check">
                        <input
                            type="radio"
                            name="planMode"
                            value="ai"
                            checked={!manual}
                            onChange={() => form.setData('mode', 'ai')}
                        />{' '}
                        Let AI propose the outline
                    </label>
                    <label className="pm-acs-check">
                        <input
                            type="radio"
                            name="planMode"
                            value="manual"
                            checked={manual}
                            onChange={() => form.setData('mode', 'manual')}
                        />{' '}
                        I’ll define the lesson plan
                    </label>
                </AcsFieldset>
                <AcsFieldset
                    legend="AI outline preferences"
                    hidden={manual}
                    disabled={manual}
                >
                    <AcsFields>
                        <AcsInput
                            label="Number of lessons"
                            name="lessonCount"
                            type="number"
                            min={1}
                            max={limit}
                            required
                            {...text('count')}
                        />
                        <AcsInput
                            label="Target minutes per lesson"
                            name="minutes"
                            type="number"
                            min={1}
                            max={120}
                            required
                            {...text('minutes')}
                        />
                    </AcsFields>
                    <p className="pm-acs-small">
                        The starter outline uses your outcomes and requested
                        length. You can edit or reorder the outline before
                        drafting lessons.
                    </p>
                </AcsFieldset>
                <AcsFieldset
                    legend="Your lesson plan"
                    hidden={!manual}
                    disabled={!manual}
                >
                    <div ref={rowsRef}>
                        {d.rows.map((row, index) => (
                            <fieldset
                                key={row.uid}
                                className="pm-acs-plan-row"
                                data-row={row.uid}
                            >
                                <legend>Lesson {index + 1}</legend>
                                <AcsFields>
                                    <AcsInput
                                        label="Lesson title"
                                        name="planTitle"
                                        required
                                        placeholder="e.g. Assess stakeholder influence"
                                        value={row.title}
                                        onChange={(event) =>
                                            setRow(
                                                row.uid,
                                                'title',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <AcsInput
                                        label="Section (optional)"
                                        name="planModule"
                                        placeholder="e.g. Stakeholder mapping"
                                        value={row.module}
                                        onChange={(event) =>
                                            setRow(
                                                row.uid,
                                                'module',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <AcsInput
                                        label="What can the learner do afterward?"
                                        name="planOutcome"
                                        required
                                        placeholder="e.g. Place a stakeholder on a power–interest grid"
                                        value={row.outcome}
                                        onChange={(event) =>
                                            setRow(
                                                row.uid,
                                                'outcome',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <AcsInput
                                        label="Minutes"
                                        name="planMinutes"
                                        type="number"
                                        min={1}
                                        max={120}
                                        required
                                        value={row.minutes}
                                        onChange={(event) =>
                                            setRow(
                                                row.uid,
                                                'minutes',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </AcsFields>
                                <AcsActions>
                                    <AcsButton
                                        disabled={d.rows.length <= 1}
                                        onClick={() => removeRow(row.uid)}
                                    >
                                        Remove lesson
                                    </AcsButton>
                                </AcsActions>
                            </fieldset>
                        ))}
                    </div>
                    <AcsActions>
                        <AcsButton
                            ref={addButton}
                            disabled={d.rows.length >= limit}
                            onClick={addRow}
                        >
                            Add planned lesson
                        </AcsButton>
                    </AcsActions>
                    <p className="pm-acs-small">
                        Drafting follows your titles, outcomes, sections and
                        timings. It does not replace your outline.
                    </p>
                </AcsFieldset>
            </AcsCard>
            <AcsCard title="4. Cover image (optional)">
                <AcsCheck
                    name="coverAuto"
                    checked={d.cover_auto}
                    onChange={(event) =>
                        form.setData('cover_auto', event.target.checked)
                    }
                >
                    Generate a cover image automatically
                </AcsCheck>
                {d.cover_auto ? (
                    <>
                        <AcsTextarea
                            label="Describe the cover you want (optional)"
                            name="coverPrompt"
                            maxLength={600}
                            placeholder="E.g. A small team around a warehouse map, flat illustration, calm blue tones"
                            {...text('cover_prompt')}
                        />
                        <p className="pm-acs-small">
                            {d.cover_prompt.length}/600. Leave it empty to let
                            AI choose from the course information. The cover is
                            made once the lesson plan is ready.
                        </p>
                    </>
                ) : (
                    <p className="pm-acs-small">
                        No image is made unless you ask for one. You can
                        generate a cover later in the course workspace, or
                        publish without it.
                    </p>
                )}
            </AcsCard>
            <AcsActions>
                <AcsLink href={acsPaths.index} variant="outline">
                    Cancel
                </AcsLink>
                <AcsButton
                    type="submit"
                    variant="primary"
                    disabled={form.processing}
                >
                    Create course draft
                </AcsButton>
            </AcsActions>
        </form>
    );
}

/** Create Course: the brief, learning goals and lesson plan for a new draft. */
export default function Create({
    permissions,
    settings,
    draftCount,
    options,
}: AcsCreateProps) {
    let body;
    if (!permissions.canCreate) {
        body = (
            <AcsCard title="Create Course">
                <p>
                    Ask an Admin for course creation access. Reviewers can
                    review existing drafts.
                </p>
                <AcsLink href={acsPaths.index}>Back to Course Setup</AcsLink>
            </AcsCard>
        );
    } else if (draftCount >= settings.maxDrafts) {
        body = (
            <AcsCard title="Draft limit reached">
                <p>Discard an unused draft before creating another one.</p>
                <AcsLink href={acsPaths.index}>Back to Course Setup</AcsLink>
            </AcsCard>
        );
    } else {
        body = (
            <>
                <div className="pm-acs-create-head">
                    <p>
                        Give the course a clear destination: who it is for, what
                        they should be able to do, and what the lessons can draw
                        on.
                    </p>
                    <AcsNotice>
                        <b>AI drafts:</b> The configured AI provider writes
                        editable drafts that must be reviewed before publishing.
                        Reference links are not opened.
                    </AcsNotice>
                </div>
                <BriefForm limit={settings.maxLessons} options={options} />
            </>
        );
    }
    return (
        <AcsPage title="Create Course" active={acsPaths.create}>
            {body}
        </AcsPage>
    );
}
