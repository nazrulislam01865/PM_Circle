import { usePage } from '@inertiajs/react';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { listenToMediaQuery } from '@/lib/mediaQuery';
import { ChevronDown, Menu, Search, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { HomeSearch, HomeSearchForm } from './HomeSearch';
import { Brand } from '@/components/pm/Brand';

type NavigationLink = { href: string; label: string };

// Use path segments, not loose prefixes, so filters and detail pages keep
// the correct navigation state without highlighting unrelated URLs.
function navigationCurrent(pathname: string, href: string): 'page' | 'location' | undefined {
    if (pathname === href) return 'page';
    if (pathname.startsWith(`${href}/`)) return 'location';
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
                ? <a key={item.href} href={item.href} aria-current={navigationCurrent(pathname, item.href)} onClick={onNavigate}>{item.label}</a>
                : <Link key={item.href} href={item.href} aria-current={navigationCurrent(pathname, item.href)} onClick={onNavigate}>{item.label}</Link>)}
        </div>
    </div>;
}

/** The approved public-page header. Existing member navigation remains untouched. */
export function HomeHeader({ eventsVisible = true, brandOnly = false }: { eventsVisible?: boolean; brandOnly?: boolean }) {
    const Link = usePrimaryNavigationLink();
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [openGroup, setOpenGroup] = useState<string | null>(null);
    const headerRef = useRef<HTMLElement>(null);
    const navRef = useRef<HTMLElement>(null);
    const menuToggleRef = useRef<HTMLButtonElement>(null);
    const navId = useId();
    const page = usePage<{ auth?: { user?: { is_admin?: boolean } | null } }>();
    const { auth } = page.props;
    const pathname = page.url.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
    const isCurrent = (href: string) => navigationCurrent(pathname, href) !== undefined;
    const close = useCallback(() => { setMenuOpen(false); setSearchOpen(false); setSearchQuery(''); setOpenGroup(null); }, []);
    const closeOnVisit = Link === 'a' ? undefined : close;
    const changeGroup = (group: string, open: boolean) => setOpenGroup(current => open ? group : current === group ? null : current);

    useEffect(() => { close(); }, [page.url, brandOnly, close]);

    // Clear mobile disclosures when changing between desktop and compact navigation.
    useEffect(() => {
        const breakpoint = window.matchMedia('(max-width: 1050px)');
        const searchBreakpoint = window.matchMedia('(min-width: 1280px)');
        const stopMenu = listenToMediaQuery(breakpoint, close);
        const stopSearch = listenToMediaQuery(searchBreakpoint, close);
        return () => { stopMenu(); stopSearch(); };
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

    return <header ref={headerRef} className="pm-v2-header" aria-label="PMWaypoint site header" onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) {
            event.preventDefault();
            close();
            menuToggleRef.current?.focus();
        }
    }}>
        <div className="pm-v2-container pm-v2-header-inner">
            <Brand />
            {!brandOnly && <>
                <nav ref={navRef} id={navId} className={`pm-v2-header-nav${menuOpen ? ' is-open' : ''}`} aria-label="Primary navigation">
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
                    <Link href="/pm-trends" onClick={closeOnVisit} aria-current={navigationCurrent(pathname, '/pm-trends')}>Trends</Link>
                    {eventsVisible && <Link href="/events" onClick={closeOnVisit} aria-current={navigationCurrent(pathname, '/events')}>Events</Link>}
                    {!auth?.user?.is_admin && <Link href="/login" className="pm-v2-mobile-login" onClick={closeOnVisit}>Log in</Link>}
                </nav>
                <div className="pm-v2-header-utilities">
                    <div className="pm-v2-search-anchor">
                        <HomeSearchForm inline query={searchQuery} onQueryChange={setSearchQuery} onClose={close}
                            onActivate={() => { setMenuOpen(false); setOpenGroup(null); setSearchOpen(true); }} />
                        <button type="button" className="pm-v2-search-toggle" aria-label="Search" aria-expanded={searchOpen} aria-controls="pm-v2-header-search" onClick={() => { setMenuOpen(false); setOpenGroup(null); if (searchOpen) close(); else setSearchOpen(true); }}>
                            <Search aria-hidden="true"/> Search
                        </button>
                        {searchOpen && <HomeSearch onClose={close} query={searchQuery} onQueryChange={setSearchQuery}/>}
                    </div>
                    {auth?.user?.is_admin ? <Link href="/admin" className="pm-v2-button pm-v2-button-primary">Administration</Link> : <>
                        <Link href="/login" className="pm-v2-login">Log in</Link>
                        <Link href="/register" className="pm-v2-button pm-v2-button-primary">Join free</Link>
                    </>}
                    <button ref={menuToggleRef} type="button" className="pm-v2-menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls={navId} onClick={() => { setSearchOpen(false); setSearchQuery(''); setOpenGroup(null); setMenuOpen(value => !value); }}>
                        {menuOpen ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}
                    </button>
                </div>
            </>}
        </div>
    </header>;
}
