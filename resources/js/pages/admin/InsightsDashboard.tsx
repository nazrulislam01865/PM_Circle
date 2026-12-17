import { Link } from '@inertiajs/react';
import { FilePlus2, Settings2 } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { InsightsShell, InsightsCard, InsightsBadge, statusTone } from '@/components/admin/insights/InsightsShell';

type MetricKey = 'review' | 'published' | 'revisions' | 'runs';
type Props = {
    metrics: Record<MetricKey, number>;
    reviewQueue: { id: number; status: string; updatedAt: string | null; requestStatus: string | null }[];
    recentArticles: { id: number; slug: string; title: string; category: string | null; status: string; updatedAt: string | null }[];
    configuration: { configured: boolean; timezone: string };
};

const metricLabels: Record<MetricKey, [string, string]> = {
    review: ['Awaiting review', 'Drafts requiring editorial attention'],
    published: ['Published', 'Published Insights articles'],
    revisions: ['Needs revision', 'Failed or cancelled runs'],
    runs: ['Generation runs', 'Recorded trend generation requests'],
};

export default function InsightsDashboard({ metrics, reviewQueue, recentArticles, configuration }: Props) {
    return (
        <AdminLayout title="Insights newsroom" active="/admin/ai/insights" selectedTrendSection="dashboard" insightsMode>
            <InsightsShell
                active="dashboard"
                title="Insights newsroom"
                subtitle="Manage research, editorial review and publication."
                action={
                    <Link className="pm-admin-button pm-admin-button-primary" href={applicationUrl('/admin/ai/insights/create')}>
                        <FilePlus2 size={16} aria-hidden="true" /> Create insight
                    </Link>
                }
                overview={
                    <section className="pm-insights-stats" aria-label="Insights pipeline summary">
                        {(Object.keys(metricLabels) as MetricKey[]).map(key => (
                            <div className="pm-insights-stat" key={key}>
                                <span className="pm-insights-metric-label">{metricLabels[key][0]}</span>
                                <b>{metrics[key]}</b>
                                <span>{metricLabels[key][1]}</span>
                            </div>
                        ))}
                    </section>
                }
                context={
                    <>
                        <InsightsCard title="Portfolio target">
                            <div className="pm-insights-balance">
                                <span>50% News &amp; trends</span>
                                <span>50% Career &amp; learning</span>
                            </div>
                            <p className="pm-admin-hint">
                                Published news: {recentArticles.filter(a => a.status === 'published').length} · Learning: {recentArticles.filter(a => a.category === 'Career & learning').length}
                            </p>
                        </InsightsCard>
                        <InsightsCard title="Configuration">
                            <InsightsBadge tone={configuration.configured ? 'good' : 'warn'}>
                                {configuration.configured ? 'Configured' : 'Not configured'}
                            </InsightsBadge>
                            <p className="pm-admin-hint">Schedule timezone: {configuration.timezone}</p>
                            <Link className="pm-admin-button" href={applicationUrl('/admin/ai/insights?section=setup')}>
                                <Settings2 size={16} aria-hidden="true" /> Open setup
                            </Link>
                        </InsightsCard>
                    </>
                }
            >
                <InsightsCard title="Review queue" className="pm-insights-dashboard-section">
                    {reviewQueue.length ? (
                        <div className="pm-insights-table-wrap">
                            <table className="pm-insights-table">
                                <thead>
                                    <tr><th>Title / topic</th><th>Status</th><th>Access</th><th>Score</th><th>Action</th></tr>
                                </thead>
                                <tbody>
                                    {reviewQueue.map(row => (
                                        <tr key={row.id}>
                                            <td><strong>Draft #{row.id}</strong></td>
                                            <td><InsightsBadge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</InsightsBadge></td>
                                            <td>—</td>
                                            <td>—</td>
                                            <td><Link href={applicationUrl(`/admin/ai/insights?section=reports&list=review&draft=${row.id}`)}>Open</Link></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="pm-insights-empty"><p>No drafts are awaiting review.</p></div>
                    )}
                </InsightsCard>

                <InsightsCard title="Recent articles" className="pm-insights-dashboard-section">
                    {recentArticles.length ? (
                        <div className="pm-insights-table-wrap">
                            <table className="pm-insights-table">
                                <thead>
                                    <tr><th>Title / topic</th><th>Status</th><th>Access</th><th>Score</th><th>Action</th></tr>
                                </thead>
                                <tbody>
                                    {recentArticles.map(article => (
                                        <tr key={article.id}>
                                            <td>
                                                <strong>{article.title}</strong>
                                                <small className="pm-insights-row-meta">{article.category || 'Uncategorised'}</small>
                                            </td>
                                            <td><InsightsBadge tone={statusTone(article.status)}>{article.status.replaceAll('_', ' ')}</InsightsBadge></td>
                                            <td>—</td>
                                            <td>—</td>
                                            <td><Link href={applicationUrl(`/admin/insight-reports/${article.id}/edit`)} aria-label={`Open ${article.title}`}>Open</Link></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="pm-insights-empty"><p>No Insight articles have been recorded yet.</p></div>
                    )}
                </InsightsCard>
            </InsightsShell>
        </AdminLayout>
    );
}
