import { Link } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { InsightsShell, InsightsCard, InsightsBadge, statusTone } from '@/components/admin/insights/InsightsShell';
import { applicationUrl } from '@/lib/application-url';

type View = 'runs' | 'calendar' | 'accuracy' | 'monitoring';
type Run = { id: number; status: string; cost_usd: string | null; created_at: string; error_code: string | null };
type Scheduled = { id: number; status: string; publication_at: string };
type Props = {
    view: View;
    timezone: string;
    runs: Run[];
    scheduled: Scheduled[];
    monitoring: { researchConfigured: boolean; automationEnabled: boolean } | null;
};

const viewToTab: Record<View, 'runs' | 'calendar' | 'accuracy' | 'monitoring'> = {
    runs: 'runs',
    calendar: 'calendar',
    accuracy: 'accuracy',
    monitoring: 'monitoring',
};

const titles: Record<View, string> = {
    runs: 'Generation runs',
    calendar: 'Publishing calendar',
    accuracy: 'Accuracy reports',
    monitoring: 'Monitoring',
};

const descriptions: Record<View, string> = {
    runs: 'Inspect actual generation requests, costs, and failure reasons.',
    calendar: 'Planned release slots and approval status.',
    accuracy: 'Reader accuracy reports and editorial resolution.',
    monitoring: 'Current Insights service readiness and editorial activity.',
};

const stages = ['Queued', 'Researching', 'Evidence ready', 'Drafting', 'Checking', 'Imaging', 'Completed'];

export default function InsightsOperations({ view, timezone, runs, scheduled, monitoring }: Props) {
    return (
        <AdminLayout title={titles[view]} active="/admin/ai/insights" insightsMode>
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
                    <InsightsCard>
                        <div className="pm-insights-card-heading">
                            <h2>Recent runs</h2>
                            <span style={{ color: 'var(--muted)', fontSize: 'var(--text-xs)' }}>Latest 50</span>
                        </div>
                        <div className="pm-insights-table-wrap">
                            <table className="pm-insights-table">
                                <thead>
                                    <tr><th>Run</th><th>Mode</th><th>Status</th><th>Cost (USD)</th><th>Reason</th><th>Created</th><th>Details</th></tr>
                                </thead>
                                <tbody>
                                    {runs.map(run => (
                                        <tr key={run.id}>
                                            <td>#{run.id}</td>
                                            <td>Automatic discovery</td>
                                            <td><InsightsBadge tone={statusTone(run.status)}>{run.status.replaceAll('_', ' ')}</InsightsBadge></td>
                                            <td>{run.cost_usd === null ? '—' : Number(run.cost_usd).toFixed(4)}</td>
                                            <td>{run.error_code ?? '—'}</td>
                                            <td>{run.created_at}</td>
                                            <td>
                                                <div className="pm-insights-stages">
                                                    {stages.map((s, i) => (
                                                        <span key={s} className={run.status === 'completed' || i < 2 ? 'is-done' : ''}>{s}</span>
                                                    ))}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {!runs.length && <div className="pm-insights-empty"><p>No generation runs yet.</p></div>}
                        <div className="pm-insights-callout">
                            Run details show the prototype stage timeline. Actual stage data depends on the generation service recording each transition.
                        </div>
                    </InsightsCard>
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
