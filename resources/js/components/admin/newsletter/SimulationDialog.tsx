import { router } from '@inertiajs/react';
import { Check, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { requestKey } from '@/lib/request-key';
import { api, errorText, followRun } from './api';
import type { Run, Scenario, Simulation } from './types';
import { useReturnFocus } from './useReturnFocus';

const scenarios: { key: Scenario; title: string; detail: string }[] = [
    {
        key: 'fresh',
        title: '1. Normal Fresh News Run',
        detail: 'Passes 30d cooldown → writes → publishes',
    },
    {
        key: 'duplicate',
        title: '2. Duplicate News Detected',
        detail: 'Caught at 410 tok (84% match) → auto-pivots',
    },
    {
        key: 'empty',
        title: '3. No Fresh News Available',
        detail: 'Triggers Step 3 Fallback seamlessly (0% fail)',
    },
    {
        key: 'image_timeout',
        title: '4. Image API Timeout',
        detail: 'Applies clean Fallback Cover without crashing',
    },
];

/**
 * The simulation is a dry run on sample headlines. The real draft is a separate paid run with the saved setup; it
 * shows its stages in the same list and ends in the Review Queue.
 */
export function SimulationDialog({
    warning,
    onClose,
}: {
    warning: string;
    onClose: () => void;
}) {
    const returnFocus = useReturnFocus();
    const { can } = useAdminAccess();
    const [scenario, setScenario] = useState<Scenario>('fresh');
    const [result, setResult] = useState<Simulation | null>(null);
    const [draft, setDraft] = useState<Run | null>(null);
    const [waiting, setWaiting] = useState(false);
    const [busy, setBusy] = useState<'simulation' | 'draft' | null>(null);
    const [error, setError] = useState('');
    const key = useRef(requestKey());
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    async function generate() {
        if (busy) return;
        setBusy('draft');
        setError('');
        setResult(null);
        setDraft(null);
        setWaiting(false);
        try {
            const started = await api<{ run: number }>('/drafts', 'POST', {
                topic: null,
                key: key.current,
            });
            const finished = await followRun(started.run, (current, stuck) => {
                if (!mounted.current) return false;
                setDraft(current);
                setWaiting(stuck);
                return true;
            });
            if (finished) {
                key.current = requestKey();
                if (finished.issue_id) {
                    // Redirect to the Review Queue instead of leaving the
                    // finished run stranded on this popup.
                    router.visit(
                        applicationUrl(
                            `/admin/newsletter/review?issue=${finished.issue_id}`,
                        ),
                    );
                    return;
                }
                router.reload({
                    only: ['estimate', 'pendingReviews', 'readiness'],
                });
            } else if (mounted.current) {
                setError(
                    'This is taking longer than usual. See Memory & Logs for the result.',
                );
            }
        } catch (failure) {
            if (mounted.current) setError(errorText(failure));
        }
        if (mounted.current) setBusy(null);
    }

    async function run() {
        if (busy) return;
        setBusy('simulation');
        setError('');
        setResult(null);
        setDraft(null);
        try {
            setResult(await api<Simulation>('/simulate', 'POST', { scenario }));
        } catch (failure) {
            setError(errorText(failure));
        }
        setBusy(null);
    }

    const rows: Simulation['rows'] =
        result?.rows ??
        (draft?.stages ?? []).map((stage, index) => ({
            label: `${index + 1}. ${stage.name}: ${stage.detail}`,
            tone: stage.warning ? 'warning' : 'success',
            tokens: stage.tokens,
            result: stage.warning ? 'CHECK' : 'OK',
        }));
    const progress = !draft
        ? 'Starting the draft...'
        : draft.status === 'queued'
          ? waiting
              ? 'Still waiting. The queue worker may not be running; see Pipeline Readiness.'
              : 'Waiting for the queue worker...'
          : 'Researching and writing...';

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
                        Simulate Zero-Failure Pipeline Run
                    </DialogTitle>
                    <DialogDescription>
                        Choose a real-world scenario to test deduplication,
                        fallbacks, and token savings.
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
                                    setDraft(null);
                                    setError('');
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
                <div aria-live="polite" className="nl-simulation-result">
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
                    {rows.length > 0 && (
                        <>
                            <ol>
                                {rows.map((row) => (
                                    <li
                                        key={row.label}
                                        className={`is-${row.tone}`}
                                    >
                                        {row.tone === 'warning' ? (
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
                                                : `+${row.tokens}`}
                                        </b>
                                    </li>
                                ))}
                            </ol>
                        </>
                    )}
                    {busy === 'draft' && (
                        <p>
                            {progress} You can close this window; the draft
                            continues.
                        </p>
                    )}
                    {draft?.status === 'completed' &&
                        (draft.issue_id ? (
                            <p>
                                <b>The draft is ready.</b> Redirecting to the
                                Review Queue...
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
                        Live Tokens:{' '}
                        <b className="nl-mono">
                            {(
                                result?.tokens ??
                                draft?.tokens ??
                                0
                            ).toLocaleString('en-US')}
                        </b>
                        {result && <small> simulated</small>}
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
                                : 'Run Simulation'}
                        </button>
                        {can('newsletter.create') && (
                            <button
                                type="button"
                                className="nl-button is-blue"
                                title="Makes paid AI calls"
                                disabled={busy !== null}
                                onClick={generate}
                            >
                                {busy === 'draft'
                                    ? 'Generating...'
                                    : 'Generate Real Draft'}
                            </button>
                        )}
                    </div>
                </footer>
            </DialogContent>
        </Dialog>
    );
}
