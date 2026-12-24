import { applicationUrl } from '@/lib/application-url';
import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { ActivityRow, type ActivityPage } from '@/components/activity/ActivityLogParts';
import { AdminLayout } from '@/layouts/admin/AdminLayout';

type AuditEvent = { id: number; event: 'history_cleared' | 'post_deleted' | 'comment_deleted' | 'challenge_answer_deleted' | 'course_deleted' | 'member_suspended' | 'member_restored' | 'member_restricted' | 'restriction_lifted'; actor_id: number; member_id: number; subject_id: number | null; actor_name: string | null; member_name: string | null; occurred_at: string };
type Props = { events: { data: AuditEvent[]; prev_page_url: string | null; next_page_url: string | null }; memberId: number | null; memberName: string | null; activity: ActivityPage | null };
const labels = { history_cleared: 'Activity history cleared', post_deleted: 'Post deleted', comment_deleted: 'Comment deleted', challenge_answer_deleted: 'Challenge answer deleted', course_deleted: 'Course deleted', member_suspended: 'Member suspended', member_restored: 'Member restored', member_restricted: 'Posting restricted', restriction_lifted: 'Restriction lifted' };
const path = '/admin/audit-log';

export default function ActivityAuditLog({ events, memberId, memberName, activity }: Props) {
    const [member, setMember] = useState(memberId?.toString() ?? '');
    return <AdminLayout title="Audit Log" active={path} subtitle="Review member activity and retained history-clear and content-deletion records.">
        <section className="pm-admin-panel pm-activity-audit-panel">
            <form className="pm-activity-audit-filter" onSubmit={event => { event.preventDefault(); router.get(applicationUrl(path), member ? { member } : {}, { preserveState: false }); }}>
                <div className="pm-admin-field"><label htmlFor="audit-member">Member ID</label><input id="audit-member" type="number" min={1} step={1} value={member} onChange={event => setMember(event.target.value)} placeholder="Enter member ID"/></div>
                <button className="pm-admin-button pm-admin-button-primary" type="submit">View activity</button>
                {memberId && <Link className="pm-admin-button" href={applicationUrl(path)}>All events</Link>}
            </form>
            <h2>Audit events</h2>
            {events.data.length ? <div className="pm-activity-audit-list">{events.data.map(event => <article className="pm-activity-audit-event" key={event.id}>
                <div><strong>{labels[event.event]}</strong><p className="pm-activity-audit-meta">Actor: {event.actor_name ?? 'Unavailable account'} (#{event.actor_id}) · Member: <Link href={applicationUrl(`${path}?member=${event.member_id}`)}>{event.member_name ?? 'Unavailable account'} (#{event.member_id})</Link>{event.subject_id !== null && ` · Content #${event.subject_id}`}</p></div>
                <time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString()}</time>
            </article>)}</div> : <p className="pm-admin-guidance">No audit events found.</p>}
            {(events.prev_page_url || events.next_page_url) && <nav className="pm-activity-audit-pagination" aria-label="Audit event pages">{events.prev_page_url && <Link className="pm-admin-button" href={applicationUrl(events.prev_page_url)}>Previous</Link>}{events.next_page_url && <Link className="pm-admin-button" href={applicationUrl(events.next_page_url)}>Next</Link>}</nav>}
        </section>
        {memberId !== null && activity && <section className="pm-admin-panel pm-activity-audit-panel">
            <h2>Original activity — {memberName ?? `Member #${memberId}`}</h2>
            <p className="pm-admin-guidance">Includes activity hidden by Clear history and retained soft-deleted community content. This view is read-only.</p>
            {activity.items.length ? <div className="pm-activity-list">{activity.items.map(entry => <ActivityRow entry={entry} readOnly key={entry.id}/>)}</div> : <p className="pm-admin-guidance">No retained activity found for this member.</p>}
            <nav className="pm-activity-audit-pagination" aria-label="Original activity pages"><Link className="pm-admin-button" href={applicationUrl(`${path}?member=${memberId}`)}>First page</Link>{activity.nextCursor && <Link className="pm-admin-button" href={applicationUrl(`${path}?member=${memberId}&activity_cursor=${encodeURIComponent(activity.nextCursor)}`)}>Older activity</Link>}</nav>
        </section>}
    </AdminLayout>;
}
