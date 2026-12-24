import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import type { ReactNode } from 'react';
import { Link, router } from '@inertiajs/react';
import { ArrowRight, Check, ClipboardList, Crown, Eye, LockKeyhole, Wallet } from 'lucide-react';
import { ProfileCompletionReward } from '@/components/rewards/ProfileCompletionReward';
import { DashboardAvatar } from '@/components/dashboard/DashboardAvatar';
import type { DashboardData, DashboardIdentity, DashboardStatistics } from '@/types/dashboard';

import { MemberAccessLink } from './MemberAccessLink';
import type { MemberFeatureAccess } from '@/types/dashboard';
import { BadgeMedal } from '@/components/achievements/AchievementCards';

/** Compact summary cards share the member overview typography, border and link styles. */
function OverviewSummaryCard({ title, icon, status, children, href, action, access }: {
    title: string; icon: ReactNode; status?: ReactNode; children: ReactNode; href: string; action: string; access?: MemberFeatureAccess;
}) {
    const { available } = usePageVisibility();
    if (!available(href)) return null;
    return <section className="pm-dash-card pm-member-overview-card pm-member-overview-summary">
        <div className="pm-member-overview-summary-heading">
            <h2><span className="pm-member-overview-summary-icon">{icon}</span>{title}</h2>
            {status}
        </div>
        {children}
        <MemberAccessLink href={href} label={title} access={access} sample={href === '/exams/pmp/enter'} className="pm-member-overview-link">{action} <ArrowRight size={17} aria-hidden="true" /></MemberAccessLink>
    </section>;
}

/** One compact, data-backed sidebar for the logged-in homepage. */
export function MemberHomeOverview({ dashboard, statistics, planUsage }: { dashboard: DashboardIdentity;
    statistics?: DashboardStatistics; planUsage?: DashboardData['planUsage'] }) {
    const { available } = usePageVisibility();
    const { member } = dashboard;
    const { learning, overview } = statistics ?? {};
    const planLabel = planUsage ? { free: 'Free plan', plus: 'Plus plan', pro: 'Pro plan' }[planUsage.plan] : '';
    const memberType = dashboard.plan === 'premium' ? 'Plus member' : dashboard.plan === 'pro' ? 'Pro member' : 'Free member';

    return <>
        <section className="pm-dash-card pm-member-overview-card pm-member-home-profile">
            <h2>My profile</h2>
            <div className="pm-member-home-identity">
                <DashboardAvatar name={member.name} size={48} src={member.avatar_path} />
                <div><strong>{member.name}</strong><span>{dashboard.plan !== 'free' && <Crown size={15} fill="currentColor" aria-hidden="true" />}{memberType}</span></div>
            </div>
            <div className="pm-member-overview-completion-label"><span>Profile completion</span><strong>{member.completion}%{member.completion === 100 && <Check size={13} aria-label="Complete" />}</strong></div>
            <div className="pm-member-overview-progress" role="progressbar" aria-label="Profile completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={member.completion}><span style={{ width: `${Math.min(100, Math.max(0, member.completion))}%` }} /></div>
            <div className="pm-member-overview-profile-links">
                <Link href={applicationUrl("/settings/profile")}><Eye size={17} aria-hidden="true" />View profile</Link>
                <Link href={applicationUrl("/settings/profile?tab=privacy")}><LockKeyhole size={16} aria-hidden="true" />Manage privacy</Link>
            </div>
        </section>

        <ProfileCompletionReward reward={dashboard.reward} />

        {available('/dashboard/features/achievements') && (overview ? <section className="pm-dash-card pm-member-overview-card pm-member-home-badges">
            <div className="pm-member-overview-heading"><h2>Earned badges</h2><MemberAccessLink href="/dashboard/features/achievements" label="Achievements" access={dashboard.featureAccess} className="pm-member-overview-heading-link">View all <ArrowRight size={17} aria-hidden="true" /></MemberAccessLink></div>
            {overview.badges.length > 0 ? <div className="pm-member-overview-badges">
                {overview.badges.map(badge => <div className="pm-member-overview-badge pm-ach-home-badge" key={badge.id}><BadgeMedal badge={badge}/><span>{badge.name}</span></div>)}
            </div> : <p className="pm-member-overview-empty">No activity badges earned yet.</p>}
        </section>

        : <SummaryPending title="Earned badges" prop="statistics" />)}

        {planUsage ? <><OverviewSummaryCard title="Plan & usage" icon={<Wallet aria-hidden="true" />}
            status={<span className="pm-member-overview-summary-pill">{planLabel}</span>}
            href="/membership?view=usage" action="View usage">
            <p className="pm-member-overview-summary-copy">{`${planUsage.creditsRemaining.toLocaleString('en-US')} AI credits remaining`}</p>
        </OverviewSummaryCard>

        <OverviewSummaryCard title="Practice & results" icon={<ClipboardList aria-hidden="true" />}
            href="/exams/pmp/enter" action="View exam simulator" access={dashboard.featureAccess}>
            <div className="pm-member-overview-summary-row">
                <span className="pm-member-overview-summary-copy">PMP Exam Simulator</span>
                <span className="pm-member-overview-summary-pill">
                    {planUsage.examAccess ? <Check aria-hidden="true" /> : <LockKeyhole aria-hidden="true" />}
                    {planUsage.examAccess ? 'Included' : 'Premium access'}
                </span>
            </div>
        </OverviewSummaryCard>

        </> : <><SummaryPending title="Plan & usage" prop="planUsage"/>{available('/exams/pmp/enter') && <SummaryPending title="Practice & results" prop="planUsage"/>}</>}

        {overview && learning ? <>{available('/dashboard/features/insights') && <section className="pm-dash-card pm-member-overview-card pm-member-home-insights">
            <h2>Profile insights</h2>
            <div className="pm-member-overview-metrics is-two">
                <div><strong>{overview.insights.last30}</strong><span>Views in 30 days</span></div>
                <div><strong>{overview.insights.thisWeek}</strong><span>Views this week</span></div>
            </div>
            <MemberAccessLink href="/dashboard/features/insights" label="Profile insights" access={dashboard.featureAccess} className="pm-member-overview-link">View insights <ArrowRight size={17} aria-hidden="true" /></MemberAccessLink>
        </section>}

        {available('/dashboard/learning/my-learning') && <section className="pm-dash-card pm-member-overview-card pm-member-home-learning">
            <h2>Your learning</h2>
            <div className="pm-member-overview-rows">
                <div><span>Learning time</span><strong>{learning.time}</strong></div>
                <div><span>Scenarios completed</span><strong>{learning.scenarios}</strong></div>
                <div><span>Learning level</span><strong>Level {learning.level}</strong></div>
            </div>
            <MemberAccessLink href="/dashboard/learning/my-learning" label="My learning" access={dashboard.featureAccess} className="pm-member-overview-link">Continue learning <ArrowRight size={17} aria-hidden="true" /></MemberAccessLink>
        </section>}

        {available('/community') && <section className="pm-dash-card pm-member-overview-card pm-member-home-contribution">
            <h2>Community contribution</h2>
            <div className="pm-member-overview-metrics is-three">
                <div><strong>{overview.contribution.posts}</strong><span>Posts</span></div>
                <div><strong>{overview.contribution.replies}</strong><span>Replies</span></div>
                <div><strong>{overview.contribution.responses}</strong><span>Responses</span></div>
            </div>
            <Link href={applicationUrl("/activity-log")} className="pm-member-overview-link">View activity <ArrowRight size={17} aria-hidden="true" /></Link>
        </section>}
        </> : <>{[['Profile insights', '/dashboard/features/insights'], ['Your learning', '/dashboard/learning/my-learning'], ['Community contribution', '/community']].filter(([, href]) => available(href)).map(([title]) => <SummaryPending key={title} title={title} prop="statistics"/>)}</>}
    </>;
}

function SummaryPending({ title, prop }: { title: string; prop: 'statistics' | 'planUsage' }) {
    return <section className="pm-dash-card pm-member-overview-card" aria-label={title} style={{ minHeight: 104 }}>
        <h2>{title}</h2><p className="pm-member-overview-empty">Summary not loaded yet.</p>
        <button type="button" className="pm-member-overview-link" onClick={() => router.reload({ only: [prop] })}>Retry summary</button>
    </section>;
}
