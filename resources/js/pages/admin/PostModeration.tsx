import { useState } from 'react';
import { ChevronRight, FileText, MessageCircle } from 'lucide-react';
import { LinkedPagination } from '@/components/pm/Pagination';
import { Head, Link, router } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';

type Report = { id: number; comment_id: number | null; title: string | null; author_name: string | null; decision_reason: string | null; removed_at: string | null; has_image: number; post_id: number; post_body: string; reporter_name: string; reason: string; details: string | null; status: string; created_at: string };
type Pending = { id: number; body: string; topic: string; visibility: string; created_at: string; has_image: boolean; author?: { name: string } };
type PendingComment = { id: number; post_id: number; author_name: string; body: string; reason: string | null; has_image: boolean; created_at: string };
type Props = { reportTab: 'pending' | 'resolved'; pendingComments: PendingComment[]; reports: { data: Report[]; links: { label: string; url: string | null; active: boolean }[] }; pendingPosts: Pending[] };

export default function PostModeration({ reports, reportTab, pendingPosts, pendingComments = [] }: Props) {
    const busy = (postId: number, decision: 'approve' | 'reject') => {
        router.post(`/admin/post-reviews/${postId}`, { decision }, { preserveScroll: true });
    };
    return <AdminLayout title="Community moderation" subtitle="Review reported posts and uncertain community content." active="/admin/post-reports" headingAction={<Link href="/admin/ai/feed-moderation" className="pm-admin-button pm-admin-button-quiet">AI settings</Link>}>
        <Head title="Community moderation" />
        <ReportedContent key={`${reportTab}-${reports.data.map(report => report.id).join(',')}`} reports={reports} tab={reportTab}/>
        <section className="pm-admin-moderation-section"><h2>Posts awaiting publication ({pendingPosts.length})</h2>
            {pendingPosts.length === 0 && <p className="muted">No posts awaiting review.</p>}
            {pendingPosts.map(post => <article key={post.id} className="pm-admin-moderation-card"><div><strong>Anonymous {post.topic} · Author: {post.author?.name ?? "Member"} (admin only)</strong><p>{post.body}</p>{post.has_image && <img src={`/admin/post-reviews/${post.id}/media`} alt="Post attachment for moderation" className="pm-admin-review-image"/>}<small>{post.visibility} · {new Date(post.created_at).toLocaleDateString()}</small></div><div className="pm-admin-moderation-actions"><button type="button" className="pm-button" onClick={() => busy(post.id, 'approve')}>Publish</button><button type="button" className="pm-button pm-button-outline" onClick={() => busy(post.id, 'reject')}>Reject</button></div></article>)}
        </section>
        <section className="pm-admin-moderation-section"><h2>Comments awaiting safety review ({pendingComments.length})</h2>
            {pendingComments.length === 0 && <p className="muted">No comments awaiting review.</p>}
            {pendingComments.map(comment => <article key={comment.id} className="pm-admin-moderation-card">
                <div><strong>{comment.author_name} · Post #{comment.post_id}</strong><p>{comment.body}</p>
                    {comment.has_image && <img src={`/admin/comment-reviews/${comment.id}/media`} alt="Comment attachment for moderation" className="pm-admin-review-image" />}
                    {comment.reason && <p className="muted">Safety review: {comment.reason}</p>}
                    <small>{new Date(comment.created_at).toLocaleDateString()}</small></div>
                <div className="pm-admin-moderation-actions">
                    <button type="button" className="pm-button" onClick={() => router.post(`/admin/comment-reviews/${comment.id}`, { decision: 'approve' }, { preserveScroll: true })}>Approve</button>
                    <button type="button" className="pm-button pm-button-outline" onClick={() => router.post(`/admin/comment-reviews/${comment.id}`, { decision: 'reject' }, { preserveScroll: true })}>Reject</button>
                </div>
            </article>)}
        </section>
    </AdminLayout>;
}

function ReportedContent({ reports, tab }: { reports: Props['reports']; tab: Props['reportTab'] }) {
    const [selectedId, setSelectedId] = useState<number | null>(reports.data[0]?.id ?? null);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const selected = reports.data.find(report => report.id === selectedId);
    const kind = selected?.comment_id ? 'comment' : 'post';
    const decide = (decision: 'keep' | 'delete') => {
        if (!selected || busy || reason.trim().length < 3) return;
        setBusy(true); setError('');
        router.patch(`/admin/post-reports/${selected.id}`, { decision, decision_reason: reason.trim() }, {
            preserveScroll: true, onSuccess: () => setReason(''), onError: errors => setError(Object.values(errors)[0] ?? 'Could not record the decision.'), onFinish: () => setBusy(false),
        });
    };
    return <section className="pm-reported-content" aria-label="Reported content">
        <div className="pm-reported-list"><h2>Reported content</h2><nav className="pm-feed-scope-tabs" aria-label="Report status"><Link href="/admin/post-reports?tab=pending" className={`pm-feed-scope-tab ${tab === 'pending' ? 'active' : ''}`}>Pending review</Link><Link href="/admin/post-reports?tab=resolved" className={`pm-feed-scope-tab ${tab === 'resolved' ? 'active' : ''}`}>Resolved</Link></nav>
            <div className="pm-admin-panel pm-reported-rows">{reports.data.length ? reports.data.map(report => <button key={report.id} type="button" disabled={busy} className={`pm-reported-row${selectedId === report.id ? ' is-selected' : ''}`} aria-pressed={selectedId === report.id} onClick={() => { setSelectedId(report.id); setReason(''); setError(''); }}>{report.comment_id ? <MessageCircle size={20}/> : <FileText size={20}/>}<strong>{report.comment_id ? `Comment on ${report.title || `post #${report.post_id}`}` : report.title || report.post_body.slice(0, 80) || 'Post attachment'}</strong><span className="pm-report-kind">{report.comment_id ? 'Comment' : 'Post'}</span><span className="pm-report-reason">{report.reason.replaceAll('_', ' ')}</span><ChevronRight size={18}/></button>) : <p className="pm-reported-empty">{tab === 'pending' ? 'No reports awaiting review.' : 'No resolved reports yet.'}</p>}</div>
            <LinkedPagination links={reports.links} label="Report pages"/>
        </div>
        {selected && <article className="pm-admin-panel pm-reported-detail"><h2>{selected.comment_id ? 'Reported comment' : selected.title || 'Reported post'}</h2><p className="muted">{kind === 'post' ? 'Post' : 'Comment'} · Report #{selected.id}</p><hr/><h3>{kind === 'post' ? 'Post preview' : 'Comment preview'}</h3><div className="pm-reported-preview"><strong>{selected.author_name || 'Member'}</strong><p>{selected.post_body || 'No text attached.'}</p>{Boolean(Number(selected.has_image)) && <img key={selected.id} src={`/admin/post-reports/${selected.id}/media`} className="pm-admin-review-image" alt="Reported attachment" onError={event => { event.currentTarget.hidden = true; }}/>}{selected.removed_at && <small>Content has already been removed.</small>}</div><hr/><h3>Moderation report reason</h3><span className="pm-report-reason">{selected.reason.replaceAll('_', ' ')}</span>{selected.details && <p>{selected.details}</p>}<small className="muted">Reported by {selected.reporter_name} · {new Date(selected.created_at).toLocaleDateString()}</small>
            {selected.status === 'pending' ? <><label htmlFor="report-decision-reason" className="pm-post-report-detail-label">Reason shared with reporters</label><textarea id="report-decision-reason" className="pm-post-report-detail" value={reason} maxLength={1000} onChange={event => setReason(event.target.value)} placeholder="Explain the moderation decision" disabled={busy}/>{error && <p role="alert" className="pm-post-action-error">{error}</p>}<div className="pm-reported-actions"><button type="button" className="pm-button pm-button-outline" disabled={busy || reason.trim().length < 3 || Boolean(selected.removed_at)} onClick={() => decide('keep')}>Keep {kind}</button><button type="button" className="pm-button pm-content-delete-button" disabled={busy || reason.trim().length < 3} onClick={() => decide('delete')}>{busy ? 'Saving…' : `Delete ${kind}`}</button></div></> : <><h3>Decision: {selected.status}</h3><p>{selected.decision_reason || 'No decision reason was recorded in the previous moderation workflow.'}</p></>}
        </article>}
    </section>;
}
