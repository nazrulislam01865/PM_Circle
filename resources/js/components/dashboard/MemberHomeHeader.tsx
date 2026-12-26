import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl, canonicalPath } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';

import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import {
    BookOpen,
    CalendarCheck2,
    ChartNoAxesColumnIncreasing,
    ChevronDown,
    CircleHelp,
    ClipboardCheck,
    Headphones,
    Home,
    Mail,
    Menu,
    MessagesSquare,
    Monitor,
    Newspaper,
    Gift,
    UsersRound,
    X,
} from 'lucide-react';
import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Brand } from '@/components/pm/Brand';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import type { DashboardShellData } from '@/types/dashboard';
import { memberNavigationForUrl } from '@/components/dashboard/memberNavigation';

type NavigationLink = { href: string; label: string };

const defaultLinks: NavigationLink[] = [
    { href: '/daily-challenge', label: 'Daily Challenge' },
    { href: '/community', label: 'Community Feed' },
    { href: '/learning', label: 'Learn & Practice' },
    { href: '/members', label: 'Members' },
];

const memberPath = (href: string) => ({
    '/daily-challenge': '/dashboard/daily-challenge',
    '/community': '/community',
    '/learning': '/dashboard/learning',
}[href] ?? href);

/** The one navigation header used by guest, authentication and member pages. */
export function MemberHomeHeader({ dashboard, active, actions, brandHref, joinLabel = 'Join the community' }: {
    dashboard?: DashboardShellData;
    active?: string;
    actions?: ReactNode;
    brandHref?: string;
    joinLabel?: string;
}) {
    const Link = usePrimaryNavigationLink();
    const page = usePage<{
        auth?: { user?: { name: string; avatar_path?: string | null; onboarding_step?: number; is_admin?: boolean } | null };
        siteNavigation?: { header?: NavigationLink[] };
        rewardPromotion?: { discountLabel: string } | null;
    }>();
    const [mobileOpen, setMobileOpen] = useState(false);
    const { available } = usePageVisibility();
    const configured = (page.props.siteNavigation?.header ?? defaultLinks).map(link => ({ ...link, href: canonicalPath(link.href) }));
    const links = configured.filter(entry => available(entry.href) && defaultLinks.some(item => item.href === entry.href));
    const item = (href: string) => links.find(link => link.href === href);
    const daily = item('/daily-challenge');
    const community = item('/community');
    const learning = item('/learning');
    const members = item('/members');
    const close = () => setMobileOpen(false);
    const closeOnVisit = Link === 'a' ? undefined : close;
    const closeDropdown = (event: MouseEvent) => {
        close();
        event.currentTarget.closest('details')?.removeAttribute('open');
    };
    // A clicked <summary> persists its open state; end mouse interactions
    // when leaving the whole group, not while travelling into the submenu.
    const closeDropdownOnMouseLeave = (event: MouseEvent<HTMLDetailsElement>) => {
        if (window.matchMedia('(min-width: 1401px) and (hover: hover) and (pointer: fine)').matches) event.currentTarget.open = false;
    };
    const user = page.props.auth?.user;
    const isMember = Boolean(user && !user.is_admin && (user.onboarding_step ?? 0) >= 3);
    const memberMode = isMember && Boolean(dashboard);
    const memberNav = memberNavigationForUrl(page.url);
    const pathname = canonicalPath(active ?? page.url.split('?')[0].split('#')[0]);
    const isHome = pathname === '/dashboard' || pathname === '/';
    const isDaily = pathname.startsWith('/dashboard/daily-challenge') || pathname === '/daily-challenge' || pathname.startsWith('/scenarios/');
    const isCommunity = pathname === '/community' || pathname.startsWith('/posts/');
    const isExam = pathname.startsWith('/exam-simulator/') || pathname.startsWith('/exams/') || pathname.startsWith('/simulators/scrum');
    const isLearning = !isExam && (pathname.startsWith('/dashboard/learning') || pathname === '/learning' || pathname.startsWith('/learning/') || pathname.startsWith('/interview-preparation') || pathname.startsWith('/simulators/project'));
    const isMembers = pathname === '/members' || pathname.startsWith('/members/');
    const name = dashboard?.member.name ?? user?.name ?? 'Member';
    const avatar = dashboard?.member.avatar_path ?? user?.avatar_path;
    const isDemo = dashboard?.isDemo ?? false;
    const navClass = (current: boolean) => `pm-member-home-nav-link${current ? ' is-active' : ''}`;
    const closeOnEscape = (event: KeyboardEvent<HTMLDetailsElement>) => {
        if (event.key === 'Escape') {
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
        }
    };

    return <header className={`pm-member-home-header pm-site-header${isMember ? '' : ' is-guest'}${!user ? ' has-guest-actions' : ''}${mobileOpen ? ' is-navigation-open' : ''}`}>
        <div className="pm-member-home-header-inner">
            <div className="pm-member-home-brand"><Brand href={brandHref ?? (isMember ? '/dashboard' : '/')} /></div>
            <nav id="pm-member-home-navigation" className={`pm-member-home-nav${mobileOpen ? ' is-open' : ''}`} aria-label={memberMode ? "Primary navigation" : "Main navigation"}>
                {memberMode ? <>
                    {available('/dashboard') && <Link href={applicationUrl("/dashboard")} className={`${navClass(memberNav.section === 'home')} pm-member-home-nav-home`} aria-current={memberNav.section === 'home' ? 'page' : undefined} onClick={closeOnVisit}>
                        <Home className="pm-nav-icon" aria-hidden="true"/>Home
                    </Link>}
                    {available('/dashboard/daily-challenge') && <Link href={applicationUrl("/dashboard/daily-challenge")} className={navClass(memberNav.section === 'challenge')} aria-current={memberNav.section === 'challenge' ? 'page' : undefined} onClick={closeOnVisit}>
                        <CalendarCheck2 className="pm-nav-icon" aria-hidden="true"/>Challenge
                    </Link>}
                    {available('/dashboard?view=community') && <Link href={applicationUrl("/dashboard?view=community")} className={navClass(memberNav.section === 'community')} aria-current={memberNav.section === 'community' ? 'page' : undefined} onClick={closeOnVisit}>
                        <MessagesSquare className="pm-nav-icon" aria-hidden="true"/>Community
                    </Link>}
                    {available('/dashboard/learning') && <Link href={applicationUrl("/dashboard/learning")} className={navClass(memberNav.section === 'learn')} aria-current={memberNav.section === 'learn' ? 'page' : undefined} onClick={closeOnVisit}>
                        <BookOpen className="pm-nav-icon" aria-hidden="true"/>Learn
                    </Link>}
                    {available('/exams/pmp') && <Link href={applicationUrl("/exams/pmp")} className={`${navClass(memberNav.section === 'exams')} pm-member-primary-exams`} aria-current={memberNav.section === 'exams' ? 'page' : undefined} onClick={closeOnVisit}>
                        <ClipboardCheck className="pm-nav-icon" aria-hidden="true"/>Exams
                    </Link>}
                </> : <>
                {available(isMember ? '/dashboard' : '/') && <Link href={applicationUrl(isMember ? '/dashboard' : '/')} className={`${navClass(isHome)} pm-member-home-nav-home`} aria-current={isHome ? 'page' : undefined} onClick={closeOnVisit}>
                    <Home className="pm-nav-icon" aria-hidden="true"/>Home
                </Link>}
                {daily && <Link className={navClass(isDaily)} aria-current={isDaily ? 'page' : undefined} href={applicationUrl(isMember ? memberPath(daily.href) : daily.href)} onClick={closeOnVisit}>
                    <CalendarCheck2 className="pm-nav-icon" aria-hidden="true"/>Challenge
                </Link>}
                {(community || members) && <details className="pm-member-home-nav-group" onKeyDown={closeOnEscape} onMouseLeave={closeDropdownOnMouseLeave}>
                    <summary className={isCommunity || isMembers ? 'is-current' : undefined} aria-label="Community menu" aria-current={isCommunity || isMembers ? 'page' : undefined}>
                        <MessagesSquare className="pm-nav-icon" aria-hidden="true"/>Community<ChevronDown className="pm-nav-chevron" size={15} aria-hidden="true"/>
                    </summary>
                    <div className="pm-member-home-submenu">
                        {community && <Link href={applicationUrl(isMember ? memberPath(community.href) : community.href)} onClick={Link === 'a' ? undefined : closeDropdown}><MessagesSquare aria-hidden="true"/>Feed</Link>}
                        {members && <Link href={applicationUrl(members.href)} onClick={Link === 'a' ? undefined : closeDropdown}><UsersRound aria-hidden="true"/>Members</Link>}
                    </div>
                </details>}
                {learning && <details className="pm-member-home-nav-group" onKeyDown={closeOnEscape} onMouseLeave={closeDropdownOnMouseLeave}>
                    <summary className={isLearning ? 'is-current' : undefined} aria-current={isLearning ? 'page' : undefined}>
                        <BookOpen className="pm-nav-icon" aria-hidden="true"/>Learn<ChevronDown className="pm-nav-chevron" size={15} aria-hidden="true"/>
                    </summary>
                    <div className="pm-member-home-submenu">
                        <Link href={applicationUrl(isMember ? '/dashboard/learning' : '/learning')} onClick={Link === 'a' ? undefined : closeDropdown}><BookOpen aria-hidden="true"/>Course Library</Link>
                        {isMember && <Link href={applicationUrl("/dashboard/learning")} onClick={Link === 'a' ? undefined : closeDropdown}><BookOpen aria-hidden="true"/>My Learning</Link>}
                    </div>
                </details>}
                {(available(user && !user.is_admin ? '/exams/pmp/enter' : '/exam-simulator/pmp') || available('/simulators/scrum') || available('/simulators/business-analysis')) && <details className="pm-member-home-nav-group pm-member-home-exam-group" onKeyDown={closeOnEscape} onMouseLeave={closeDropdownOnMouseLeave}>
                    <summary className={isExam ? 'is-current' : undefined} aria-current={isExam ? 'page' : undefined}>
                        <ClipboardCheck className="pm-nav-icon" aria-hidden="true"/>Exams<ChevronDown className="pm-nav-chevron" size={15} aria-hidden="true"/>
                    </summary>
                    <div className="pm-member-home-submenu pm-member-home-exam-submenu">
                        {available(user && !user.is_admin ? '/exams/pmp/enter' : '/exam-simulator/pmp') && <Link href={applicationUrl(user && !user.is_admin ? '/exams/pmp/enter' : '/exam-simulator/pmp')} onClick={Link === 'a' ? undefined : closeDropdown}><Monitor aria-hidden="true"/>PMP Exam Simulator</Link>}
                        {available('/simulators/scrum') && <Link href={applicationUrl("/simulators/scrum")} onClick={Link === 'a' ? undefined : closeDropdown}><Headphones aria-hidden="true"/>Scrum Simulator</Link>}
                        {available('/simulators/business-analysis') && <span className="pm-member-home-disabled-item" aria-disabled="true" title="BA Simulator is coming soon"><ChartNoAxesColumnIncreasing aria-hidden="true"/>BA Simulator</span>}
                    </div>
                </details>}
                </>}
                {page.props.rewardPromotion && <a className="pm-header-profile-reward-badge" href={applicationUrl(pathname === '/' ? '#pm-pathway-exams-title' : '/#pm-pathway-exams-title')} aria-label={`${page.props.rewardPromotion.discountLabel} profile completion reward — view exam offers`} onClick={closeOnVisit}><Gift className="pm-nav-icon" aria-hidden="true"/>{page.props.rewardPromotion.discountLabel}</a>}
                <div className="pm-member-home-mobile-utilities" aria-label="More links">
                    <Link href={applicationUrl("/dashboard/features/career")} onClick={closeOnVisit}><BookOpen aria-hidden="true"/>Career Tools</Link>
                    <Link href={applicationUrl("/newsroom")} onClick={closeOnVisit}><Newspaper aria-hidden="true"/>Newsroom</Link>
                    <Link href={applicationUrl("/help-center")} onClick={closeOnVisit}><CircleHelp aria-hidden="true"/>Help Center</Link>
                    {isMember && <Link href={applicationUrl("/help-center/contact")} onClick={closeOnVisit}><Mail aria-hidden="true"/>Contact support</Link>}
                </div>
            </nav>
            {isMember && <div className="pm-member-home-header-actions">{actions ?? <DashboardHeader name={name} avatar={avatar} isDemo={isDemo} compact />}</div>}
            {user?.is_admin && <div className="pm-member-home-header-actions"><Link href={applicationUrl("/admin")} className="pm-member-home-admin-link">Administration</Link></div>}
            {!user && <div className="pm-member-home-header-actions pm-member-home-guest-actions">
                <Link href={applicationUrl("/login")} className="pm-member-home-guest-login">Log in</Link>
                <Link href={applicationUrl("/register")} className="pm-button pm-member-home-guest-join" aria-label={joinLabel}><span className="pm-guest-join-full" aria-hidden="true">{joinLabel}</span><span className="pm-guest-join-compact" aria-hidden="true">Join free</span></Link>
            </div>}
            <details className="pm-member-home-utility-group" onKeyDown={closeOnEscape} onMouseLeave={closeDropdownOnMouseLeave}>
                <summary aria-label="More PMwaypoint links"><Menu aria-hidden="true"/></summary>
                <div className="pm-member-home-submenu pm-member-home-utility-submenu">
                    <Link href={applicationUrl("/dashboard/features/career")} onClick={Link === 'a' ? undefined : closeDropdown}><BookOpen aria-hidden="true"/>Career Tools</Link>
                    <Link href={applicationUrl("/newsroom")} onClick={Link === 'a' ? undefined : closeDropdown}><Newspaper aria-hidden="true"/>Newsroom</Link>
                    <Link href={applicationUrl("/help-center")} onClick={Link === 'a' ? undefined : closeDropdown}><CircleHelp aria-hidden="true"/>Help Center</Link>
                    {isMember && <Link href={applicationUrl("/help-center/contact")} onClick={Link === 'a' ? undefined : closeDropdown}><Mail aria-hidden="true"/>Contact support</Link>}
                </div>
            </details>
            <button type="button" className="pm-member-home-menu-toggle" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-controls="pm-member-home-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(value => !value)}>
                {mobileOpen ? <X size={22} aria-hidden="true"/> : <Menu size={22} aria-hidden="true"/>}
            </button>
        </div>
    </header>;
}
