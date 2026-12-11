import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { TrendReportTabs } from '@/components/admin/career-trends/TrendReportTabs';
import { LinkedPagination } from '@/components/pm/Pagination';
import type { PageResult } from '@/types/public-content';
type Row = {id: number; slug: string; title: string; category: string; status: string; listed: boolean; ai_generated: boolean};
export default function TrendReports({ reports }: { reports: PageResult<Row> }) {
    return <AdminLayout title="Career Trends" subtitle="Generate, review and publish career reports." active="/admin/trend-reports" selectedTrendSection="reports">
        <div className="pm-dc-main"><section className="pm-admin-panel pm-dc-table-panel">
            <TrendReportTabs current="published"/>
            <div className="pm-dc-filter-toolbar pm-dc-list-toolbar"><div className="pm-dc-list-actions"><Link className="pm-admin-button pm-admin-button-primary" href={applicationUrl("/admin/trend-reports/create")}>Create report</Link><Link className="pm-admin-button" href={applicationUrl("/admin/public-pages/trends")}>Page settings</Link></div></div>
            <div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>Report</th><th>Topic</th><th>Status</th><th>Listed</th><th>Actions</th></tr></thead><tbody>{reports.data.map(report => <tr key={report.id}><td data-label="Report"><strong>{report.title}</strong>{report.ai_generated && <small>AI generated</small>}</td><td data-label="Topic">{report.category}</td><td data-label="Status">{report.status}</td><td data-label="Listed">{report.listed ? 'Yes' : 'No'}</td><td data-label="Actions"><div className="pm-dc-row-actions"><Link className="pm-admin-button" href={applicationUrl(`/admin/trend-reports/${report.id}/edit`)}>Edit</Link>{report.status === 'published' && <Link className="pm-admin-button" href={applicationUrl(`/pm-trends/${report.slug}`)}>View</Link>}</div></td></tr>)}</tbody></table></div>{!reports.data.length && <p>No reports yet.</p>}<LinkedPagination links={reports.links} label="Admin report pages"/>
        </section></div>
    </AdminLayout>;
}
