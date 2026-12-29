import { GenerationProgress, GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { router } from '@inertiajs/react';
import { Check, LoaderCircle, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { api, errorText } from './api';
import type { Estimate, Scenario, Simulation } from './types';
import type { DraftRun } from './useDraftRun';
import { useReturnFocus } from './useReturnFocus';

const scenarios: { key: Scenario; title: string; detail: string }[] = [
    {
        key: 'fresh',
        title: '1. Normal fresh news run',
        detail: 'Passes 30d cooldown → writes → publishes',
    },
    {
        key: 'duplicate',
        title: '2. Duplicate news detected',
        detail: 'Caught at 410 tok (84% match) → auto-pivots',
    },
    {
        key: 'empty',
        title: '3. No fresh news available',
        detail: 'Triggers Step 3 Fallback seamlessly (0% fail)',
    },
    {
        key: 'image_timeout',
        title: '4. Image API timeout',
        detail: 'Applies clean Fallback Cover without crashing',
    },
];

type Row = Omit<Simulation['rows'][number], 'tone'> & {
    tone: Simulation['rows'][number]['tone'] | 'running';
};
const openReview = (issue: number) =>
    router.visit(applicationUrl(`/admin/newsletter/review?issue=${issue}`));

/**
 * The simulation is a dry run on sample headlines. The real draft is a separate paid run with the saved setup; it
 * shows its stages in the same list and ends in the Review Queue.
 */
export function SimulationDialog({
    warning,
    draft: real,
    estimate,
    onClose,
}: {
    warning: string;
    draft: DraftRun;
    estimate: Estimate;
    onClose: () => void;
}) {
    const returnFocus = useReturnFocus();
    const { can } = useAdminAccess();
    const [scenario, setScenario] = useState<Scenario>('fresh');
    const [result, setResult] = useState<Simulation | null>(null);
    const [simulating, setSimulating] = useState(false);
    const [failure, setFailure] = useState('');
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
                ? 'Starting the draft...'
                : draft.status !== 'queued'
                  ? `${stages.length + 1}. Working on the next step...`
                  : real.waiting
                    ? 'Still waiting. The queue worker may not be running; see Pipeline readiness.'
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
                        {can('newsletter.create')
                            ? 'Generate draft'
                            : 'Simulate zero-failure pipeline run'}
                    </DialogTitle>
                    <DialogDescription>
                        {can('newsletter.create')
                            ? 'Generate a real draft from your saved setup, or choose a scenario to test the pipeline for free.'
                            : 'Choose a real-world scenario to test deduplication, fallbacks, and token savings.'}
                    </DialogDescription>
                </div>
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
                            <b>Real draft</b> Uses your saved setup and paid AI,
                            not the scenario above. It goes to the Review Queue
                            and is not published until someone approves it.
                        </p>
                    )}
                    {busy === 'draft' && (
                        <GenerationProgress
                            title="Generating the draft"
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
                                <b>The draft is ready.</b> It used{' '}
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
                            <p>No draft was created. {draft.message}</p>
                        ))}
                    {(error || draft?.status === 'failed') && (
                        <p className="nl-error" role="alert">
                            {error || draft?.message}
                        </p>
                    )}
                </div>
                <footer className="nl-dialog-footer">
                    <p>
                        Live tokens:{' '}
                        <b className="nl-mono">
                            {tokens.toLocaleString('en-US')}
                        </b>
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
                        <button
                            type="button"
                            className={`nl-button${can('newsletter.create') ? '' : ' is-blue'}`}
                            disabled={busy !== null}
                            onClick={run}
                        >
                            {busy === 'simulation'
                                ? 'Running...'
                                : 'Run simulation'}
                        </button>
                        {can('newsletter.create') && (
                            <button
                                type="button"
                                className="nl-button is-blue"
                                title="Makes paid AI calls"
                                disabled={busy !== null}
                                onClick={() => {
                                    setResult(null);
                                    setFailure('');
                                    void real.start();
                                }}
                            >
                                {busy === 'draft'
                                    ? 'Generating...'
                                    : 'Generate real draft'}
                            </button>
                        )}
                    </div>
                </footer>
            </DialogContent>
        </Dialog>
    );
}
