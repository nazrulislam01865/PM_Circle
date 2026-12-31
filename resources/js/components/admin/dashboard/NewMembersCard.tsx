import { applicationUrl } from '@/lib/application-url';
import type { NewMember, NewMemberOnboarding } from '@/types/admin-dashboard';
import { Link } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { DashboardCard } from './DashboardCard';

const membersHref = '/admin/membership-validity?view=members';
const stages: Record<NewMember['stage'], { label: string; tone: string }> = {
    completed: { label: 'Completed', tone: 'is-success' },
    plan: { label: 'Choosing a plan', tone: 'is-info' },
    profile: { label: 'Filling in profile', tone: '' },
};
// A fixed time zone, so the server and the browser print the same date.
const joined = (date: string) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Who signed up in the period and who has not finished signing up. */
export function NewMembersCard({ onboarding, days }: { onboarding: NewMemberOnboarding; days: number }) {
    const totals = [
        { label: 'Signed up', value: onboarding.joined },
        { label: 'Completed', value: onboarding.completed },
        { label: 'Not finished', value: onboarding.unfinished },
    ];
    return (
        <DashboardCard title="New member onboarding" subtitle={`People who signed up in the last ${days} days`} className="pm-admin-overview-onboarding"
            action={<Link href={applicationUrl(membersHref)} className="pm-admin-overview-text-link">All members <ArrowRight size={15} /></Link>}>
            <dl className="pm-admin-overview-onboarding-totals">
                {totals.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value.toLocaleString('en-US')}</dd></div>)}
            </dl>
            {onboarding.members.length ? (
                <ul className="pm-admin-overview-onboarding-list">
                    {onboarding.members.map((member) => (
                        <li key={member.id}>
                            <Link href={applicationUrl(`${membersHref}&member_id=${member.id}`)} className="pm-admin-overview-event">
                                <span className="pm-admin-overview-event-detail">
                                    <strong>{member.name}</strong>
                                    <small>{[member.profession, member.company].filter(Boolean).join(' · ') || 'No work details yet'}</small>
                                </span>
                                <time dateTime={member.joinedAt}>{joined(member.joinedAt)}</time>
                                <em className={`pm-admin-overview-status ${stages[member.stage].tone}`}>{stages[member.stage].label}</em>
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : <p className="pm-admin-overview-empty">No one signed up in this period.</p>}
        </DashboardCard>
    );
}
