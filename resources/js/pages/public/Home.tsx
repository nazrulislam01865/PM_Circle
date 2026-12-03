import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import { HomeHero, HomeQuickLinks } from '@/components/home/v2/HomeHero';
import { HomeCertification, HomeCourses } from '@/components/home/v2/HomeLearning';
import { HomeCommunity } from '@/components/home/v2/HomeCommunity';
import { HomeAiPractice, HomeResume } from '@/components/home/v2/HomeAiResume';
import { HomeTrends } from '@/components/home/v2/HomeTrends';
import { HomeEvents, HomeJoin } from '@/components/home/v2/HomeEvents';
import type { HomePost } from '@/components/home/HomePostPreview';
import type { HomeMember } from '@/types/home';
import type { HomepagePresentation } from '@/types/homepage-presentation';
import type { DemoCourseData } from '@/types/learning';
import type { EventPreview } from '@/components/events/eventTypes';
import type { RewardPromotionData } from '@/types/reward';

type Props = {
    content: HomepagePresentation; isDemo?: boolean; rewardPromotion: RewardPromotionData | null;
    posts: HomePost[]; members: HomeMember[];
    courses?: DemoCourseData[]; courseCardButton?: string | null; events?: EventPreview[];
};

type User = { onboarding_step: number; email_verified_at: string | null; is_admin?: boolean };

/** Homepage V2 only. Admin sections, public data, auth checks and shared footer remain centralized. */
export default function Home({ content, posts, members, rewardPromotion, courses = [], courseCardButton, events = [], isDemo = false }: Props) {
    const { auth, emailVerificationRequired } = usePage<{ auth: { user: User | null }; emailVerificationRequired?: boolean }>().props;
    const [joinAction, setJoinAction] = useState<string | null>(null);
    const user = auth?.user;
    const canInteract = Boolean(user && !user.is_admin && user.onboarding_step >= 3 && (!emailVerificationRequired || user.email_verified_at));
    const { available } = usePageVisibility();
    const destinations: Partial<Record<keyof HomepagePresentation, string>> = { courses: '/learning', community: '/community', members: '/members', resume: '/ai-resume-assistant', trends: '/pm-trends', events: '/events', certification: '/simulators', ai_features: '/explore-ai' };
    const visible = (section: keyof HomepagePresentation) => content[section].enabled && (!destinations[section] || available(destinations[section]!));
    const showCommunity = ['community', 'members', 'skills'].some(section => visible(section as keyof HomepagePresentation));

    return <PublicLayout siteLayout homePrototype homeOfferLabel={rewardPromotion?.discountLabel}>
        <Head title="Learn, practise and connect | PMwaypoint"/>
        <div className="pm-home-v2">
            {visible('hero') && <HomeHero hero={content.hero}/>}
            {visible('quick_links') && <HomeQuickLinks content={content.quick_links}/>}
            {visible('certification') && <HomeCertification content={content.certification} promotion={rewardPromotion}/>}
            {visible('courses') && <HomeCourses courses={courses} content={content.courses} buttonLabel={courseCardButton ?? 'View details'} isDemo={isDemo}/>}
            {showCommunity && <HomeCommunity posts={posts} members={members} content={content}
                canInteract={canInteract} onJoin={setJoinAction} isDemo={isDemo}
                visibility={{ community: visible('community'), members: visible('members'), skills: visible('skills') }}/>}
            {visible('ai_features') && <HomeAiPractice content={content.ai_features}/>}
            {visible('resume') && <HomeResume content={content.resume}/>}
            {visible('trends') && <HomeTrends content={content.trends}/>}
            {visible('events') && <HomeEvents content={content.events} events={events}/>}
            {visible('join') && <HomeJoin content={content.join}/>}
            <JoinCommunityDialog action={joinAction} onClose={() => setJoinAction(null)} hasAccount={Boolean(user && !user.is_admin)}/>
        </div>
    </PublicLayout>;
}
