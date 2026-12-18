import { Link, router } from '@inertiajs/react';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { InsightsShell, InsightsCard, InsightsBadge, statusTone } from '@/components/admin/insights/InsightsShell';
import { applicationUrl } from '@/lib/application-url';

type View = 'runs' | 'calendar' | 'accuracy' | 'monitoring';
type Run = { key: string; id: number | null; draft_id: number | null; status: string; cost_usd: string | null; created_at: string; error_code: string | null };
type Scheduled = { id: number; status: string; publication_at: string };
type Props = {
    view: View;
    timezone: string;
    runs: Run[];
    scheduled: Scheduled[];
    monitoring: { researchConfigured: boolean; automationEnabled: boolean; imageProviderStatus: string; coverEnabled: boolean } | null;
};

const viewToTab: Record<View, 'runs' | 'calendar' | 'accuracy' | 'monitoring'> = {
    runs: 'runs', calendar: 'calendar', accuracy: 'accuracy', monitoring: 'monitoring',
};

const titles: Record<View, string> = {
    runs: 'Generation runs', calendar: 'Publishing calendar', accuracy: 'Accuracy reports', monitoring: 'Monitoring',
};

const descriptions: Record<View, string> = {
    runs: 'Inspect actual generation requests, costs, and failure reasons.',
    calendar: 'Planned release slots and approval status.',
    accuracy: 'Reader accuracy reports and editorial resolution.',
    monitoring: 'Current Insights service readiness and editorial activity.',
};

const formatRunDate = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function GeneratingBanner({ draftId, onComplete }: { draftId: string; onComplete: (id: string) => void }) {
    const [dots, setDots] = useState<string>('');
    const [status, setStatus] = useState<string>('Generating');
    const intervalRef = useRef<ReturnType<typeof setInterval>>(undefined);
    const pollRef = useRef<ReturnType<typeof setInterval>>(undefined);

    useEffect(() => {
        intervalRef.current = setInterval(() => setDots(d => d.length >= 3 ? '' : d + '.'), 500);
        return () => clearInterval(intervalRef.current);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const poll = () => {
            fetch(applicationUrl(`/admin/ai/insights/drafts/${draftId}`), { credentials: 'same-origin', headers: { Accept: 'application/json' } })
                .then(res => { if (!res.ok) throw new Error('poll failed'); return res.json(); })
                .then(data => {
                    if (cancelled) return;
                    const st = data?.status;
                    if (st === 'research_queued' || st === 'researching') {
                        setStatus(st === 'researching' ? 'Researching sources' : 'Queued for research');
                    } else if (st === 'queued') {
                        setStatus('Generating article');
                    } else if (st === 'pending_review' || st === 'approved' || st === 'published') {
                        onComplete(draftId);
                    } else if (st === 'failed' || st === 'cancelled') {
                        onComplete(draftId);
                    }
                })
                .catch(() => {});
        };
        poll();
        pollRef.current = setInterval(poll, 4000);
        return () => { cancelled = true; clearInterval(pollRef.current); };
    }, [draftId, onComplete]);

    return (
        <div className="pm-insights-callout" style={{ display: 'flex', alignItems: 'center', gap: 'var(--s3)', marginBottom: 'var(--s4)' }}>
            <div style={{ width: 20, height: 20, border: '3px solid var(--primary, #2563eb)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'pm-spin 0.8s linear infinite' }} />
            <div>
                <strong>{status}{dots}</strong>
                <p style={{ margin: 'var(--s1) 0 0', fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
                    Draft #{draftId} is being generated. This page will update automatically.
                </p>
            </div>
        </div>
    );
}

function CompletionPopup({ draftId, onDismiss }: { draftId: string; onDismiss: () => void }) {
    return (
        <div style={{
            position: 'fixed', bottom: 'var(--s6)', right: 'var(--s6)', zIndex: 1000,
            background: 'var(--surface, #fff)', border: '1px solid var(--border, #e5e7eb)',
            borderRadius: 'var(--radius-lg, 12px)', padding: 'var(--s4) var(--s5)',
            boxShadow: '0 10px 40px rgba(0,0,0,.15)', maxWidth: 380,
        }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--s3)' }}>
                <span style={{ fontSize: '1.5rem' }}>✓</span>
                <div style={{ flex: 1 }}>
                    <strong style={{ display: 'block', marginBottom: 'var(--s1)' }}>Generation complete</strong>
                    <p style={{ margin: '0 0 var(--s3)', fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
                        Draft #{draftId} has been generated and is ready for editorial review.
                    </p>
                    <div style={{ display: 'flex', gap: 'var(--s2)' }}>
                        <Link
                            className="pm-admin-button pm-admin-button-primary"
                            href={applicationUrl('/admin/ai/insights?section=reports&list=review')}
                            style={{ fontSize: 'var(--text-sm)' }}
                        >
                            Visit review queue
                        </Link>
                        <button type="button" className="pm-admin-button" onClick={onDismiss} style={{ fontSize: 'var(--text-sm)' }}>Dismiss</button>
                    </div>
                </div>
                <button type="button" onClick={onDismiss} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 'var(--s1)', color: 'var(--muted)' }} aria-label="Dismiss">×</button>
            </div>
        </div>
    );
}

export default function InsightsOperations({ view, timezone, runs, scheduled, monitoring }: Props) {
    const [expandedRun, setExpandedRun] = useState<string | null>(null);
    const [generatingId, setGeneratingId] = useState<string | null>(null);
    const [completedId, setCompletedId] = useState<string | null>(null);

    useEffect(() => {
        if (view !== 'runs') return;
        const params = new URLSearchParams(window.location.search);
        const id = params.get('generating');
        if (id) setGeneratingId(id);
    }, [view]);

    const handleComplete = useCallback((id: string) => {
        setGeneratingId(null);
        setCompletedId(id);
        router.reload({ only: ['runs'] });
    }, []);

    return (
        <AdminLayout title={titles[view]} active="/admin/ai/insights" selectedTrendSection={view} insightsMode>
            <InsightsShell
                active={viewToTab[view]}
                title={titles[view]}
                subtitle={descriptions[view]}
                action={view === 'runs' ? (
                    <Link className="pm-admin-button pm-admin-button-primary" href={applicationUrl('/admin/ai/insights/create')}>
                        Create insight
                    </Link>
                ) : undefined}
            >
                {view === 'runs' && (
                    <>
                        {generatingId && <GeneratingBanner draftId={generatingId} onComplete={handleComplete} />}
                        {completedId && <CompletionPopup draftId={completedId} onDismiss={() => setCompletedId(null)} />}
                        <InsightsCard>
                            <div className="pm-insights-card-heading">
                                <h2>Recent runs</h2>
                                <span style={{ color: 'var(--muted)', fontSize: 'var(--text-xs)' }}>Latest 50</span>
                            </div>
                            <div className="pm-insights-table-wrap">
                                <table className="pm-insights-table">
                                    <thead>
                                        <tr><th>#</th><th>Type</th><th>Status</th><th>Cost (USD)</th><th>Error</th><th>Created</th><th>Details</th></tr>
                                    </thead>
                                    <tbody>
                                        {runs.map((run, idx) => (<Fragment key={run.key}>
                                            <tr style={generatingId && String(run.draft_id) === generatingId ? { background: 'var(--blue-50, #eff6ff)' } : undefined}>
                                                <td>{runs.length - idx}</td>
                                                <td>{run.id ? `Request #${run.id}` : `Draft #${run.draft_id}`}</td>
                                                <td>
                                                    <InsightsBadge tone={generatingId && String(run.draft_id) === generatingId && ['queued', 'researching'].includes(run.status) ? 'warn' : statusTone(run.status)}>
                                                        {generatingId && String(run.draft_id) === generatingId && ['queued', 'researching'].includes(run.status) ? 'generating' : run.status.replaceAll('_', ' ')}
                                                    </InsightsBadge>
                                                </td>
                                                <td>{run.cost_usd === null ? '—' : Number(run.cost_usd).toFixed(4)}</td>
                                                <td>{run.error_code ?? '—'}</td>
                                                <td><time dateTime={run.created_at}>{formatRunDate(run.created_at)}</time></td>
                                                <td><button type="button" className="pm-insights-table-action" aria-expanded={expandedRun === run.key} onClick={() => setExpandedRun(expandedRun === run.key ? null : run.key)}>{expandedRun === run.key ? 'Hide details' : 'Details'}</button></td>
                                            </tr>
                                            {expandedRun === run.key && <tr className="pm-insights-run-details"><td colSpan={7}><strong>{run.id ? `Request #${run.id}` : `Draft #${run.draft_id}`}</strong><p>Recorded status: {run.status.replaceAll('_', ' ')} · Cost: {run.cost_usd === null ? 'Not reported' : `$${Number(run.cost_usd).toFixed(4)}`} · Error: {run.error_code ?? 'None recorded'}</p>{run.draft_id && <Link href={applicationUrl(`/admin/ai/insights?section=reports&list=review&draft=${run.draft_id}`)}>Open draft</Link>}</td></tr>}
                                        </Fragment>))}
                                    </tbody>
                                </table>
                            </div>
                            {!runs.length && <div className="pm-insights-empty"><p>No generation runs yet.</p></div>}
                            <p className="pm-insights-list-note">Research failures appear here even when no AI request was created. Costs appear only when recorded by a provider request.</p>
                        </InsightsCard>
                    </>
                )}

                {view === 'calendar' && (
                    <InsightsCard>
                        <h2>Upcoming slots</h2>
                        <p>Times use the configured timezone: {timezone}.</p>
                        <div className="pm-insights-table-wrap">
                            <table className="pm-insights-table">
                                <thead>
                                    <tr><th>Time</th><th>Article</th><th>Status</th><th>Action</th></tr>
                                </thead>
                                <tbody>
                                    {scheduled.map(item => (
                                        <tr key={item.id}>
                                            <td>{item.publication_at}</td>
                                            <td>Editorial draft #{item.id}</td>
                                            <td><InsightsBadge tone={statusTone(item.status)}>{item.status}</InsightsBadge></td>
                                            <td>
                                                <Link href={applicationUrl(`/admin/ai/insights?section=reports&list=review&draft=${item.id}`)}>Open</Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {!scheduled.length && <div className="pm-insights-empty"><p>No approved articles scheduled yet.</p></div>}
                        <div className="pm-insights-callout is-warning">
                            Unapproved or changed revisions remain private even at release time. No background jobs run without an active configuration.
                        </div>
                        <Link className="pm-admin-button" href={applicationUrl('/admin/ai/insights?section=reports&list=review')}>
                            Open review queue
                        </Link>
                    </InsightsCard>
                )}

                {view === 'accuracy' && (
                    <InsightsCard>
                        <h2>Reader accuracy reports</h2>
                        <div className="pm-insights-empty">
                            <p>No accuracy report store or editorial resolution workflow is available in this application.</p>
                        </div>
                        <div className="pm-insights-callout is-warning">
                            Accuracy reporting needs a product decision and server data contract before reader submissions or moderation actions can be enabled.
                        </div>
                        <Link className="pm-admin-button" href={applicationUrl('/admin/insight-reports/comment-reports')}>
                            View reported comments
                        </Link>
                    </InsightsCard>
                )}

                {view === 'monitoring' && (
                    <>
                        <InsightsCard title="Operational readiness">
                            <dl className="pm-insights-monitor-list">
                                <div>
                                    <dt>Research connection</dt>
                                    <dd>{monitoring?.researchConfigured ? 'Configured' : 'Not configured'}</dd>
                                </div>
                                <div>
                                    <dt>Automation</dt>
                                    <dd>{monitoring?.automationEnabled ? 'Enabled' : 'Disabled'}</dd>
                                </div>
                                <div>
                                    <dt>Cover images</dt>
                                    <dd>{monitoring?.coverEnabled ? monitoring?.imageProviderStatus : 'Disabled in settings'}</dd>
                                </div>
                            </dl>
                        </InsightsCard>
                        <InsightsCard title="Cost ledger">
                            <div className="pm-insights-callout">
                                Provider costs are recorded per run. Actual billing reconciliation requires provider account access and is not available in this view.
                            </div>
                            <Link className="pm-admin-button" href={applicationUrl('/admin/ai/insights?section=operations&view=runs')}>
                                View generation runs
                            </Link>
                        </InsightsCard>
                        <InsightsCard title="Portfolio breakdown">
                            <div className="pm-insights-balance">
                                <span>News target 50%</span>
                                <span>Learning target 50%</span>
                            </div>
                            <p>Reader engagement, latency, real evidence and pricing need live pilot instrumentation.</p>
                        </InsightsCard>
                        <InsightsCard title="Diagnostics">
                            <p>Generation status and error codes are available in the run list. Provider secrets and internal logs are not exposed here.</p>
                            <Link className="pm-admin-button" href={applicationUrl('/admin/ai/insights?section=operations&view=runs')}>
                                View generation runs
                            </Link>
                        </InsightsCard>
                    </>
                )}
            </InsightsShell>
        </AdminLayout>
    );
}
