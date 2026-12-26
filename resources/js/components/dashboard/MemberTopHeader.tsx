import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { useExploreMenu } from '@/components/pm/explore-menu';
import { applicationUrl } from '@/lib/application-url';
import { listenToMediaQuery } from '@/lib/mediaQuery';
import { Brand } from '@/components/pm/Brand';
import { MobileNavigationRail } from '@/components/pm/MobileNavigationRail';
import type { GrowthMobileIcon } from '@/components/pm/GrowthMobileIcon';
import { PublicExploreDialog } from '@/components/pm/PublicExploreDialog';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { Bookmark, ChevronDown, Menu, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { DashboardShellData } from '@/types/dashboard';
import { MemberAccessLink } from './MemberAccessLink';
import { memberRouteAllowed } from './memberAccess';
import { memberSidebarActive, type MemberSidebarId } from './memberSidebarNavigation';

type Glyph = Parameters<typeof GrowthMobileIcon>[0]['name'];
// The public header's primary order and bottom-bar labels, pointing at member destinations.
const primary: { href: string; label: string; short?: string; glyph: Glyph; ids: MemberSidebarId[]; paths?: RegExp }[] = [
    { href: '/dashboard', label: 'Home', glyph: 'home', ids: ['home', 'milestones'] },
    { href: '/dashboard/daily-challenge', label: 'Daily Challenge', short: 'Challenge', glyph: 'challenge', ids: ['challenge'] },
    { href: '/newsroom', label: 'News & Insights', short: 'News', glyph: 'news', ids: ['trends'] },
    { href: '/community', label: 'Community', glyph: 'community', ids: ['community', 'members', 'saved'] },
    { href: '/dashboard/learning', label: 'Courses', glyph: 'book', ids: ['learning', 'courses', 'certificates', 'saved-courses'] },
    { href: '/explore-ai', label: 'AI at PMwaypoint', short: 'AI', glyph: 'spark', ids: [], paths: /^\/(?:home\/)?explore-ai(?:\/|$)/ },
];

/** Logged-in member header. Same markup, Explore dialog and phone bottom bar as the public
 *  HomeHeader; account links stay in the avatar menu. */
export function MemberTopHeader({ dashboard, unifiedSearch = false, rail = true }: {
    dashboard: DashboardShellData;
    unifiedSearch?: boolean;
    /** The timed examination screen keeps its own controls clear of the bottom bar. */
    rail?: boolean;
}) {
    const Link = usePrimaryNavigationLink();
    const page = usePage<{ memberShell?: DashboardShellData | null; isOwnProfile?: boolean; growthNewsroomEnabled?: boolean }>();
    const { available } = usePageVisibility();
    const { banner: exploreCopy } = useExploreMenu(true);
    const access = page.props.memberShell?.featureAccess ?? dashboard.featureAccess;
    const newsroomVisible = page.props.growthNewsroomEnabled !== false;
    const visible = (href: string) => available(href) && (!href.startsWith('/newsroom') || newsroomVisible);
    const active = memberSidebarActive(page.url, page.props.isOwnProfile === true);
    const pathname = new URL(page.url, 'https://pmwaypoint.local').pathname.replace(/^\/home(?=\/|$)/, '').replace(/\/+$/, '') || '/';

    const [menuOpen, setMenuOpen] = useState(false);
    const [exploreOpener, setExploreOpener] = useState<HTMLElement | null>(null);
    const headerRef = useRef<HTMLElement>(null);
    const navRef = useRef<HTMLElement>(null);
    const menuToggleRef = useRef<HTMLButtonElement>(null);
    const navId = useId();
    const exploreId = useId();
    const close = useCallback(() => setMenuOpen(false), []);
    const closeOnVisit = Link === 'a' ? undefined : close;
    // As in the public header, Explore from the open drawer returns focus to the menu button.
    const openExplore = (trigger: HTMLElement) => {
        setExploreOpener(menuOpen && trigger.closest('.pm-v2-header-nav') ? menuToggleRef.current : trigger);
        setMenuOpen(false);
    };

    useEffect(() => { setMenuOpen(false); setExploreOpener(null); }, [page.url]);
    useEffect(() => {
        const off = listenToMediaQuery(window.matchMedia('(max-width: 1050px)'), close);
        const offRail = listenToMediaQuery(window.matchMedia('(max-width: 800px)'), close);
        return () => { off(); offRail(); };
    }, [close]);
    useEffect(() => {
        if (!menuOpen) return;
        const outside = (event: PointerEvent) => {
            if (event.target instanceof Node && !headerRef.current?.contains(event.target)) close();
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [menuOpen, close]);
    // Fit the compact drawer to the visible viewport, as the public header does.
    useEffect(() => {
        if (!menuOpen || !navRef.current) return;
        const nav = navRef.current;
        const fit = () => {
            const bottom = headerRef.current?.getBoundingClientRect().bottom ?? 0;
            const viewport = window.visualViewport;
            const viewportBottom = viewport && viewport.height > 0 ? viewport.offsetTop + viewport.height : window.innerHeight;
            nav.style.setProperty('--pm-public-menu-height', `${Math.max(0, Math.floor(viewportBottom - bottom))}px`);
        };
        fit();
        window.addEventListener('resize', fit);
        window.addEventListener('scroll', fit, { passive: true });
        return () => {
            window.removeEventListener('resize', fit);
            window.removeEventListener('scroll', fit);
            nav.style.removeProperty('--pm-public-menu-height');
        };
    }, [menuOpen]);

    const current = (item: typeof primary[number]) => (active && item.ids.includes(active)) || Boolean(item.paths?.test(pathname));
    const ariaCurrent = (item: typeof primary[number]) => current(item) ? (pathname === item.href ? 'page' : 'location') : undefined;
    // Same visibility and plan-lock rules the sidebar used.
    const destination = (item: typeof primary[number]) => {
        if (!visible(item.href)) return null;
        if (!memberRouteAllowed(access, item.href)) return <MemberAccessLink key={item.href} href={item.href} label={item.label} className="pm-member-top-link" access={access} locked onClick={close}>{item.label}</MemberAccessLink>;
        return <Link key={item.href} href={applicationUrl(item.href)} onClick={closeOnVisit} aria-current={ariaCurrent(item)}>{item.label}</Link>;
    };

    return <div className="pm-page-shell pm-home-v2-shell pm-member-top-host">
        <header ref={headerRef} className="pm-v2-header pmw-head growth-nav pm-member-compact-header pm-member-top-header" aria-label="Member header" onKeyDown={event => {
            if (event.key !== 'Escape' || !menuOpen) return;
            event.preventDefault();
            close();
            menuToggleRef.current?.focus();
        }}>
            <div className="pm-v2-container pm-v2-header-inner">
                <Brand href="/dashboard"/>
                <nav ref={navRef} id={navId} className={`pm-v2-header-nav${menuOpen ? ' is-open' : ''}`} aria-label="Primary navigation">
                    {primary.map(destination)}
                    <div className="pm-v2-nav-menu" data-open={exploreOpener ? 'true' : undefined}>
                        <button type="button" className="pm-v2-nav-trigger" aria-haspopup="dialog" aria-expanded={Boolean(exploreOpener)} aria-controls={exploreId} onClick={event => openExplore(event.currentTarget)}>
                            {exploreCopy.headerLabel} <ChevronDown aria-hidden="true"/>
                        </button>
                    </div>
                </nav>
                <div className="pm-v2-header-utilities pm-member-top-utilities">
                    {visible('/dashboard?growth=saved') && <Link className="pm-member-top-saved" href={applicationUrl('/dashboard?growth=saved')} aria-label="Saved content" onClick={closeOnVisit}><Bookmark size={21} aria-hidden="true"/></Link>}
                    <DashboardHeader name={dashboard.member.name} avatar={dashboard.member.avatar_path} isDemo={dashboard.isDemo} unifiedSearch={unifiedSearch} compact/>
                    <button ref={menuToggleRef} type="button" className="pm-v2-menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls={navId}
                        onClick={() => setMenuOpen(value => !value)}>
                        {menuOpen ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}
                    </button>
                </div>
            </div>
        </header>
        {rail && <MobileNavigationRail className="pm-member-top-rail" moreLabel={exploreCopy.moreLabel} moreId={exploreId} moreOpen={Boolean(exploreOpener)} onMore={openExplore} onNavigate={closeOnVisit}
            items={primary.filter(item => visible(item.href)).map(item => ({ ...item, current: ariaCurrent(item) }))}
            renderLink={(item, content) => memberRouteAllowed(access, item.href) ? undefined
                : <MemberAccessLink key={item.href} href={item.href} label={item.label} className="pm-member-top-link" access={access} locked>{content}</MemberAccessLink>}/>}
        {exploreOpener && <PublicExploreDialog id={exploreId} member opener={exploreOpener}
            visible={href => !href.startsWith('/newsroom') || newsroomVisible}
            onClose={() => setExploreOpener(null)}/>}
    </div>;
}
