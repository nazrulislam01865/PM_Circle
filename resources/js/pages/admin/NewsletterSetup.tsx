import { useEffect, useRef, useState } from 'react';
import { ModeStep } from '@/components/admin/newsletter/ModeStep';
import { NewsletterStudio } from '@/components/admin/newsletter/NewsletterStudio';
import {
    DedupeStep,
    QualityStep,
    TopicsStep,
} from '@/components/admin/newsletter/SettingsSteps';
import { ReadinessCard } from '@/components/admin/newsletter/ReadinessCard';
import { SummaryCard } from '@/components/admin/newsletter/SummaryCard';
import { Stepper } from '@/components/admin/newsletter/controls';
import { useAutosave } from '@/components/admin/newsletter/useAutosave';
import type {
    Readiness,
    StudioProps,
} from '@/components/admin/newsletter/types';
import { useAdminAccess } from '@/lib/admin-access';

type Props = StudioProps & {
    wordRanges: string[];
    readiness: Readiness;
    timezones: { value: string; label: string }[];
};
const steps = [
    'Mode & caps',
    'Topics & freshness',
    'Dedupe & fallbacks',
    'Quality & images',
];

export default function NewsletterSetup(props: Props) {
    const { can } = useAdminAccess();
    const { settings, update, flush, state } = useAutosave(
        props.settings,
        props.version,
    );
    const [step, setStep] = useState(1);
    // Finished once means ticked from then on; the mark appears only after the server has stored it.
    const [confirmed, setConfirmed] = useState(props.settings.setup_complete);
    const complete =
        confirmed && state.status !== 'error' && state.status !== 'conflict';
    const save = async () => {
        if (!settings.setup_complete) update({ setup_complete: true });
        if (await flush()) setConfirmed(true);
    };
    const card = useRef<HTMLElement>(null);
    const moved = useRef(false);
    // Live settings decide what is published, so editing them while automation runs needs publish access.
    const editable =
        can('newsletter.manage') &&
        (!props.automation.active || can('newsletter.publish'));
    useEffect(() => {
        if (!moved.current) return;
        card.current?.focus({ preventScroll: true });
        if ((card.current?.getBoundingClientRect().top ?? 0) < 0)
            card.current?.scrollIntoView({ block: 'start' });
    }, [step]);
    const go = (next: number) => {
        moved.current = true;
        setStep(next);
    };
    const status =
        state.status === 'saved'
            ? 'Smart defaults active — zero rigid failing validators'
            : state.status === 'saving'
              ? 'Saving changes...'
              : state.message;

    return (
        <NewsletterStudio
            tab="setup"
            title="Backend pipeline setup"
            subtitle="Zero-failure publishing with 30-day deduplication memory and low-token 2-stage generation."
            studio={{ ...props, settings }}
            flush={flush}
            status={
                <p className={`nl-status is-${state.status}`} role="status">
                    <i aria-hidden="true" />
                    {status}
                    {state.status === 'conflict' && (
                        <button
                            type="button"
                            className="nl-link"
                            onClick={() => window.location.reload()}
                        >
                            Reload
                        </button>
                    )}
                    {state.status === 'error' && (
                        <button
                            type="button"
                            className="nl-link"
                            onClick={() => {
                                void flush();
                            }}
                        >
                            Retry
                        </button>
                    )}
                </p>
            }
        >
            <div className={`nl-setup${step === 4 ? ' is-wide' : ''}`}>
                <section
                    ref={card}
                    tabIndex={-1}
                    className="nl-card nl-wizard"
                    aria-label={`Step ${step} of 4: ${steps[step - 1]}`}
                >
                    <Stepper
                        steps={steps}
                        current={step}
                        complete={complete}
                        onSelect={go}
                    />
                    <fieldset
                        className="nl-step"
                        disabled={!editable || state.status === 'conflict'}
                    >
                        {!editable && (
                            <p className="nl-note">
                                You can view these settings. Changing them needs{' '}
                                {props.automation.active ? 'publish' : 'manage'}{' '}
                                access.
                            </p>
                        )}
                        {/* Kept mounted, so a typed brief and a running draft survive a look at the other steps. */}
                        <div className={step === 1 ? 'contents' : 'hidden'}>
                            <ModeStep
                                settings={settings}
                                update={update}
                                timezones={props.timezones}
                                flush={flush}
                            />
                        </div>
                        {step === 2 && (
                            <TopicsStep
                                settings={settings}
                                update={update}
                            />
                        )}
                        {step === 3 && (
                            <DedupeStep
                                settings={settings}
                                update={update}
                            />
                        )}
                        {step === 4 && (
                            <QualityStep
                                settings={settings}
                                update={update}
                                estimate={props.estimate}
                                wordRanges={props.wordRanges}
                            />
                        )}
                    </fieldset>
                    <footer className="nl-wizard-footer">
                        <button
                            type="button"
                            className="nl-button"
                            disabled={step === 1}
                            onClick={() => go(step - 1)}
                        >
                            ← Previous
                        </button>
                        {step === 4 && complete && state.status === 'saved' ? (
                            <span className="nl-wizard-done" role="status">
                                Setup complete. All settings are saved.
                            </span>
                        ) : step === 4 &&
                          (state.status === 'error' ||
                              state.status === 'conflict') ? (
                            <span className="nl-error" role="alert">
                                {state.message}
                            </span>
                        ) : (
                            <span>Step {step} of 4</span>
                        )}
                        {step < 4 && (
                            <button
                                type="button"
                                className="nl-button is-navy"
                                onClick={() => go(step + 1)}
                            >
                                Next step →
                            </button>
                        )}
                        {step === 4 && editable && (
                            <button
                                type="button"
                                className="nl-button is-blue"
                                disabled={state.status === 'conflict'}
                                aria-disabled={
                                    state.status === 'saving' || undefined
                                }
                                onClick={() => void save()}
                            >
                                {state.status === 'saving'
                                    ? 'Saving...'
                                    : complete
                                      ? '✓ Saved'
                                      : 'Save Settings'}
                            </button>
                        )}
                    </footer>
                </section>
                <div className="nl-setup-side">
                    <SummaryCard
                        settings={settings}
                        estimate={props.estimate}
                        automation={props.automation}
                    />
                    <ReadinessCard readiness={props.readiness} />
                </div>
            </div>
        </NewsletterStudio>
    );
}
