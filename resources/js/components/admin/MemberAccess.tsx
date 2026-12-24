import { router } from '@inertiajs/react';
import { useState } from 'react';
import { ActionButton } from '@/components/pm/ActionButton';
import { LinkedPagination } from '@/components/pm/Pagination';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';

export type Member = { id: number; name: string; email: string; status: string; restricted_until: string | null };
type Props = { members: { data: Member[]; total: number; links: { label: string; url: string | null; active: boolean }[] }; search: string; onDone: (message: string) => void };

export function MemberAccess({ members, search, onDone }: Props) {
    const [term, setTerm] = useState(search);
    const [busy, setBusy] = useState(false);
    const { can } = useAdminAccess();
    const act = (member: Member, action: 'suspend' | 'restore' | 'restrict' | 'unrestrict', question: string, done: string) => {
        if (busy || !window.confirm(question)) return;
        router.patch(applicationUrl(`/admin/member-access/${member.id}`), { action, days: 7 }, {
            preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false), onSuccess: () => onDone(done),
        });
    };
    return <section className="pm-admin-panel pm-member-access" aria-label="Member access">
        <header className="pm-moderation-panel-heading"><div><h2>Member access</h2><p className="pm-moderation-meta">Restrict pauses posting and commenting for 7 days. Suspend also blocks sign-in until you restore the account.</p></div></header>
        <form className="pm-member-access-search" onSubmit={event => { event.preventDefault(); router.get(applicationUrl('/admin/post-reports'), { tab: 'members', search: term.trim() }, { preserveState: true }); }}>
            <input type="search" value={term} maxLength={80} onChange={event => setTerm(event.target.value)} placeholder="Search by name or email" aria-label="Search members"/>
            <button type="submit" className="pm-button pm-button-sm">Search</button>
        </form>
        {members.data.length ? <ul className="pm-member-access-list">{members.data.map(member => <li key={member.id}>
            <div><strong>{member.name}</strong><span>{member.email}</span></div>
            <span className={`pm-moderation-tag pm-moderation-status is-${member.status !== 'active' ? 'rejected' : member.restricted_until ? 'pending' : 'approved'}`}>{member.status !== 'active' ? member.status : member.restricted_until ? `Restricted until ${new Date(member.restricted_until).toLocaleDateString()}` : 'Active'}</span>
            <div className="pm-member-access-actions">
                {can('moderation.manage') && member.status === 'active' && (member.restricted_until
                    ? <ActionButton type="button" className="pm-button-outline" disabled={busy} onClick={() => act(member, 'unrestrict', `Let ${member.name} post again?`, `${member.name} can post again.`)}>Lift restriction</ActionButton>
                    : <ActionButton type="button" className="pm-button-outline" disabled={busy} onClick={() => act(member, 'restrict', `Pause posting and commenting for ${member.name} for 7 days?`, `${member.name} is restricted for 7 days.`)}>Restrict 7 days</ActionButton>)}
                {can('moderation.delete') && (member.status === 'suspended'
                    ? <ActionButton type="button" className="pm-button-outline" disabled={busy} onClick={() => act(member, 'restore', `Restore ${member.name}'s account?`, `${member.name} is restored.`)}>Restore</ActionButton>
                    : member.status === 'active' && <ActionButton type="button" className="pm-button-outline pm-member-suspend" disabled={busy} onClick={() => act(member, 'suspend', `Suspend ${member.name}? They are signed out and cannot sign in until restored.`, `${member.name} is suspended.`)}>Suspend</ActionButton>)}
            </div>
        </li>)}</ul> : <p className="pm-moderation-meta">No members found.</p>}
        <LinkedPagination links={members.links} label="Member pages"/>
    </section>;
}
