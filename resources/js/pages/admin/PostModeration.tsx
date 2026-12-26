import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { useRef, useState, type ReactNode } from 'react';
import { Archive, ArrowLeft, Check, ChevronRight, ClipboardCheck, FileText, Flag, History, MessageCircle, ShieldCheck, Users, X } from 'lucide-react';
import { Head, Link, router } from '@inertiajs/react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { ActionButton } from '@/components/pm/ActionButton';
import { LinkedPagination } from '@/components/pm/Pagination';
import { reportReasons } from '@/components/community/ContentActionMenu';
import { AdminLayout } from '@/layouts/admin/AdminLayout';

type Report = { id: number; comment_id: number | null; title: string | null; author_name: string | null; decision_reason: string | null; removed_at: string | null; has_image: number; post_id: number; post_body: string | null; reporter_name: string | null; reason: string; details: string | null; status: string; created_at: string; reviewed_at: string | null; reviewer_name: string | null };
type Pending = { id: number; body: string; topic: string | null; visibility: string; created_at: string; has_image: boolean; author?: { name: string } | null };
type PendingComment = { id: number; post_id: number; author_name: string; body: string; reason: string | null; has_image: boolean; created_at: string };
type Page<T> = { data: T[]; total: number; from: number | null; to: number | null; current_page: number; last_page: number; first_page_url: string; links: { label: string; url: string | null; active: boolean }[] };
type Queue = 'pending' | 'resolved' | 'posts' | 'comments' | 'archived' | 'members';
type Kind = 'all' | 'post' | 'comment';
type Props = { search: string; members: Page<Member> | null; reportTab: Queue; kind: Kind; perPage: number; pendingComments: Page<PendingComment> | null; reports: Page<Report> | null; pendingPosts: Page<Pending> | null; pendingCounts: Partial<Record<Queue, number>> };
type Decision = 'approve' | 'reject';
type ReviewItem = { id: number; kind: 'post' | 'comment'; title: string; body: string | null; author: string; date: string; image: string | null; context: string; report?: Report; safetyReason?: string | null };

import { MemberAccess, type Member } from '@/components/admin/MemberAccess';

const route = '/admin/post-reports';
const queues = [
    { key: 'pending', label: 'Pending reports', icon: Flag, empty: 'No reports awaiting review.' },
    { key: 'resolved', label: 'Resolved reports', icon: History, empty: 'No resolved reports yet.' },
    { key: 'posts', label: 'Posts awaiting publication', icon: FileText, empty: 'No posts awaiting publication.' },
    { key: 'comments', label: 'Comments awaiting review', icon: MessageCircle, empty: 'No comments awaiting review.' },
    { key: 'archived', label: 'Archived content', icon: Archive, empty: 'No content archived by an administrator.' },
    { key: 'members', label: 'Member access', icon: Users, empty: 'No members found.' },
] as const;

function reasonLabel(reason: string) {
    return reportReasons.find(([value]) => value === reason)?.[1] ?? reason.replaceAll('_', ' ');
}
function dateLabel(date: string) {
    return new Date(date).toLocaleDateString();
}
function statusLabel(status: string) {
    return status === 'kept' ? 'Dismissed' : status === 'deleted' ? 'Archived' : status === 'pending' ? 'Pending review' : status;
}
function reportItem(report: Report): ReviewItem {
    const kind = report.comment_id ? 'comment' : 'post';
    return { id: report.id, kind, title: kind === 'comment' ? report.post_body?.trim() || 'Comment attachment' : report.title?.trim() || report.post_body?.trim() || 'Post attachment', body: report.post_body, author: report.author_name || 'Member', date: report.created_at, image: Number(report.has_image) ? `${route}/${report.id}/media` : null, context: kind === 'comment' ? `Comment on ${report.title || `post #${report.post_id}`}` : `Post #${report.post_id}`, report };
}
function postItem(post: Pending): ReviewItem {
    return { id: post.id, kind: 'post', title: post.body?.trim() || 'Post attachment', body: post.body, author: post.author?.name ?? 'Member', date: post.created_at, image: post.has_image ? `/admin/post-reviews/${post.id}/media` : null, context: [post.topic, post.visibility].filter(Boolean).join(' · ') || `Post #${post.id}` };
}
function commentItem(comment: PendingComment): ReviewItem {
    return { id: comment.id, kind: 'comment', title: comment.body?.trim() || 'Comment attachment', body: comment.body, author: comment.author_name, date: comment.created_at, image: comment.has_image ? `/admin/comment-reviews/${comment.id}/media` : null, context: `Post #${comment.post_id}`, safetyReason: comment.reason };
}

export default function PostModeration({ reports, reportTab: queue, kind, perPage, pendingPosts, pendingComments, members, search, pendingCounts }: Props) {
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [navigating, setNavigating] = useState(false);
    const isReport = queue === 'pending' || queue === 'resolved' || queue === 'archived';
    const pagination = queue === 'posts' ? pendingPosts : queue === 'comments' ? pendingComments : reports;
    const items = queue === 'posts' ? (pendingPosts?.data ?? []).map(postItem) : queue === 'comments' ? (pendingComments?.data ?? []).map(commentItem) : (reports?.data ?? []).map(reportItem);
    const info = queues.find(item => item.key === queue)!;
    const href = (key: Queue, filter: Kind = kind, size: number = perPage) => `${route}?tab=${key}&kind=${filter}&per_page=${size}`;
    const changeFilters = (filter: Kind, size: number) => { setNotice(''); router.get(applicationUrl(href(queue, filter, size)), {}, { preserveScroll: true, onStart: () => setNavigating(true), onFinish: () => setNavigating(false) }); };
    return <AdminLayout title="Community moderation" subtitle="Review reports, publication requests and archived community content." active={route}>
        <Head title="Community moderation" />
        <div className="pm-moderation-workspace">
            <nav className="pm-moderation-tabs" aria-label="Moderation queues">
                {queues.map(({ key, label, icon: Icon }) => {
                    const content = <><Icon size={18} aria-hidden="true"/><span>{label}</span>{Boolean(pendingCounts[key]) && <span className="pm-moderation-count">{pendingCounts[key]}</span>}</>;
                    const className = `pm-moderation-tab${queue === key ? ' is-active' : ''}`;
                    return busy || navigating || queue === key ? <button key={key} type="button" disabled={busy || navigating} className={className} aria-current={queue === key ? 'page' : undefined}>{content}</button> : <Link key={key} href={applicationUrl(href(key, 'all'))} className={className}>{content}</Link>;
                })}
            </nav>
            {notice && <div className="pm-moderation-notice" role="status"><Check size={18} aria-hidden="true"/>{notice}</div>}
            {queue === 'members' && members ? <MemberAccess members={members} search={search} onDone={setNotice}/> : <ReviewQueue key={`${queue}-${kind}-${perPage}-${pagination?.current_page}-${items.map(item => item.id).join(',')}`} queue={queue} label={info.label} empty={info.empty} items={items} busy={busy || navigating} setBusy={setBusy} onDecision={setNotice} pagination={pagination} controls={<div className="pm-moderation-filters">{isReport && <AdminChoice id="moderation-content-type" label="Content type" value={kind} disabled={busy || navigating} options={[{value:"all",label:"All content"},{value:"post",label:"Posts"},{value:"comment",label:"Comments"}]} onChange={value => changeFilters(value as Kind, perPage)}/>}<AdminChoice id="moderation-page-size" label="Rows per page" value={String(perPage)} disabled={busy || navigating} options={[10,20,50].map(size => ({value:String(size),label:String(size)}))} onChange={value => changeFilters(kind, Number(value))}/></div>}/>}
        </div>
    </AdminLayout>;
}

function ReviewQueue({ queue, label, empty, items, busy, setBusy, onDecision, pagination, controls }: { queue: Queue; label: string; empty: string; items: ReviewItem[]; busy: boolean; setBusy: (value: boolean) => void; onDecision: (value: string) => void; pagination: Page<Report> | Page<Pending> | Page<PendingComment> | null; controls: ReactNode }) {
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const listRef = useRef<HTMLElement>(null);
    const detailRef = useRef<HTMLElement>(null);
    const selected = items.find(item => item.id === selectedId);
    const isReport = queue === 'pending' || queue === 'resolved' || queue === 'archived';
    const select = (id: number) => {
        setSelectedId(id);
        // Detail panel stays in the DOM; selection does not make another network request.
        requestAnimationFrame(() => { detailRef.current?.scrollIntoView({ block: 'start' }); detailRef.current?.focus({ preventScroll: true }); });
    };
    return <div className="pm-moderation-table-workspace">
        <section className="pm-admin-panel pm-moderation-list" ref={listRef} aria-label={label}>
            <header className="pm-moderation-panel-heading"><div><h2>{label}</h2><p className="pm-moderation-meta">{pagination?.total ? `Showing ${pagination.from}–${pagination.to} of ${pagination.total}` : '0 results'}</p></div>{controls}</header>
            {items.length ? <div className="pm-moderation-table-wrap"><table className="pm-moderation-table" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Content</th><th scope="col" role="columnheader">Type</th><th scope="col" role="columnheader">Author</th>{isReport && <th scope="col" role="columnheader">{queue === 'archived' ? 'Archived by' : 'Reported by'}</th>}<th scope="col" role="columnheader">Reason</th><th scope="col" role="columnheader">{queue === 'archived' ? 'Archived on' : queue === 'resolved' ? 'Reviewed on' : 'Submitted on'}</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Action</th></tr></thead><tbody role="rowgroup">{items.map(item => {
                const Icon = item.kind === 'comment' ? MessageCircle : FileText;
                const date = queue === 'archived' ? item.report?.removed_at : queue === 'resolved' ? item.report?.reviewed_at : item.date;
                return <tr role="row" key={item.id} className={selectedId === item.id ? 'is-selected' : undefined}>
                    <td role="cell" data-label="Content"><div className="pm-moderation-table-content"><span className="pm-moderation-row-icon"><Icon size={18} aria-hidden="true"/></span><div className="pm-moderation-row-body"><strong className="pm-moderation-row-title">{item.title}</strong><span className="pm-moderation-meta">{queue === 'archived' ? (item.kind === 'comment' ? `Comment #${item.report?.comment_id}` : `Post #${item.report?.post_id}`) : item.report ? `Report #${item.id}` : `#${item.id}`}</span></div></div></td>
                    <td role="cell" data-label="Type"><span className="pm-moderation-tag">{item.kind === 'post' ? 'Post' : 'Comment'}</span></td>
                    <td role="cell" data-label="Author">{item.author}</td>
                    {isReport && <td role="cell" data-label={queue === 'archived' ? 'Archived by' : 'Reported by'}>{queue === 'archived' ? item.report?.reviewer_name || 'Administrator' : item.report?.reporter_name || 'Deleted member'}</td>}
                    <td role="cell" data-label="Reason"><span className="pm-moderation-row-title">{queue === 'archived' ? item.report?.decision_reason || 'No reason recorded' : item.report ? reasonLabel(item.report.reason) : item.safetyReason || 'Publication review'}</span></td>
                    <td role="cell" data-label="Date">{date ? dateLabel(date) : '—'}</td>
                    <td role="cell" data-label="Status"><Status status={item.report?.status ?? 'pending'}/></td>
                    <td role="cell" data-label="Action"><ActionButton type="button" className="pm-button-outline pm-moderation-view" disabled={busy} aria-expanded={selectedId === item.id} onClick={() => select(item.id)}>{queue === 'resolved' || queue === 'archived' ? 'View' : 'Review'}<ChevronRight size={15} aria-hidden="true"/></ActionButton></td>
                </tr>;
            })}</tbody></table></div> : <div className="pm-moderation-empty"><span className="pm-moderation-empty-icon">{queue === 'archived' ? <Archive size={26} aria-hidden="true"/> : queue === 'resolved' ? <History size={26} aria-hidden="true"/> : <ClipboardCheck size={26} aria-hidden="true"/>}</span><strong>{empty}</strong>{pagination && pagination.current_page > pagination.last_page && <Link href={applicationUrl(pagination.first_page_url)}>Return to available results</Link>}</div>}
            {pagination && <div inert={busy}><LinkedPagination links={pagination.links} label={`${label} pages`}/></div>}
        </section>
        <section ref={detailRef} tabIndex={-1} hidden={!selected} className="pm-admin-panel pm-moderation-detail pm-moderation-selected-detail" aria-label="Review details">{selected && <><button type="button" className="pm-moderation-back" disabled={busy} onClick={() => { setSelectedId(null); listRef.current?.scrollIntoView({ block: 'start' }); }}><ArrowLeft size={18} aria-hidden="true"/> Back to list</button><ReviewDetails key={selected.id} item={selected} busy={busy} setBusy={setBusy} onDecision={onDecision}/></>}</section>
    </div>;
}

function Status({ status }: { status: string }) {
    return <span className={`pm-moderation-tag pm-moderation-status is-${status === 'kept' ? 'approved' : status === 'deleted' ? 'rejected' : 'pending'}`}>{statusLabel(status)}</span>;
}

function ReviewDetails({ item, busy, setBusy, onDecision }: { item: ReviewItem; busy: boolean; setBusy: (value: boolean) => void; onDecision: (value: string) => void }) {
    const [reason, setReason] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState<Decision | null>(null);
    const [imageFailed, setImageFailed] = useState(false);
    const { can } = useAdminAccess();
    const report = item.report;
    const canApprove = can('moderation.manage');
    const canReject = can(report ? 'moderation.delete' : 'moderation.manage');
    const resolved = Boolean(report && report.status !== 'pending');
    const reasonValid = !report || reason.trim().length >= 3;
    const approveLabel = report ? 'Dismiss report' : item.kind === 'post' ? 'Publish post' : `Approve ${item.kind}`;
    const decide = (decision: Decision) => {
        if (busy || resolved || !reasonValid || (decision === 'approve' ? !canApprove || Boolean(report?.removed_at) : !canReject)) return;
        setBusy(true); setSaving(decision); setError('');
        const options = { preserveScroll: true, onSuccess: () => { setReason(''); onDecision(report ? (decision === 'approve' ? 'Report dismissed. Content remains published.' : (report.removed_at ? 'Report approved. Content was already removed.' : 'Report approved. Content archived.')) : (decision === 'approve' ? 'Approval recorded.' : 'Rejection recorded.')); }, onError: (errors: Record<string, string>) => setError(Object.values(errors)[0] ?? 'Could not record the decision.'), onFinish: () => { setBusy(false); setSaving(null); } };
        if (report) router.patch(applicationUrl(`${route}/${report.id}`), { decision: decision === 'approve' ? 'dismiss_report' : 'approve_report', decision_reason: reason.trim() }, options);
        else router.post(applicationUrl(`/admin/${item.kind}-reviews/${item.id}`), { decision }, options);
    };
    return <>
        <header className="pm-moderation-panel-heading"><div><h2>{report ? `Reported ${item.kind}` : item.kind === 'post' ? 'Post awaiting publication' : 'Comment awaiting review'}</h2><p className="pm-moderation-meta">{report ? `Report #${report.id}` : `${item.kind === 'post' ? 'Post' : 'Comment'} #${item.id}`}</p></div><Status status={report?.status ?? 'pending'}/></header>
        <div className="pm-moderation-detail-body">
            <section className="pm-moderation-block"><h3>Content preview</h3><div className="pm-moderation-preview"><div><strong>{item.author}</strong><p className="pm-moderation-meta">{item.context}{!report && ` · ${dateLabel(item.date)}`}</p></div>{report && item.kind === 'post' && report.title && report.title !== item.body && <strong>{report.title}</strong>}<p className="pm-moderation-content">{item.body || 'No text attached.'}</p>{item.image && (imageFailed ? <p className="pm-moderation-meta" role="status">Attachment unavailable.</p> : <img src={applicationUrl(item.image)} alt={`${item.kind} attachment for moderation`} onError={() => setImageFailed(true)}/>)}{report?.removed_at && <p className="pm-moderation-meta">This content is no longer available to members.</p>}</div></section>
            {report ? <section className="pm-moderation-block"><h3>Report details</h3><div className="pm-moderation-facts"><div><span>Reason</span><strong>{reasonLabel(report.reason)}</strong></div><div><span>Reported by</span><strong>{report.reporter_name || 'Deleted member'}</strong></div><div><span>Reported on</span><strong>{dateLabel(report.created_at)}</strong></div></div>{report.details && <p className="pm-moderation-content">{report.details}</p>}{!resolved && !report.removed_at && <div className="pm-moderation-info"><ShieldCheck size={18} aria-hidden="true"/><span>Hidden only from reporting members. Approving the report archives the content for everyone; dismissing it keeps the content published.</span></div>}</section> : item.safetyReason && <section className="pm-moderation-block"><h3>Safety review reason</h3><p className="pm-moderation-content">{item.safetyReason}</p></section>}
            {resolved ? <section className="pm-moderation-block"><h3>Moderation decision</h3>{report?.reviewed_at && <p className="pm-moderation-meta">Reviewed by {report.reviewer_name || 'Administrator'} · {dateLabel(report.reviewed_at)}</p>}<p className="pm-moderation-content">{report?.decision_reason || 'No decision reason was recorded in the previous moderation workflow.'}</p></section> : <section className="pm-moderation-block"><h3>Moderation decision</h3>{report && <><label htmlFor="report-decision-reason" className="pm-moderation-label">Reason shared with reporters <span aria-hidden="true">*</span></label><textarea id="report-decision-reason" className="pm-post-report-detail" value={reason} maxLength={1000} onChange={event => { setReason(event.target.value); setError(''); }} placeholder="Explain why the report is approved or dismissed" disabled={busy} aria-required="true" aria-describedby="report-reason-hint"/><div className="pm-moderation-field-hint" id="report-reason-hint"><span>Minimum 3 characters</span><span>{reason.length}/1000</span></div></>}{error && <p role="alert" className="pm-post-action-error">{error}</p>}<div className="pm-moderation-actions">{canApprove && <ActionButton type="button" disabled={busy || !reasonValid || Boolean(report?.removed_at)} onClick={() => decide('approve')}><Check size={18} aria-hidden="true"/>{saving === 'approve' ? 'Saving…' : approveLabel}</ActionButton>}{canReject && <ActionButton type="button" className="pm-button-outline pm-moderation-reject" disabled={busy || !reasonValid} onClick={() => decide('reject')}>{report ? <Archive size={18} aria-hidden="true"/> : <X size={18} aria-hidden="true"/>}{saving === 'reject' ? 'Saving…' : report ? 'Approve report & archive' : `Reject ${item.kind}`}</ActionButton>}{!canApprove && !canReject && <p className="pm-moderation-meta">You have view-only access to this review.</p>}</div></section>}
        </div>
    </>;
}
