import type { ProfileRewardData } from '@/types/reward';

export type DashboardPlan = string;
export type MemberFeatureAccess = { examSimulator: boolean; pmp: boolean; resume: boolean; resumeAi?: boolean; interview?: boolean; events?: boolean; achievements?: boolean; activity?: boolean; insights?: boolean; resumeMinimum: string; examSample?: boolean; examBrowse?: boolean; courseBrowse?: boolean; courseTiers?: ('free' | 'plus' | 'pro')[]; learningProgress?: boolean; certificate?: boolean; daily?: boolean; profile?: boolean; community?: boolean; trends?: boolean; account?: boolean; help?: boolean; interviewResults?: boolean };
export type DashboardTab = 'all' | 'following' | 'mine' | 'saved' | 'hidden' | 'private';
export type FeedFilterValues = { topic: string; tag: string; sort: string; search: string };
export type DashboardPost = {
    tags?: string[] | null; aiGenerated?: boolean; viewerFollows?: boolean; commentsClosed?: boolean;
    id: number; title: string | null; body: string; image_path?: string | null; topic: string;
    is_anonymous?: boolean; visibility?: string; author: string; authorId?: number | null; authorHasPublicProfile?: boolean; authorProfileUrl?: string | null; authorRole: string | null; authorAvatar?: string | null; publishedAt: string | null;
    comments: number; reactions: number; reactionBreakdown?: import('@/components/community/PostReactions').ReactionCounts;
    engagementVersion?: number | null;
    saved: boolean; hidden?: boolean; isOwner?: boolean; isMuted?: boolean; pollOptions?: { id: number; label: string; votes_count: number }[]; viewerVote?: number | null; reaction: import('@/components/home/HomeEngagement').ReactionType | null;
};
export type DashboardData = {
    plan: DashboardPlan; planName?: string; isDemo: boolean; isPreview: boolean;
    member: { id: number; name: string; role: string | null; avatar_path?: string | null; completion: number };
    reward: ProfileRewardData | null;
    planUsage: { plan: string; examAccess: boolean; creditsRemaining: number };
    scenario: { id: number; slug: string; title: string; summary: string } | null;
    learning: { time: string; scenarios: number; level: number; lessonProgress: string };
    overview: {
        badges: import('@/components/achievements/types').AchievementBadge[];
        badgeCount: number;
        insights: { last30: number; thisWeek: number };
        contribution: { posts: number; replies: number; responses: number };
    };
    postChecks: import('@/components/community/PostCheckCard').PostCheckFeedData;
    posts: DashboardPost[]; feedTab: DashboardTab;
    feedScopeCounts: import('@/components/community/FeedScopeTabs').FeedScopeCounts;
    feedFilters?: FeedFilterValues;
    feedPage: { next_cursor: string | null; previous_cursor?: string | null; has_more: boolean };
    virtualFeedEnabled: boolean;
    boundedFeedEnabled?: boolean;
    featureAccess?: MemberFeatureAccess;
};

/** Minimal authenticated chrome props for feature pages. */
export type DashboardShellData = Pick<DashboardData, "plan" | "planName" | "isDemo" | "member"> & { featureAccess?: MemberFeatureAccess };

export type DashboardFeedData = Pick<DashboardData, 'posts' | 'feedPage' | 'feedTab' | 'feedFilters'>;
export type DashboardStatistics = Pick<DashboardData, 'learning' | 'overview'>;
export type DashboardIdentity = Omit<DashboardData, keyof DashboardFeedData | keyof DashboardStatistics | 'planUsage' | 'postChecks' | 'feedScopeCounts'>;
export type DashboardFeedProps = DashboardIdentity & DashboardFeedData & Pick<DashboardData, 'postChecks' | 'feedScopeCounts'>;
