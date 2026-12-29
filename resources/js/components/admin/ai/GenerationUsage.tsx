import { useEffect, useState } from 'react';

/** Tokens and money of the requests behind one generated item (App\Domain\AI\Services\GenerationUsage). */
export type GenUsage = {
    inputTokens: number;
    outputTokens: number;
    cost: number;
    estimated: boolean;
    reserved: number | null;
    unconfirmed: boolean;
    startedAt: string | null;
};

export const money = (value: number) => (value > 0 && value < 0.0001 ? 'under $0.0001' : `$${value.toFixed(4)}`);

/** "1,240 tokens · $0.0123". While a request is open, also the most it can cost. */
export function GenerationUsage({ usage, active = false }: { usage?: GenUsage | null; active?: boolean }) {
    if (!usage && !active) return null;
    const { inputTokens = 0, outputTokens = 0, cost = 0, estimated = false, reserved = null, unconfirmed = false } = usage ?? {};
    return (
        <p className="pm-gen-usage">
            <span>{active ? 'Used so far' : 'AI usage'}</span>
            <b>{(inputTokens + outputTokens).toLocaleString('en-US')} tokens</b>
            <b>{estimated && 'about '}{money(cost)}</b>
            {active ? (
                <small>
                    {reserved ? `This request can cost up to ${money(reserved)}. ` : ''}
                    Exact tokens and cost are added when it finishes.
                </small>
            ) : unconfirmed ? (
                <small>The provider did not confirm the last request{reserved ? `, so up to ${money(reserved)} more may be charged` : ''}.</small>
            ) : (
                <small>{`Input ${inputTokens.toLocaleString('en-US')} · Output ${outputTokens.toLocaleString('en-US')}`}</small>
            )}
        </p>
    );
}

/**
 * Progress of one AI request with its tokens and cost. Providers report no percentage, so the bar follows
 * the usual duration, slows down near the end and never claims to be complete.
 */
export function GenerationProgress({ title, usage, queued = false, typical = 35 }: { title: string; usage?: GenUsage | null; queued?: boolean; typical?: number }) {
    // The clock starts in the browser: a time rendered on the server would not match the one shown on load.
    const [clock, setClock] = useState<{ opened: number; now: number } | null>(null);
    useEffect(() => {
        const tick = () => setClock((current) => ({ opened: current?.opened ?? Date.now(), now: Date.now() }));
        tick();
        const timer = window.setInterval(tick, 1000);
        return () => window.clearInterval(timer);
    }, []);
    const now = clock?.now ?? 0;
    const started = usage?.startedAt ? Date.parse(usage.startedAt) : (clock?.opened ?? 0);
    const seconds = queued || !clock ? 0 : Math.max(0, Math.round((now - started) / 1000));
    const percent = Math.min(95, Math.round(95 * (1 - Math.exp(-seconds / typical))));
    return (
        <div className="pm-gen-progress">
            <div>
                <b role="status">{title}</b>
                <span>{queued ? 'Waiting to start' : clock ? `About ${percent}% · ${seconds}s` : 'Working'}</span>
            </div>
            <progress max={100} value={percent} aria-label={title} />
            <GenerationUsage usage={usage} active />
        </div>
    );
}
