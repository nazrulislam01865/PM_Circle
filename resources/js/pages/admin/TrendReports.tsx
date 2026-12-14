import { applicationUrl } from '@/lib/application-url';
import { router, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { Eye, FlaskConical, Pencil, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { TrendReportTabs } from '@/components/admin/career-trends/TrendReportTabs';
import { ReportRowAction, ReportRowActions } from '@/components/admin/career-trends/ReportRowActions';
import { insightReviewListPath } from '@/components/admin/career-trends/reviewState';
import { queueInsightDraft } from '@/components/admin/career-trends/TrendDraftWorkspace';
import { LinkedPagination } from '@/components/pm/Pagination';
import type { PageResult } from '@/types/public-content';

type Row = {id: number; slug: string; title: string; category: string; status: string; listed: boolean; ai_generated: boolean};

export default function TrendReports({ reports }: { reports: PageResult<Row> }) {
    const [deleting, setDeleting] = useState<number|null>(null);
    const [generating, setGenerating] = useState(false);
    const [error, setError] = useState('');
    const slot = useRef<string|null>(null);
    const generationLock = useRef(false);
    const {flash} = usePage<{flash?:{status?:string}}>().props;

    async function generate() {
        if (generationLock.current || deleting !== null) return;
        generationLock.current = true;
        setGenerating(true);
        setError('');
        try {
            await queueInsightDraft(slot);
            router.visit(applicationUrl(insightReviewListPath), {
                onFinish: () => { generationLock.current = false; setGenerating(false); },
            });
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Could not generate a test report.');
            generationLock.current = false;
            setGenerating(false);
        }
    }

    function remove(id: number) {
        if (deleting !== null || generationLock.current || !window.confirm('Delete this report? It will no longer be publicly accessible. Existing records will be retained.')) return;
        setDeleting(id);
        router.delete(applicationUrl(`/admin/insight-reports/${id}`), {preserveScroll: true, onFinish: () => setDeleting(null)});
    }

    return <AdminLayout title="Insights" subtitle="Generate, review and publish career reports." active="/admin/insight-reports" selectedTrendSection="reports">
        <div className="pm-dc-main"><section className="pm-admin-panel pm-dc-table-panel pm-insight-report-list">
            <TrendReportTabs current="published"/>
            {flash?.status && <p role="status" className="pm-admin-notice pm-admin-notice-success">{flash.status}</p>}
            {error && <p role="alert" className="pm-admin-error">{error}</p>}
            <div className="pm-insight-queue-toolbar">
                <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={generating || deleting !== null} onClick={() => void generate()}><FlaskConical size={16}/>{generating ? 'Queuing…' : 'Generate test report'}</button>
            </div>
            <div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table">
                <thead><tr><th>Report</th><th>Topic</th><th>Status</th><th>Listed</th><th>Actions</th></tr></thead>
                <tbody>{reports.data.map(report => <tr key={report.id}>
                    <td data-label="Report"><strong>{report.title}</strong>{report.ai_generated && <small>AI generated</small>}</td>
                    <td data-label="Topic">{report.category}</td>
                    <td data-label="Status">{report.status}</td>
                    <td data-label="Listed">{report.listed ? 'Yes' : 'No'}</td>
                    <td data-label="Actions"><ReportRowActions>
                        <ReportRowAction icon={Pencil} label="Edit report" href={applicationUrl(`/admin/insight-reports/${report.id}/edit`)}/>
                        {report.status === 'published' && <ReportRowAction icon={Eye} label="View report" href={applicationUrl(`/insights/${report.slug}`)}/>}
                        <ReportRowAction icon={Trash2} label={deleting === report.id ? 'Deleting report…' : 'Delete report'} danger disabled={deleting !== null || generating} onClick={() => remove(report.id)}/>
                    </ReportRowActions></td>
                </tr>)}</tbody>
            </table></div>
            {!reports.data.length && <p>No reports yet.</p>}
            <LinkedPagination links={reports.links} label="Admin report pages"/>
        </section></div>
    </AdminLayout>;
}
