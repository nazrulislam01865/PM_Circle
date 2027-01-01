import { GenerationProgress, GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { router } from '@inertiajs/react';
import { Check, LoaderCircle, Zap } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { api, errorText } from './api';
import { articleCost } from './SummaryCard';
import type {
    Estimate,
    NewsletterSettings,
    Scenario,
    Simulation,
} from './types';
import type { DraftRun } from './useDraftRun';
import { useReturnFocus } from './useReturnFocus';

const scenarios: { key: Scenario; title: string; detail: string }[] = [
    {
        key: 'fresh',
        title: '1. Normal fresh news run',
        detail: 'A new story is found, written and published',
    },
    {
        key: 'duplicate',
        title: '2. Duplicate news detected',
        detail: 'A repeated story is caught early and replaced',
    },
    {
        key: 'empty',
        title: '3. No fresh news available',
        detail: 'Uses what you chose in Settings for quiet days',
    },
    {
        key: 'image_timeout',
        title: '4. Image API timeout',
        detail: 'The backup cover is used instead',
    },
];

type Row = Omit<Simulation['rows'][number], 'tone'> & {
    tone: Simulation['rows'][number]['tone'] | 'running';
};
const openReview = (issue: number) =>
    router.visit(applicationUrl(`/admin/newsletter/review?issue=${issue}`));

/**
 * Writing is a paid run with the saved settings; it shows its stages and ends in the Review Queue. The free test
 * below it is a dry run on sample headlines that shows its stages in the same list.
 */
export function SimulationDialog({
    warning,
    draft: real,
    estimate,
    settings,
    onClose,
}: {
    warning: string;
    draft: DraftRun;
    estimate: Estimate;
    settings: NewsletterSettings;
    onClose: () => void;
}) {
    const returnFocus = useReturnFocus();
    const { can } = useAdminAccess();
    const [scenario, setScenario] = useState<Scenario>('fresh');
    const [result, setResult] = useState<Simulation | null>(null);
    const [simulating, setSimulating] = useState(false);
    const [failure, setFailure] = useState('');
    const id = useId();
    const [topic, setTopic] = useState('');
    const [angle, setAngle] = useState('');
    const writer = can('newsletter.create');
    const each = articleCost(settings, estimate);
    const watched = useRef(false);
    const draft = real.run;
    const busy = real.working ? 'draft' : simulating ? 'simulation' : null;
    const error = failure || real.error;

    // The result stays readable for a moment before the Review Queue opens. A reopened popup never moves the page.
    const issue = draft?.status === 'completed' ? draft.issue_id : null;
    useEffect(() => {
        if (busy === 'draft') watched.current = true;
        if (!issue || !watched.current) return;
        const timer = setTimeout(() => openReview(issue), 5000);
        return () => clearTimeout(timer);
    }, [busy, issue]);

    async function run() {
        if (busy) return;
        setSimulating(true);
        setFailure('');
        setResult(null);
        real.clear();
        try {
            setResult(await api<Simulation>('/simulate', 'POST', { scenario }));
        } catch (problem) {
            setFailure(errorText(problem));
        }
        setSimulating(false);
    }

    function write() {
        const subject = topic.trim();
        if (subject && subject.length < 8)
            return setFailure('Describe the topic in at least 8 characters, or leave it empty.');
        setResult(null);
        setFailure('');
        void real.start(subject || null, angle.trim() || null);
    }

    const stages = draft?.stages ?? [];
    const rows: Row[] =
        result?.rows ??
        stages.map((stage, index) => ({
            label: `${index + 1}. ${stage.name}: ${stage.detail}`,
            tone: stage.running
                ? 'running'
                : stage.warning
                  ? 'warning'
                  : 'success',
            tokens: stage.tokens,
            result: stage.running
                ? 'WORKING'
                : stage.warning
                  ? 'CHECK'
                  : 'OK',
        }));
    // There is always one live row while the draft is open, also between two recorded steps.
    if (busy === 'draft' && !stages.some((stage) => stage.running))
        rows.push({
            label: !draft
                ? 'Starting...'
                : draft.status !== 'queued'
                  ? `${stages.length + 1}. Working on the next step...`
                  : real.waiting
                    ? 'Still waiting. The queue worker may not be running; see System check in Settings.'
                    : 'Waiting for the queue worker...',
            tone: 'running',
            tokens: null,
            result: 'WORKING',
        });
    // Keep the newest step in view as the list grows.
    const list = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (rows.length)
            list.current?.lastElementChild?.scrollIntoView({
                block: 'nearest',
            });
    }, [rows.length, busy]);
    const tokens = result?.tokens ?? draft?.tokens ?? 0;

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && busy !== 'simulation') onClose();
            }}
        >
            <DialogContent
                className="nl-dialog nl-simulation"
                overlayClassName="nl-overlay"
                closeClassName="nl-dialog-close"
                onCloseAutoFocus={returnFocus}
            >
                <div className="nl-dialog-heading">
                    <DialogTitle>
                        {writer ? 'Write an article' : 'Simulate pipeline run'}
                    </DialogTitle>
                    <DialogDescription>
                        {writer
                            ? 'AI researches and writes it, then adds a cover. It waits in the Review Queue until you approve it.'
                            : 'Choose a situation to see how the system handles it. This is free and changes nothing.'}
                    </DialogDescription>
                </div>
                {writer && (
                    <div className="nl-brief">
                        <label htmlFor={`${id}-topic`}>
                            Topic or headline idea <small>(optional)</small>
                        </label>
                        <input
                            id={`${id}-topic`}
                            className="nl-input"
                            maxLength={200}
                            disabled={busy !== null}
                            placeholder="e.g. How ERP teams use AI to avoid go-live delays"
                            aria-describedby={`${id}-hint`}
                            value={topic}
                            onChange={(event) => {
                                setTopic(event.target.value);
                                real.renew();
                            }}
                        />
                        <p id={`${id}-hint`}>
                            Leave it empty and AI picks a fresh story from your
                            topics.
                        </p>
                        <label htmlFor={`${id}-angle`}>
                            What should it focus on? <small>(optional)</small>
                        </label>
                        <input
                            id={`${id}-angle`}
                            className="nl-input"
                            maxLength={500}
                            disabled={busy !== null || !topic.trim()}
                            placeholder="e.g. Risk and budget for project offices"
                            value={angle}
                            onChange={(event) => {
                                setAngle(event.target.value);
                                real.renew();
                            }}
                        />
                    </div>
                )}
                <details className="nl-test" open={!writer || undefined}>
                    <summary>Test the system for free</summary>
                    <p>
                        A practice run with sample headlines. Nothing is
                        charged, saved or published.
                    </p>
                    <div
                        className="nl-scenarios"
                        role="radiogroup"
                        aria-label="Scenario"
                    >
                        {scenarios.map((item) => (
                            <label
                                key={item.key}
                                className={
                                    scenario === item.key ? 'is-on' : undefined
                                }
                            >
                                <input
                                    type="radio"
                                    name="newsletter-scenario"
                                    className="sr-only"
                                    checked={scenario === item.key}
                                    disabled={busy !== null}
                                    onChange={() => {
                                        setScenario(item.key);
                                        setResult(null);
                                        setFailure('');
                                        real.clear();
                                    }}
                                />
                                <strong>{item.title}</strong>
                                <span>{item.detail}</span>
                            </label>
                        ))}
                    </div>
                    <button
                        type="button"
                        className={`nl-button${writer ? '' : ' is-blue'}`}
                        disabled={busy !== null}
                        onClick={run}
                    >
                        {busy === 'simulation' ? 'Running...' : 'Run simulation'}
                    </button>
                </details>
                {warning && (
                    <p className="nl-error" role="alert">
                        {warning}
                    </p>
                )}
                <div
                    ref={list}
                    aria-live="polite"
                    className="nl-simulation-result"
                >
                    {busy === 'simulation' && <p>Running the dry run...</p>}
                    {result && (
                        <p className="nl-dry-run">
                            <b>Simulation</b> Dry run of a scheduled slot with
                            sample headlines. Tokens are estimates. Nothing was
                            charged, saved or published.
                        </p>
                    )}
                    {(busy === 'draft' || draft) && (
                        <p className="nl-dry-run">
                            <b>Real article</b> Written with paid AI and your
                            saved settings. It goes to the Review Queue.
                        </p>
                    )}
                    {busy === 'draft' && (
                        <GenerationProgress
                            title="Writing the article"
                            queued={!draft || draft.status === 'queued'}
                            usage={draft?.usage}
                            typical={60}
                        />
                    )}
                    {rows.length > 0 && (
                        <>
                            <ol>
                                {rows.map((row) => (
                                    <li
                                        key={row.label}
                                        className={`is-${row.tone}`}
                                    >
                                        {row.tone === 'running' ? (
                                            <LoaderCircle
                                                size={13}
                                                className="animate-spin motion-reduce:animate-none"
                                                role="img"
                                                aria-label="Working"
                                            />
                                        ) : row.tone === 'warning' ? (
                                            <Zap
                                                size={13}
                                                role="img"
                                                aria-label="Warning"
                                            />
                                        ) : (
                                            <Check
                                                size={13}
                                                role="img"
                                                aria-label="Done"
                                            />
                                        )}
                                        <span>{row.label}</span>
                                        <b className="nl-mono">
                                            {row.tokens === null
                                                ? row.result
                                                : `+${row.tokens.toLocaleString('en-US')} tok`}
                                        </b>
                                    </li>
                                ))}
                            </ol>
                        </>
                    )}
                    {busy === 'draft' && (
                        <p>
                            You can close this window; the draft continues.
                            Tokens are added when each AI step finishes.
                        </p>
                    )}
                    {busy !== 'draft' && draft && (
                        <GenerationUsage usage={draft.usage} />
                    )}
                    {draft?.status === 'completed' &&
                        (draft.issue_id ? (
                            <p>
                                <b>The article is ready to review.</b> It used{' '}
                                {draft.tokens.toLocaleString('en-US')} tokens.{' '}
                                <button
                                    type="button"
                                    className="nl-link"
                                    onClick={() =>
                                        draft.issue_id &&
                                        openReview(draft.issue_id)
                                    }
                                >
                                    Open in Review Queue
                                </button>
                            </p>
                        ) : (
                            <p>No article was created. {draft.message}</p>
                        ))}
                    {(error || draft?.status === 'failed') && (
                        <p className="nl-error" role="alert">
                            {error || draft?.message}
                        </p>
                    )}
                </div>
                <footer className="nl-dialog-footer">
                    <p>
                        {writer && busy === null && !draft && !result && (
                            <>
                                {each === null
                                    ? 'Uses paid AI. '
                                    : `Costs about $${each.toFixed(2)}. `}
                            </>
                        )}
                        {(busy || tokens > 0) && (
                            <>
                                Live tokens:{' '}
                                <b className="nl-mono">
                                    {tokens.toLocaleString('en-US')}
                                </b>
                            </>
                        )}
                        {result && <small> simulated</small>}
                        {busy === 'draft' && (
                            <small>
                                {' '}
                                used, about{' '}
                                {estimate.write.toLocaleString('en-US')}{' '}
                                expected for writing
                            </small>
                        )}
                    </p>
                    <div>
                        <button
                            type="button"
                            className="nl-button"
                            disabled={busy === 'simulation'}
                            onClick={onClose}
                        >
                            Close
                        </button>
                        {can('newsletter.create') && (
                            <button
                                type="button"
                                className="nl-button is-blue"
                                title="Makes paid AI calls"
                                disabled={busy !== null}
                                onClick={write}
                            >
                                {busy === 'draft'
                                    ? 'Writing...'
                                    : 'Write article'}
                            </button>
                        )}
                    </div>
                </footer>
            </DialogContent>
        </Dialog>
    );
}
