import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Head, router } from '@inertiajs/react';
import { needsProfileCompletionRefresh, rememberProfileCompletion } from '@/components/dashboard/profileCompletionSnapshot';
import { useEffect, useRef, useState } from 'react';
import { DashboardComposer } from '@/components/dashboard/DashboardComposer';
import type { PostDraft } from '@/components/community/PostComposerDialog';
import { DashboardFeed } from '@/components/dashboard/DashboardFeed';
import { MemberHomeOverview } from '@/components/dashboard/MemberHomeOverview';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import type { DashboardData, DashboardIdentity, DashboardFeedData, DashboardStatistics, DashboardFeedProps } from '@/types/dashboard';

export default function Dashboard({ dashboard, feed, postChecks, feedScopeCounts, statistics, planUsage, flashStatus, growthFormats, growthTopics, drafts }: {
    drafts?: PostDraft[];
    growthFormats?: string[];
    growthTopics?: string[];
    dashboard: DashboardIdentity & Partial<DashboardData>;
    feed?: DashboardFeedData;
    postChecks?: DashboardData['postChecks'];
    feedScopeCounts?: DashboardData['feedScopeCounts'];
    statistics?: DashboardStatistics | null;
    planUsage?: DashboardData['planUsage'] | null;
    flashStatus?: string | null;
}) {
    const { available } = usePageVisibility();
    // The legacy full payload remains supported while the release switch is off.
    const feedData = { ...dashboard, ...feed, postChecks: postChecks ?? dashboard.postChecks!,
        feedScopeCounts: feedScopeCounts ?? dashboard.feedScopeCounts! } as DashboardFeedProps;
    const summary = statistics ?? (dashboard.learning && dashboard.overview ? { learning: dashboard.learning, overview: dashboard.overview } : undefined);
    const completionRefreshAttempted = useRef(false);
    const [identityRefreshed, setIdentityRefreshed] = useState(false);

    const { id: memberId, completion } = dashboard.member;
    const rewardStatus = dashboard.reward?.status ?? null;
    const staleIdentity = !identityRefreshed && needsProfileCompletionRefresh(memberId, completion, rewardStatus);
    useEffect(() => {
        if (!staleIdentity) {
            rememberProfileCompletion(memberId, completion, rewardStatus);
            return;
        }
        if (completionRefreshAttempted.current) return;
        completionRefreshAttempted.current = true;
        router.reload({
            only: ['dashboard'],
            onSuccess: page => {
                const identity = page.props.dashboard as DashboardIdentity | undefined;
                if (identity?.member.id === memberId) {
                    rememberProfileCompletion(memberId, identity.member.completion, identity.reward?.status ?? null);
                    setIdentityRefreshed(true);
                }
            },
        });
    }, [memberId, completion, rewardStatus, staleIdentity]);

    return <MemberDashboardLayout dashboard={dashboard} variant="member-home"><Head title="Home" />
        <div className="pm-dash-columns"><div className="pm-dash-center">
            <h1 className="sr-only">Member dashboard</h1>
            {flashStatus && <p role="status" className="pm-dashboard-flash">{flashStatus}</p>}
            {available('/community') && <><DashboardComposer name={dashboard.member.name} plan={dashboard.isPreview ? 'free' : dashboard.plan} demo={dashboard.isDemo} blockedUntil={feedData.postChecks.blocked_until} formats={growthFormats} topics={growthTopics} drafts={drafts} />
            <DashboardFeed dashboard={feedData} progressive={Boolean(feed)} formats={growthFormats} topics={growthTopics} /></>}
            {!available('/community') && <section className="pm-dash-card p-4"><h2>Welcome back, {dashboard.member.name}</h2><p>Manage your learning and profile using the available navigation.</p></section>}
        </div><aside className="pm-dash-right" aria-label="Member overview">
            <MemberHomeOverview dashboard={staleIdentity ? { ...dashboard, reward: null } : dashboard} statistics={summary} planUsage={planUsage ?? dashboard.planUsage}/>
        </aside></div>
    </MemberDashboardLayout>;
}
