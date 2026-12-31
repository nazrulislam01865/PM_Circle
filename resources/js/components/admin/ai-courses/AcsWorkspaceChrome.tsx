import type { ReactNode } from 'react';
import { money } from '@/components/admin/ai/GenerationUsage';
import type { AcsAiUsage, AcsDraft, AcsStep } from '@/types/ai-courses';
import { AcsActions, AcsButton, AcsHero, AcsLink } from './AcsPrimitives';
import { acsPaths } from './routes';

export const acsSteps = [
    'Course Brief',
    'Lesson Plan',
    'Generate & Test',
    'Review & Preview',
    'Publish & Versions',
] as const;

/** Workspace hero: back link, course title, "{tier} · {stage}" and the guide button. */
export function AcsWorkspaceHeader({
    title,
    tier,
    stage,
}: {
    title: string;
    tier: string;
    stage: string;
}) {
    return (
        <AcsHero
            action={
                <AcsLink href={acsPaths.guide} variant="outline">
                    Course guide
                </AcsLink>
            }
        >
            <AcsLink href={acsPaths.index}>All Courses</AcsLink>
            <h2>{title || 'Untitled course'}</h2>
            <p>
                {tier} · {stage}
            </p>
        </AcsHero>
    );
}

/** What AI has used for this course so far, kept at the top of every step. */
export function AcsUsageBar({ usage }: { usage?: AcsAiUsage }) {
    if (!usage) return null;
    const count = (tokens: number) => `${tokens.toLocaleString('en-US')} tokens`;
    const cost = (value: number) => `${usage.estimated ? 'about ' : ''}${money(value)}`;
    return (
        <section className="pm-acs-usage" aria-label="AI usage of this course">
            <div className="pm-acs-usage-total">
                <span>AI used for this course{usage.active && ' · working now'}</span>
                <b>{count(usage.tokens)}</b>
                <b>{cost(usage.cost)}</b>
            </div>
            <dl>
                {usage.parts.map((part) => (
                    <div key={part.key}>
                        <dt>{part.label}</dt>
                        <dd>{part.tokens || part.cost ? `${count(part.tokens)} · ${money(part.cost)}` : 'Not used'}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/**
 * Five step buttons follow saved progress. Below 660px the rail is replaced by a
 * labelled select, as in the prototype.
 */
export function AcsStepBar({
    step,
    progress,
    onSelect,
}: {
    step: AcsStep;
    progress: AcsDraft['progress'];
    onSelect: (step: AcsStep) => void;
}) {
    return (
        <>
            <div className="pm-acs-stepbar" aria-label="Course steps">
                {acsSteps.map((name, index) => {
                    const current = step === index + 1;
                    return (
                        <AcsButton
                            key={name}
                            active={current}
                            disabled={index + 1 > progress.maxStep}
                            title={index + 1 > progress.maxStep ? progress.reason ?? undefined : undefined}
                            aria-current={current ? 'step' : undefined}
                            onClick={() => onSelect((index + 1) as AcsStep)}
                        >
                            <span>{index + 1}</span> {name}
                        </AcsButton>
                    );
                })}
            </div>
            <label className="pm-acs-stepselect">
                Step {step} of {acsSteps.length} · {acsSteps[step - 1]}
                <select
                    aria-label="Choose course step"
                    value={step}
                    onChange={(event) =>
                        onSelect(Number(event.target.value) as AcsStep)
                    }
                >
                    {acsSteps.map((name, index) => (
                        <option key={name} value={index + 1} disabled={index + 1 > progress.maxStep}>
                            {index + 1}. {name}{index + 1 > progress.maxStep ? ' (locked)' : ''}
                        </option>
                    ))}
                </select>
            </label>
        </>
    );
}

/** Sticky Back / Continue footer. */
export function AcsActionsBar({
    step,
    progress,
    onSelect,
    children,
}: {
    step: AcsStep;
    progress: AcsDraft['progress'];
    onSelect: (step: AcsStep) => void;
    children?: ReactNode;
}) {
    return (
        <div className="pm-acs-actionsbar">
            <p className="pm-acs-small">
                {children ?? (step === progress.maxStep ? progress.reason : null) ??
                    'Use the Save button in an open editor before leaving this step.'}
            </p>
            <AcsActions>
                {step > 1 && (
                    <AcsButton onClick={() => onSelect((step - 1) as AcsStep)}>
                        Back
                    </AcsButton>
                )}
                {step < 5 && (
                    <AcsButton
                        variant="primary"
                        disabled={step >= progress.maxStep}
                        onClick={() => onSelect((step + 1) as AcsStep)}
                    >
                        Continue
                    </AcsButton>
                )}
            </AcsActions>
        </div>
    );
}
