import { PublicExploreDialog } from '@/components/pm/PublicExploreDialog';
import { useExploreMenu } from '@/components/pm/explore-menu';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl, canonicalPath } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';

import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { listenToMediaQuery } from '@/lib/mediaQuery';
import { House, Brain, Newspaper, Users, ChevronDown, Menu, Search, X, BookOpen, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { HomeSearch } from './HomeSearch';
import { LanguageSwitcher } from '@/components/pm/LanguageSwitcher';
import { Brand, useSiteBranding } from '@/components/pm/Brand';
import { GrowthMobileIcon } from '@/components/pm/GrowthMobileIcon';
import '@/../css/pm-prototype-guest-menu.css';

type NavigationLink = { href: string; label: string };
const mobileGlyph = { '/': 'home', '/daily-challenge': 'challenge', '/newsroom': 'news', '/community': 'community', '/learning': 'book', '/explore-ai': 'spark' } as const;

// Use path segments, not loose prefixes, so filters and detail pages keep
// the correct navigation state without highlighting unrelated URLs.
function navigationCurrent(pathname: string, href: string): 'page' | 'location' | undefined {
    href = canonicalPath(href);
    if (pathname === href) return 'page';
    if (pathname.startsWith(`${href}/`)) return 'location';
    if (href === '/daily-challenge' && /^\/scenarios(?:\/|$)/.test(pathname)) return 'location';
    if (href === '/newsroom' && /^\/(?:newsletter|insights)(?:\/|$)/.test(pathname)) return 'location';
    if (href === '/community' && /^\/posts(?:\/|$)/.test(pathname)) return 'location';
    if (href === '/simulators' && (pathname === '/exam-simulator' || pathname.startsWith('/exam-simulator/'))) return 'location';
    return undefined;
}

function desktopMouse(pointerType: string) {
    // Match the existing public header's compact navigation breakpoint.
    return pointerType === 'mouse' && window.matchMedia('(min-width: 1051px) and (hover: hover) and (pointer: fine)').matches;
}

/** A disclosure button keeps touch navigation independent of native details blur. */
function HeaderDropdown({ label, items, pathname, active, open, onOpenChange, onNavigate }: { label: string; items: NavigationLink[]; pathname: string; active: boolean; open: boolean; onOpenChange: (open: boolean) => void; onNavigate?: () => void }) {
    const Link = usePrimaryNavigationLink();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const dropdownId = useId();
    const { available } = usePageVisibility();
    items = items.filter(item => available(item.href));
    if (!items.length) return null;

    return <div className="pm-v2-nav-menu" data-active={active ? 'true' : undefined} data-open={open ? 'true' : undefined}
        onPointerEnter={event => { if (desktopMouse(event.pointerType)) onOpenChange(true); }}
        onPointerLeave={event => { if (desktopMouse(event.pointerType) && !event.currentTarget.querySelector(':focus-visible')) onOpenChange(false); }}
        onBlur={event => {
            // Safari can report a null relatedTarget while a submenu link is being tapped.
            // Do not hide the link before its click is delivered.
            if (window.matchMedia('(min-width: 1051px) and (hover: hover) and (pointer: fine)').matches && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onOpenChange(false);
        }}
        onKeyDown={event => {
            if (event.key === 'Escape' && open) {
                event.preventDefault();
                event.stopPropagation();
                onOpenChange(false);
                triggerRef.current?.focus();
            }
        }}>
        <button ref={triggerRef} type="button" className="pm-v2-nav-trigger" aria-expanded={open} aria-controls={dropdownId} onClick={() => onOpenChange(!open)}>{label} <ChevronDown aria-hidden="true"/></button>
        <div id={dropdownId} className="pm-v2-nav-dropdown" hidden={!open}>
            {items.map(item => item.href.startsWith('/#')
                ? <a key={item.href} href={applicationUrl(item.href)} aria-current={navigationCurrent(pathname, item.href)} onClick={onNavigate}>{item.label}</a>
                : <Link key={item.href} href={applicationUrl(item.href)} aria-current={navigationCurrent(pathname, item.href)} onClick={onNavigate}>{item.label}</Link>)}
        </div>
    </div>;
}

/** The approved public-page header. Existing member navigation remains untouched. */
export function HomeHeader({ eventsVisible = true, brandOnly = false, homepageChrome = false, unifiedSearchHref }: { eventsVisible?: boolean; brandOnly?: boolean; homepageChrome?: boolean; unifiedSearchHref?: string }) {
    const Link = usePrimaryNavigationLink();
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [openGroup, setOpenGroup] = useState<string | null>(null);
    const headerRef = useRef<HTMLElement>(null);
    const navRef = useRef<HTMLElement>(null);
    const menuToggleRef = useRef<HTMLButtonElement>(null);
    const opener = useRef<HTMLButtonElement | null>(null);
    const [moreOpen, setMoreOpen] = useState(false);
    const moreId = useId();
    const navId = useId();
    const page = usePage<{ content?: {courses?:{enabled:boolean}}; newsEnabled?: boolean; growthNewsroomEnabled?: boolean; auth?: { user?: { is_admin?: boolean } | null } }>();
    const { auth } = page.props;
    const { available } = usePageVisibility();
    const pathname = page.url.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
    const primary = [
        {href:'/', label:'Home', Icon:House}, {href:'/daily-challenge', label:'Daily Challenge', short:'Challenge', Icon:Brain},
        {href:'/newsroom', label:'News & Insights', short:'News', Icon:Newspaper}, {href:'/community', label:'Community', Icon:Users},
    ];
    const publicPath = canonicalPath(pathname);
    const onHomepage = publicPath === '/';
    const branding = useSiteBranding();
    const supportView = publicPath === '/contact' && /[?&]view=support(?:[&#]|$)/.test(page.url);
    const pageUsesPrototypeWordmark = !brandOnly && !auth?.user && !branding.custom_logo && branding.name === 'PMwaypoint'
        && (supportView || ['/terms', '/privacy', '/refund-policy', '/how-to-purchase', '/ai-resume-assistant'].includes(publicPath));
    const growth = !brandOnly && (homepageChrome || primary.some(item => item.href === canonicalPath(pathname)));
    const home = growth && (homepageChrome || onHomepage);
    const newsEnabled = page.props.newsEnabled ?? (homepageChrome ? page.props.growthNewsroomEnabled : undefined);
    const links = primary.filter(item => available(item.href) && (item.href !== '/newsroom' || newsEnabled !== false));
    const mobilePrimary = [
        ...links,
        { href: '/learning', label: 'Courses', short: undefined, Icon: BookOpen },
        { href: '/explore-ai', label: 'AI at PMwaypoint', short: 'AI', Icon: Sparkles },
    ].filter(item => available(item.href));
    const {banner:menuCopy} = useExploreMenu();
    const pathnameCurrent = (href: string) => navigationCurrent(pathname, href) ?? (
        href === '/learning' && canonicalPath(pathname).startsWith('/dashboard/learning') ? 'location' : undefined
    );
    const isCurrent = (href: string) => navigationCurrent(pathname, href) !== undefined;
    const close = useCallback(() => {
        setMenuOpen(false); setSearchOpen(false); setOpenGroup(null);
        setMoreOpen(false);
    }, []);
    const openMore = (trigger:HTMLButtonElement) => {
        opener.current = menuOpen && trigger.closest('.pm-v2-header-nav') ? menuToggleRef.current : trigger;
        setMenuOpen(false); setOpenGroup(null); setSearchOpen(false); setMoreOpen(true);
    };
    const closeOnVisit = Link === 'a' ? undefined : close;
    const changeGroup = (group: string, open: boolean) => setOpenGroup(current => open ? group : current === group ? null : current);

    useEffect(() => { close(); }, [page.url, brandOnly, close]);

    // Clear mobile disclosures when changing between desktop and compact navigation.
    useEffect(() => {
        const breakpoint = window.matchMedia('(max-width: 1050px)');
        const mobileRail = window.matchMedia('(max-width: 800px)');
        const off = listenToMediaQuery(breakpoint, close);
        const offRail = listenToMediaQuery(mobileRail, close);
        return () => { off(); offRail(); };
    }, [close]);

    useEffect(() => {
        if (!menuOpen && !openGroup) return;
        const outside = (event: PointerEvent) => {
            if (event.target instanceof Node && !headerRef.current?.contains(event.target)) close();
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [menuOpen, openGroup, close]);

    // The offer bar can wrap and mobile browser toolbars change the visible height.
    // Use the actual remaining viewport, not a fixed menu height.
    useEffect(() => {
        if (!menuOpen || !navRef.current) return;
        const nav = navRef.current;
        const viewport = window.visualViewport;
        const fitMenu = () => {
            const bottom = headerRef.current?.getBoundingClientRect().bottom ?? 0;
            const viewportBottom = viewport && viewport.height > 0 ? viewport.offsetTop + viewport.height : window.innerHeight;
            nav.style.setProperty('--pm-public-menu-height', `${Math.max(0, Math.floor(viewportBottom - bottom))}px`);
        };
        fitMenu();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fitMenu);
        if (headerRef.current) observer?.observe(headerRef.current);
        window.addEventListener('resize', fitMenu);
        window.addEventListener('scroll', fitMenu, { passive: true });
        viewport?.addEventListener('resize', fitMenu);
        viewport?.addEventListener('scroll', fitMenu);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', fitMenu);
            window.removeEventListener('scroll', fitMenu);
            viewport?.removeEventListener('resize', fitMenu);
            viewport?.removeEventListener('scroll', fitMenu);
            nav.style.removeProperty('--pm-public-menu-height');
        };
    }, [menuOpen]);

    return <><header ref={headerRef} className={(home ? 'pm-v2-header pmw-head growth-nav' : growth ? 'pm-v2-header pmw-head' : 'pm-v2-header') + (!brandOnly ? ' pm-prototype-guest-header' : '') + (pageUsesPrototypeWordmark ? ' pm-prototype-policy-wordmark' : '')} aria-label="PMwaypoint site header" onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) {
            event.preventDefault();
            close();
            menuToggleRef.current?.focus();
        }
    }}>
        <div className="pm-v2-container pm-v2-header-inner">
            <Brand />
            {pageUsesPrototypeWordmark && (available('/')
                ? <Link href={applicationUrl('/')} className="pm-prototype-compact-wordmark" aria-label="PMwaypoint home">PM<i>waypoint</i></Link>
                : <span className="pm-prototype-compact-wordmark">PM<i>waypoint</i></span>)}
            {!brandOnly && <>
                <nav ref={navRef} id={navId} className={`pm-v2-header-nav${menuOpen ? ' is-open' : ''}`} aria-label="Primary navigation">
                    {growth ? <>
                        {links.map(({href,label}) => <Link key={href} href={applicationUrl(href)} onClick={closeOnVisit} aria-current={navigationCurrent(pathname,href)}>{label}</Link>)}
                        {home && <>
                            {available('/learning') ? <Link href={applicationUrl('/learning')} aria-current={navigationCurrent(pathname, '/learning')}>Courses</Link> : null}
                            {available('/explore-ai') && <Link href={applicationUrl('/explore-ai')} aria-current={navigationCurrent(pathname, '/explore-ai')}>AI at PMwaypoint</Link>}
                        </>}
                        <div className="pm-v2-nav-menu"
                            data-active={homepageChrome && ['/simulators','/pricing','/events','/ai-resume-assistant','/interview-preparation'].some(isCurrent) ? 'true' : undefined}
                            data-open={moreOpen ? 'true' : undefined}>
                            <button type="button" className="pm-v2-nav-trigger" aria-haspopup="dialog" aria-expanded={moreOpen} aria-controls={moreId} onClick={e=>openMore(e.currentTarget)}>{menuCopy.headerLabel} <ChevronDown aria-hidden="true"/></button>
                        </div>
                    </> : <>
                    <HeaderDropdown label="Exam Simulator" pathname={pathname} active={isCurrent('/simulators') || isCurrent('/pricing')} open={openGroup === 'exam'} onOpenChange={open => changeGroup('exam', open)} onNavigate={closeOnVisit} items={[
                        { href: '/simulators', label: 'Browse simulators' },
                        { href: '/pricing', label: 'Compare Plans' },
                    ]}/>
                    <HeaderDropdown label="Learn & Practice" pathname={pathname} active={isCurrent('/learning')} open={openGroup === 'learning'} onOpenChange={open => changeGroup('learning', open)} onNavigate={closeOnVisit} items={[
                        { href: '/learning', label: 'Browse courses' },
                    ]}/>
                    <HeaderDropdown label="Community" pathname={pathname} active={isCurrent('/community') || isCurrent('/daily-challenge') || (!eventsVisible && isCurrent('/events'))} open={openGroup === 'community'} onOpenChange={open => changeGroup('community', open)} onNavigate={closeOnVisit} items={[
                        { href: '/community', label: 'Community feed' },
                        { href: '/daily-challenge', label: 'Daily Challenge' },
                        { href: '/events', label: 'Community events' },
                    ]}/>
                    {available('/newsroom') && <Link href={applicationUrl("/newsroom")} onClick={closeOnVisit} aria-current={navigationCurrent(pathname, '/newsroom')}>Newsroom</Link>}
                    {eventsVisible && available('/events') && <Link href={applicationUrl("/events")} onClick={closeOnVisit} aria-current={navigationCurrent(pathname, '/events')}>Events</Link>}
                    </>}
                    {!auth?.user?.is_admin && <Link href={applicationUrl("/login")} className="pm-v2-mobile-login" onClick={closeOnVisit}>Log in</Link>}
                </nav>
                <div className="pm-v2-header-utilities">
                    <button type="button" className="pm-v2-search-toggle" aria-label="Search" aria-expanded={searchOpen} aria-controls="pm-v2-header-search" onClick={() => { setMenuOpen(false); setOpenGroup(null); setSearchOpen(value => !value); }}>
                        <Search aria-hidden="true"/>{!home && <span className="pm-prototype-guest-search-caption"> Search</span>}
                    </button>
                    <LanguageSwitcher/>
                    {auth?.user?.is_admin ? <Link href={applicationUrl("/admin")} className="pm-v2-button pm-v2-button-primary">Administration</Link> : <>
                        <Link href={applicationUrl("/login")} className="pm-v2-login">{home ? "Sign in" : "Log in"}</Link>
                        <Link href={applicationUrl("/register")} className="pm-v2-button pm-v2-button-primary">Join free</Link>
                    </>}
                    <button ref={menuToggleRef} type="button" className="pm-v2-menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls={navId} onClick={() => { setSearchOpen(false); setOpenGroup(null); setMenuOpen(value => !value); }}>
                        {menuOpen ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}
                    </button>
                </div>
            </>}
        </div>
        {!brandOnly && searchOpen && <HomeSearch onClose={close} unifiedSearchHref={unifiedSearchHref}/>}
    </header>
    {!brandOnly && <>
        <nav className="pmw-bottom pm-prototype-guest-rail" aria-label="Mobile navigation">
            {mobilePrimary.map(({href,label,short}) => <Link key={href} href={applicationUrl(href)} aria-current={pathnameCurrent(href)} onClick={closeOnVisit}><GrowthMobileIcon name={mobileGlyph[href as keyof typeof mobileGlyph]}/>{short ?? label}</Link>)}
            <button type="button" aria-haspopup="dialog" aria-controls={moreId} aria-expanded={moreOpen} onClick={e=>openMore(e.currentTarget)}><GrowthMobileIcon name="more"/>{menuCopy.moreLabel}</button>
        </nav>
        {moreOpen && <PublicExploreDialog id={moreId} opener={opener.current} visible={href=>href!=='/newsroom'||newsEnabled!==false} onClose={close}/>}
    </>}</>;
}
