import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { PageAvailabilityBoundary } from '@/components/availability/PageAvailabilityBoundary';

import type { ReactNode } from 'react';
import { MemberTopHeader } from '@/components/dashboard/MemberTopHeader';
import { HomeOfferBar } from '@/components/home/v2/HomeHero';
import { RewardOfferProvider } from '@/components/rewards/RewardOfferDialog';
import type { DashboardShellData } from '@/types/dashboard';
import { SiteFooter } from '@/components/pm/SiteFooter';
import { MemberBreadcrumb } from '@/components/dashboard/MemberBreadcrumb';
import { memberBreadcrumbs, type BreadcrumbFallback } from '@/components/dashboard/memberBreadcrumbs';
import { NotificationCenterProvider } from '@/components/notifications/NotificationCenter';
import { MemberAccessLink } from '@/components/dashboard/MemberAccessLink';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Info } from 'lucide-react';

/** Single authenticated shell: the public-style top header, the page, then one full-width footer on every member route. */
export function MemberDashboardLayout({ dashboard, children, variant = 'dashboard', fullWidth = false, unifiedSearch = false, breadcrumbFallback }: {
    dashboard: DashboardShellData;
    children: ReactNode;
    variant?: 'dashboard' | 'learning' | 'learning-catalog' | 'member-home';
    fullWidth?: boolean;
    unifiedSearch?: boolean;
    breadcrumbFallback?: BreadcrumbFallback;
}) {
    const page = usePage<{ rewardPromotion?: { discountLabel: string } | null }>();
    const { rewardPromotion } = page.props;
    const breadcrumbs = memberBreadcrumbs(page.url, page.props, breadcrumbFallback);
    const discountLabel = rewardPromotion?.discountLabel;
    const { available } = usePageVisibility();
    // Help Centre used to sit in the sidebar's bottom cell beside the footer bar; it now leads the one footer.
    const help = available('/help-center') ? <MemberAccessLink href="/help-center" label="Help Centre" className="pm-member-footer-help"><Info size={18} strokeWidth={1.9} aria-hidden="true"/><span>Help Centre</span></MemberAccessLink> : undefined;
    // pm-member-sidebar-layout stays as the content-styling hook for existing member pages;
    // pm-member-top-layout replaces the sidebar grid with the public page frame.
    const shell = <div className={`pm-app pm-dashboard pm-member-shell pm-member-sidebar-layout pm-member-top-layout${discountLabel ? ' has-member-offer' : ''}${fullWidth ? ' pm-member-full-width' : ''}${variant === 'member-home' ? ' pm-member-home' : ''}${variant === 'learning' || variant === 'learning-catalog' ? ' pm-learning-view' : ''}${variant === 'learning-catalog' ? ' pm-learning-catalog-view' : ''}`}>
        <PageAvailabilityBoundary/>
        {discountLabel && <HomeOfferBar discountLabel={discountLabel}/>}
        <MemberTopHeader dashboard={dashboard} unifiedSearch={unifiedSearch}/>
        <div className="pm-member-content-frame">
            <div className="pm-dashboard-layout">
                <div className="pm-dash-workspace">
                    <main id="main-content" className="pm-dash-body" data-member-breadcrumb={breadcrumbs.length ? "shared" : undefined}><MemberBreadcrumb items={breadcrumbs}/>{children}</main>
                </div>
            </div>
        </div>
        <SiteFooter member memberLead={help}/>
    </div>;
    return <NotificationCenterProvider>{discountLabel ? <RewardOfferProvider discountLabel={discountLabel} isMember>{shell}</RewardOfferProvider> : shell}</NotificationCenterProvider>;
}
