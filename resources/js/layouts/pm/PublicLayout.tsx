import { PageAvailabilityBoundary } from '@/components/availability/PageAvailabilityBoundary';
import { PublicPageBanner, PublicPageBannerContext, type PublicPageBannerData } from '@/components/pm/PublicPageBanner';
import { usePage } from '@inertiajs/react';
import { Suspense, type ReactNode } from 'react';
import { SiteFooter } from '@/components/pm/SiteFooter';
import { HomeOfferBar } from '@/components/home/v2/HomeHero';
import { RewardOfferProvider } from '@/components/rewards/RewardOfferDialog';
import { HomeHeader } from '@/components/home/v2/HomeHeader';
import { memberPublicLayout, memberSiteHeader } from './memberPublicLayoutLoader';
import type { DashboardShellData } from '@/types/dashboard';
import type { PmpPublicContent } from '@/types/pmp-public';

type AuthProps = { auth: { user: { name: string; onboarding_step: number; is_admin?: boolean } | null }; memberShell: DashboardShellData | null; rewardPromotion?: { discountLabel: string } | null };
export function PublicLayout({ children, active, joinLabel = 'Join the community', pricingPrototype = false, memberVariant, siteLayout = false, footerVariant, pmpFooterContent, hideFooter = false, homeOfferLabel, homePrototype = false, guideLayout = false, eventPrototype = false, homeEventsVisible = true, homeAiVisible = true, banner, memberBanner = false }: { children: ReactNode; active?: string; joinLabel?: string; pricingPrototype?: boolean; memberVariant?: 'learning-catalog'; siteLayout?: boolean; footerVariant?: 'pmp' | 'contact'; pmpFooterContent?: PmpPublicContent['footer']; hideFooter?: boolean; homeOfferLabel?: string; homePrototype?: boolean; guideLayout?: boolean; eventPrototype?: boolean; homeEventsVisible?: boolean; homeAiVisible?: boolean; banner?: PublicPageBannerData; memberBanner?: boolean }) {
    const page = usePage<AuthProps>();
    const { auth, memberShell, rewardPromotion } = page.props;
    const discountLabel = homeOfferLabel ?? rewardPromotion?.discountLabel;
    // Authenticated member workspaces retain their existing navigation and permissions.
    // Guests and administrators browsing the public site share the public presentation.
    if (auth?.user && !auth.user.is_admin && memberShell && auth.user.onboarding_step >= 3) {
        const MemberDashboardLayout = memberPublicLayout();
        return <Suspense fallback={<div role="status" className="pm-page-shell">Loading workspace...</div>}><MemberDashboardLayout dashboard={memberShell} breadcrumbFallback={banner} variant={memberVariant} fullWidth={siteLayout || homePrototype || guideLayout || eventPrototype}>
            <div className={`pm-member-public-content pm-member-page-surface${guideLayout ? ' pm-guide-public-shell' : ''}`}><PublicPageBannerContext.Provider value={memberBanner && Boolean(banner)}>{memberBanner && banner && <PublicPageBanner {...banner} homeHref="/dashboard"/>}{children}</PublicPageBannerContext.Provider></div>
        </MemberDashboardLayout></Suspense>;
    }
    const isGuest = !auth?.user;
    // The homePrototype layout flag is also used by courses, events and other pages.
    const homepageChrome = isGuest && page.component !== 'public/Home';
    const isPublicView = isGuest || auth?.user?.is_admin === true;
    const showHomeHeader = homePrototype || isPublicView;
    const SiteHeader = memberSiteHeader();
    const pageShell = <div className={`pm-app pm-page-shell${pricingPrototype ? ' pm-pricing-shell' : ''}${showHomeHeader ? ' pm-home-v2-shell' : ''}${isPublicView ? ' pm-guest-public-shell' : ''}${guideLayout ? ' pm-guide-public-shell' : ''}${eventPrototype ? ' pm-events-shell' : ''}`}>
        <PageAvailabilityBoundary/>
        {discountLabel && <HomeOfferBar discountLabel={discountLabel}/>}
        <Suspense fallback={<div role="status">Loading navigation...</div>}>{showHomeHeader ? <HomeHeader eventsVisible={homeEventsVisible} homepageChrome={homepageChrome}/> : <SiteHeader active={active} joinLabel={joinLabel}/>}</Suspense>
        <main><PublicPageBannerContext.Provider value={isPublicView && Boolean(banner)}>{isPublicView && banner && <PublicPageBanner {...banner}/>}{children}</PublicPageBannerContext.Provider></main>
        {!hideFooter && <SiteFooter homepageChrome={homepageChrome} pricingPrototype={pricingPrototype} variant={homePrototype ? 'home' : footerVariant} homeEventsVisible={homeEventsVisible} homeAiVisible={homeAiVisible} pmpFooterContent={pmpFooterContent}/>}
    </div>;
    return discountLabel
        ? <RewardOfferProvider discountLabel={discountLabel} isMember={Boolean(auth?.user)}>{pageShell}</RewardOfferProvider>
        : pageShell;
}
