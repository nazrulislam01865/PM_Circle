import { applicationUrl } from '@/lib/application-url';
import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { InsightsBadge, InsightsShell, statusTone } from '@/components/admin/insights/InsightsShell';
import { LinkedPagination } from '@/components/pm/Pagination';
import type { PageResult } from '@/types/public-content';

type Row = { id: number; slug: string; title: string; category: string; status: string; listed: boolean; ai_generated: boolean };
const prototypeStatuses = ['All statuses', 'Draft', 'Awaiting review', 'Needs revision', 'Approved', 'Scheduled', 'Published', 'Withdrawn', 'Rejected'];
const normalized = (value: string) => value.toLowerCase().replaceAll('_', ' ');

export default function TrendReports({ reports, filters }: { reports: PageResult<Row>; filters: { search: string; status: string | null } }) {
    const [query, setQuery] = useState(filters.search);
    const [status, setStatus] = useState(filters.status ?? 'All statuses');
    const [deleting, setDeleting] = useState<number | null>(null);
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    useEffect(() => {
        const selectedStatus = status === 'All statuses' ? null : status.toLowerCase().replaceAll(' ', '_');
        if (query === filters.search && selectedStatus === filters.status) return;
        const timer = window.setTimeout(() => router.get(applicationUrl('/admin/insight-reports'), { search: query, status: selectedStatus ?? '' }, { preserveState: true, replace: true, only: ['reports', 'filters'] }), 350);
        return () => window.clearTimeout(timer);
    }, [query, status, filters.search, filters.status]);
    function remove(id: number) {
        if (deleting !== null || !window.confirm('Delete this report? It will no longer be publicly accessible. Existing records will be retained.')) return;
        setDeleting(id);
        router.delete(applicationUrl(`/admin/insight-reports/${id}`), { preserveScroll: true, onFinish: () => setDeleting(null) });
    }
    return <AdminLayout title="Insights" active="/admin/insight-reports" selectedTrendSection="articles" insightsMode>
        <InsightsShell active="articles" title="Article management" subtitle="Search drafts and publication records." action={<Link href={applicationUrl('/admin/ai/insights?section=reports')} className="pm-admin-button pm-admin-button-primary">Create insight</Link>}>
            <section className="pm-insights-card">
                {flash?.status && <p role="status" className="pm-admin-notice pm-admin-notice-success">{flash.status}</p>}
                <div className="pm-insights-filters"><label htmlFor="insights-article-search" className="sr-only">Search titles or topic</label><input id="insights-article-search" type="search" placeholder="Search titles or topic" value={query} onChange={event => setQuery(event.target.value)}/><label htmlFor="insights-article-status" className="sr-only">Article status</label><select id="insights-article-status" value={status} onChange={event => setStatus(event.target.value)}>{prototypeStatuses.map(value => <option key={value}>{value}</option>)}</select></div>
                <div className="pm-insights-table-wrap"><table className="pm-insights-table"><thead><tr><th>Title / topic</th><th>Status</th><th>Access</th><th>Score</th><th>Actions</th></tr></thead><tbody>{reports.data.map(report => <tr key={report.id}><td><strong>{report.title}</strong><small className="pm-insights-row-meta">{report.category}{report.ai_generated ? ' · AI generated' : ''}</small></td><td><InsightsBadge tone={statusTone(report.status)}>{normalized(report.status)}</InsightsBadge></td><td>—</td><td>—</td><td><div className="pm-insights-row-actions"><Link className="pm-insights-table-action" href={applicationUrl(`/admin/insight-reports/${report.id}/edit`)}>Open</Link>{report.status === 'published' && <Link className="pm-insights-table-action" href={applicationUrl(`/insights/${report.slug}`)}>View</Link>}<button type="button" disabled={deleting !== null} onClick={() => remove(report.id)}>{deleting === report.id ? 'Deleting…' : 'Delete'}</button></div></td></tr>)}</tbody></table></div>
                {!reports.data.length && <p className="pm-insights-empty">No matching articles.</p>}
                <LinkedPagination links={reports.links} label="Admin article pages"/>
                <p className="pm-insights-list-note">Access and quality scores are not present in the article list data.</p>
            </section>
        </InsightsShell>
    </AdminLayout>;
}
