import { Link, router } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { LinkedPagination } from '@/components/pm/Pagination';
import { applicationUrl } from '@/lib/application-url';
import type { PageResult } from '@/types/public-content';
import { useState } from 'react';
import { InsightsShell } from '@/components/admin/insights/InsightsShell';
type Report={id:number;reason:string;status:string;body:string;title:string;slug:string;reporter:string;created_at:string};
export default function InsightCommentReports({reports}:{reports:PageResult<Report>}){
    const [busy,setBusy]=useState(false);
    return <AdminLayout title="Insight comment reports" active="/admin/insight-reports" selectedTrendSection="comment-reports" insightsMode><InsightsShell active="comment-reports" title="Reported comments" subtitle="Review reader reports using the existing moderation workflow."><section className="pm-insights-card"><Link className="pm-admin-button" href={applicationUrl('/admin/insight-reports')}>Back to Articles</Link><div className="pm-insights-table-wrap"><table className="pm-insights-table"><thead><tr><th>Article / comment</th><th>Reporter / reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>{reports.data.map(r=><tr key={r.id}><td><Link href={applicationUrl(`/insights/${r.slug}`)}>{r.title}</Link><p>{r.body}</p></td><td>{r.reporter}<p>{r.reason}</p></td><td>{r.status}</td><td>{r.status==='pending'&&(['approved','rejected'] as const).map(decision=><button key={decision} type="button" className="pm-admin-button" disabled={busy} onClick={()=>{if(!window.confirm(decision==='approved'?'Hide this comment and its replies?':'Reject this report?'))return;setBusy(true);router.patch(applicationUrl(`/admin/insight-reports/comment-reports/${r.id}`),{decision},{preserveScroll:true,onFinish:()=>setBusy(false)});}}>{decision==='approved'?'Approve':'Reject'}</button>)}</td></tr>)}</tbody></table></div>{!reports.data.length&&<p>No comment reports.</p>}<LinkedPagination links={reports.links} label="Comment report pages"/></section></InsightsShell></AdminLayout>;
}
