import { Link } from '@inertiajs/react';
import { FilePlus2 } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { InsightsShell, InsightsCard, InsightsBadge, statusTone } from '@/components/admin/insights/InsightsShell';

type MetricKey = 'review' | 'published' | 'revisions' | 'runs';
type Props = {
    metrics: Record<MetricKey, number>;
    reviewQueue: { id: number; status: string; updatedAt: string | null; requestStatus: string | null }[];
    recentArticles: { id: number; slug: string; title: string; category: string | null; status: string; updatedAt: string | null }[];
};

const metricLabels: Record<MetricKey, [string, string]> = {
    review: ['Awaiting review', 'Drafts requiring editorial attention'],
    published: ['Published', 'Published Insights articles'],
    revisions: ['Needs revision', 'Failed or cancelled runs'],
    runs: ['Generation runs', 'Recorded trend generation requests'],
};

export default function InsightsDashboard({ metrics, reviewQueue, recentArticles }: Props) {
    const recentPublished = recentArticles.filter(article => article.status === 'published');
    const recentLearning = recentPublished.filter(article => article.category === 'Career & learning').length;
    const recentNews = recentPublished.length - recentLearning;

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
            >
                <InsightsCard title="Portfolio target" className="pm-insights-portfolio-card">
                    <p className="pm-insights-portfolio-intro">Aim for an even mix of news and career learning articles.</p>
                    <div className="pm-insights-portfolio-grid" aria-label="Portfolio target: 50% news and trends, 50% career and learning">
                        <div className="pm-insights-portfolio-item is-news">
                            <strong>50%</strong>
                            <span>News &amp; trends</span>
                        </div>
                        <div className="pm-insights-portfolio-item is-learning">
                            <strong>50%</strong>
                            <span>Career &amp; learning</span>
                        </div>
                    </div>
                    <p className="pm-admin-hint pm-insights-portfolio-note">Among the {recentArticles.length} recent articles shown below: {recentNews} published in other categories · {recentLearning} published in career and learning.</p>
                </InsightsCard>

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
