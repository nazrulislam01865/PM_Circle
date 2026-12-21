import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { PageAvailabilityBoundary } from '@/components/availability/PageAvailabilityBoundary';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { MemberCompactHeader } from '@/components/dashboard/MemberCompactHeader';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { readSidebarPreference, writeSidebarPreference } from '@/components/dashboard/sidebarPreference';
import { HomeOfferBar } from '@/components/home/v2/HomeHero';
import { RewardOfferProvider } from '@/components/rewards/RewardOfferDialog';
import type { DashboardShellData } from '@/types/dashboard';
import { SiteFooter } from '@/components/pm/SiteFooter';
import { MemberBreadcrumb } from '@/components/dashboard/MemberBreadcrumb';
import { memberBreadcrumbs, type BreadcrumbFallback } from '@/components/dashboard/memberBreadcrumbs';
import { PublicExploreDialog } from '@/components/pm/PublicExploreDialog';
import { NotificationCenterProvider } from '@/components/notifications/NotificationCenter';

/** Single authenticated shell: one header, one sidebar, one footer on every member route. */
export function MemberDashboardLayout({ dashboard, children, variant = 'dashboard', fullWidth = false, unifiedSearch = false, breadcrumbFallback }: {
    dashboard: DashboardShellData;
    children: ReactNode;
    variant?: 'dashboard' | 'learning' | 'learning-catalog' | 'member-home';
    fullWidth?: boolean;
    unifiedSearch?: boolean;
    breadcrumbFallback?: BreadcrumbFallback;
}) {
    const page = usePage<{ growthNewsroomEnabled?: boolean; rewardPromotion?: { discountLabel: string } | null }>();
    const { rewardPromotion } = page.props;
    const breadcrumbs = memberBreadcrumbs(page.url, page.props, breadcrumbFallback);
    const [navigationOpen, setNavigationOpen] = useState(false);
    const drawerOpener = useRef<HTMLButtonElement | null>(null);
    const closeNavigation = useCallback(() => {
        setNavigationOpen(false);
        drawerOpener.current?.focus({ preventScroll: true });
        drawerOpener.current = null;
    }, []);
    const [exploreOpener, setExploreOpener] = useState<HTMLButtonElement | null>(null);
    useEffect(() => {
        drawerOpener.current = null;
        setNavigationOpen(false);
        setExploreOpener(null);
    }, [page.url]);
    useEffect(() => {
        if (!navigationOpen) return;
        const closeButton = document.querySelector<HTMLButtonElement>('#pm-member-sidebar .pm-dash-drawer-close');
        if (!closeButton) return;
        const frame = requestAnimationFrame(() => {
            if (document.activeElement === drawerOpener.current) closeButton.focus({ preventScroll: true });
        });
        return () => cancelAnimationFrame(frame);
    }, [navigationOpen]);
    useEffect(() => {
        if (!navigationOpen || exploreOpener) return;
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
                event.preventDefault();
                closeNavigation();
            }
        };
        document.addEventListener('keydown', escape);
        return () => document.removeEventListener('keydown', escape);
    }, [navigationOpen, exploreOpener, closeNavigation]);
    const [navigationCollapsed, setNavigationCollapsed] = useState(readSidebarPreference);
    const toggleSidebar = () => {
        const next = !navigationCollapsed;
        writeSidebarPreference(next);
        setNavigationCollapsed(next);
    };
    const discountLabel = rewardPromotion?.discountLabel;
    const shell = <div className={`pm-app pm-dashboard pm-member-shell pm-member-sidebar-layout${discountLabel ? ' has-member-offer' : ''}${fullWidth ? ' pm-member-full-width' : ''}${variant === 'member-home' ? ' pm-member-home' : ''}${variant === 'learning' || variant === 'learning-catalog' ? ' pm-learning-view' : ''}${variant === 'learning-catalog' ? ' pm-learning-catalog-view' : ''}${navigationCollapsed ? ' is-sidebar-collapsed' : ''}`}>
        <PageAvailabilityBoundary/>
        {discountLabel && <HomeOfferBar discountLabel={discountLabel}/>}
        <div className="pm-member-content-frame">
            <DashboardSidebar dashboard={dashboard} open={navigationOpen} close={closeNavigation} collapsed={navigationCollapsed} onToggle={toggleSidebar} onExplore={setExploreOpener} exploreOpen={Boolean(exploreOpener)}/>
            <MemberCompactHeader dashboard={dashboard} navigationOpen={navigationOpen} unifiedSearch={unifiedSearch} onOpenNavigation={button => { drawerOpener.current = button; setNavigationOpen(true); }} onExpandNavigation={navigationCollapsed ? toggleSidebar : undefined}/>
            <div className="pm-dashboard-layout">
                <div className="pm-dash-workspace">
                    <main id="main-content" className="pm-dash-body" data-member-breadcrumb={breadcrumbs.length ? "shared" : undefined}><MemberBreadcrumb items={breadcrumbs}/>{children}</main>
                </div>
            </div>
            <SiteFooter member/>
        </div>
        {exploreOpener && <PublicExploreDialog id="pm-member-explore" member opener={exploreOpener}
            visible={href => !href.startsWith('/newsroom') || page.props.growthNewsroomEnabled !== false}
            onClose={() => setExploreOpener(null)}/>}
    </div>;
    return <NotificationCenterProvider>{discountLabel ? <RewardOfferProvider discountLabel={discountLabel} isMember>{shell}</RewardOfferProvider> : shell}</NotificationCenterProvider>;
}
