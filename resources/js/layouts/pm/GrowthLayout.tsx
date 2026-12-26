import { LanguageSwitcher } from '@/components/pm/LanguageSwitcher';
import { useExploreMenu } from '@/components/pm/explore-menu';
import '../../../css/pm-growth-prototype.css';
import { HomeHeader } from '@/components/home/v2/HomeHeader';
import { FooterSocial } from '@/components/pm/FooterIdentity';
import type { SiteFooterContent } from '@/types/pmp-public';
import { SiteFooter } from '@/components/pm/SiteFooter';
import { PageAvailabilityBoundary } from '@/components/availability/PageAvailabilityBoundary';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { NotificationCenterProvider } from '@/components/notifications/NotificationCenter';
import { GrowthMobileIcon } from '@/components/pm/GrowthMobileIcon';
import { applicationPrefix, applicationUrl, canonicalPath } from '@/lib/application-url';
import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, Bookmark, ChevronDown, Search, X } from 'lucide-react';
import { Suspense, createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { memberPublicLayout } from './memberPublicLayoutLoader';
import type { DashboardShellData } from '@/types/dashboard';

const primary = [
    { href: '/', label: 'Home', mobileIcon: 'home' },
    { href: '/daily-challenge', label: 'Daily Challenge', mobileIcon: 'challenge' },
    { href: '/newsroom', label: 'News & Insights', mobileIcon: 'news' },
    { href: '/community', label: 'Community', mobileIcon: 'community' },
    { href: '/learning', label: 'Courses', mobileIcon: 'book' },
    { href: '/explore-ai', label: 'AI at PMwaypoint', mobileIcon: 'spark' },
] as const;
const memberNavigation = {
    growth: '/dashboard?growth=overview',
    saved: '/dashboard?growth=saved',
    learning: '/dashboard/learning/my-learning',
    resume: '/dashboard/resume-assistant',
    interview: '/interview-preparation',
    usage: '/membership?view=usage',
    billing: '/membership?view=billing',
    plans: '/membership',
};
const popularSearches = ['AI', 'Project management', 'Career'];
export const growthTools = [
    { href: '/simulators', label: 'Exam Simulator', description: 'Prepare with realistic practice and clear feedback.' },
    { href: '/ai-resume-assistant', label: 'AI Resume Assistant', description: 'Build a clearer, stronger professional resume.' },
    { href: '/interview-preparation', label: 'AI Interview Preparation', description: 'Practice interviews and grow your confidence.' },
    { href: '/learning', label: 'AI-assisted Courses', description: 'Learn at your pace, with guidance when you need it.' },
    { href: '/events', label: 'Events', description: 'Connect with professionals at upcoming events.' },
];
type User = { id: number; name: string; is_admin?: boolean; onboarding_step?: number; email_verified_at?: string | null };
type DialogKind = 'explore' | 'search' | 'account' | null;
type Shared = { siteFooter?: SiteFooterContent; branding?: { name?: string; logo_url?: string; custom_logo?: boolean; footer_logo_url?: string; custom_footer_logo?: boolean }; auth?: { user?: User | null }; emailVerificationRequired?: boolean; growthNewsroomEnabled?: boolean; memberShell?: DashboardShellData | null };

export function growthSearchUrl(query?: URLSearchParams): string {
    return applicationPrefix() + '/search' + (query?.size ? '?' + query.toString() : '');
}

const ExploreContext = createContext<() => void>(() => {});
export function GrowthExploreButton() {
    const open = useContext(ExploreContext);
    return <button type="button" className="btn outline" aria-haspopup="dialog" onClick={open}>Explore platform</button>;
}

function Logo({ href = '/', footer = false }: { href?: string; footer?: boolean }) {
    const { branding } = usePage<Shared>().props;
    const logo = footer && branding?.custom_footer_logo ? branding.footer_logo_url : (branding?.custom_logo ? branding.logo_url : null);
    const name = branding?.name ?? 'PMwaypoint';
    return <Link className="logo" href={applicationUrl(href)} aria-label={name}>
        {logo ? <img className="growth-brand-image" src={logo} alt="" /> : name !== 'PMwaypoint' ? name : <>PM<i>waypoint</i></>}
    </Link>;
}
function MenuDialog({ title, children, onClose, explore = false, closeLabel='Close' }: { title: string; children: ReactNode; onClose: () => void; explore?: boolean; closeLabel?:string }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    useEffect(() => {
        const node = dialog.current;
        if (node && !node.open) {
            node.showModal();
            node.querySelector<HTMLElement>('[data-growth-dialog-autofocus]')?.focus();
        }
        return () => { if (node?.open) node.close(); };
    }, []);
    const dismiss = () => {
        // Close while attached so the browser returns focus to the original trigger.
        dialog.current?.close();
        onClose();
    };
    return <dialog ref={dialog} className={`growth-dialog modal${explore ? ' pm-prototype-member-explore' : ''}`} aria-labelledby={titleId} onCancel={e => { e.preventDefault(); dismiss(); }}
        onClick={event => { if (event.target === event.currentTarget) { const b = event.currentTarget.getBoundingClientRect(); if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dismiss(); } }}>
        <div className="between growth-dialog-heading"><h3 id={titleId}>{title}</h3><button type="button" className="icon" aria-label={closeLabel} onClick={dismiss}><X className="ico" />{explore && <GrowthMobileIcon name="close" className="ico pm-mobile-explore-close" />}</button></div>
        <div className="growth-dialog-body">{children}</div>
    </dialog>;
}

export function GrowthLayout({ children, mainClassName, headerOnly = false, authFlow = false }: { children: ReactNode; mainClassName?: string; headerOnly?: boolean; authFlow?: boolean }) {
    const page = usePage<Shared>();
    const { auth, growthNewsroomEnabled, emailVerificationRequired } = page.props;
    const user = auth?.user;
    const member = Boolean(user && !user.is_admin && (user.onboarding_step ?? 0) >= 3 && (!emailVerificationRequired || user.email_verified_at));
    const { available } = usePageVisibility();
    const isVisible = (href: string) => available(href) && (!href.startsWith('/newsroom') || growthNewsroomEnabled !== false);
    const path = canonicalPath(page.url.split(/[?#]/)[0]).replace(/\/+$/, '') || '/';
    const isActive = (href: string) => path === href
        || (href !== '/' && path.startsWith(`${href}/`))
        || (href === '/daily-challenge' && /^\/(?:scenarios|dashboard\/daily-challenge)(?:\/|$)/.test(path))
        || (href === '/community' && /^\/(?:posts|saved-posts)(?:\/|$)/.test(path))
        || (href === '/learning' && /^\/(?:dashboard\/learning|saved-courses)(?:\/|$)/.test(path));
    const [open, setOpen] = useState<DialogKind>(null);
    const homeHref = '/';
    const close = () => setOpen(null);
    const openExplore = () => setOpen('explore');
    useEffect(() => { setOpen(null); }, [page.url]);
    const footerLink = (href: string, label: string) => isVisible(href) ? <Link key={href} href={applicationUrl(href)}>{label}</Link> : null;
    const profileHref = user ? '/settings/profile?view=owner' : '/login';
    const initials = user?.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    const body = headerOnly ? children : <main id="growth-main" className={mainClassName} tabIndex={-1}>{children}</main>;
    const plansHref = member ? memberNavigation.plans : '/pricing';
    const {banner:menuCopy,entries:exploreLinks} = useExploreMenu(member);
    // Both functions are already available in the app; do not repeat the prototype’s “Coming soon” status.
    const moreTools = growthTools.filter(x => ['/simulators', '/events'].includes(x.href) && isVisible(x.href));
    const dialogs = <>
        {open === 'explore' && <MenuDialog title={menuCopy.title} onClose={close} explore closeLabel={menuCopy.closeLabel}>
            <div className="grid g2 growth-explore-grid">{exploreLinks.filter(x => isVisible(x.href) && (x.href !== '/contact?view=support' || isVisible('/help-center'))).map(({ href, title, description, glyph, iconImage }) =>
                <Link className="card row" key={href} href={applicationUrl(href)} onClick={close}>
                    {iconImage?<img src={iconImage} width={20} height={20} alt="" className="pm-explore-upload-icon"/>:<GrowthMobileIcon name={glyph} />}<div><b>{title}</b><p className="small">{description}</p></div>
                </Link>)}</div>
            {moreTools.length > 0 && <><div className="line" /><h4>{menuCopy.extraTitle}</h4><div className="stack growth-dialog-body">
                {moreTools.map(x => <Link className="between" key={x.href} href={applicationUrl(x.href)} onClick={close}><span>{x.href==='/events'?menuCopy.eventsLabel:menuCopy.examLabel}</span><ArrowRight className="ico" aria-hidden="true" /></Link>)}
            </div></>}
        </MenuDialog>}
        {open === 'search' && <MenuDialog title="Search PMwaypoint" onClose={close}>
            <form className="stack" action={growthSearchUrl()} method="get">
                <label className="sr-only" htmlFor="growth-quick-search">Search PMwaypoint</label>
                <input id="growth-quick-search" type="search" name="q" placeholder="Search challenges, articles, posts and people…" required maxLength={100} data-growth-dialog-autofocus />
                <button type="submit" className="btn">Search</button>
            </form>
            <div className="line" /><p>Popular searches</p><div className="chiprow growth-popular-searches">
                {popularSearches.map(query => <Link className="tag" key={query} href={growthSearchUrl(new URLSearchParams({ q: query }))} onClick={close}>{query}</Link>)}
            </div>
        </MenuDialog>}
        {open === 'account' && member && user && <MenuDialog title="Your account" onClose={close}>
            <div className="row author"><span className="avatar" aria-hidden="true">{initials}</span><strong>{user.name}</strong></div><div className="line" />
            <div className="stack growth-account-links">{[
                [profileHref, 'My profile'], [memberNavigation.growth, 'My Growth'], [memberNavigation.resume, 'AI Resume Builder'],
                [memberNavigation.interview, 'AI Interview Prep'], [memberNavigation.learning, 'My Learning'], [memberNavigation.usage, 'AI Usage'],
                [memberNavigation.saved, 'Saved content'], ['/settings/account', 'Account settings'], ['/settings/profile?tab=privacy', 'Privacy'],
                [plansHref, 'Compare plans'], [memberNavigation.billing, 'Billing'], ['/help-center', 'Help & complaints'],
            ].map(([href, label]) => isVisible(href) && <Link key={href} href={applicationUrl(href)} onClick={close}>{label}</Link>)}
                <Link as="button" href={applicationUrl('/logout')} method="post" className="btn outline" onClick={close}>Sign out</Link>
            </div>
        </MenuDialog>}
    </>;
    // Keep the Growth presentation scoped to the content, not the shared controls.
    // The member shell already owns main, header, sidebar, footer and notification state.
    if (member && page.props.memberShell && !authFlow && !headerOnly) {
        const MemberDashboardLayout = memberPublicLayout();
        return <Suspense fallback={<div role="status" className="pm-page-shell">Loading workspace...</div>}>
            <MemberDashboardLayout dashboard={page.props.memberShell} fullWidth unifiedSearch>
                <ExploreContext.Provider value={openExplore}>
                    <div className="growth-ui pm-member-growth-content"><div className={`pm-member-page-surface ${mainClassName ?? ""}`}>{children}</div>{dialogs}</div>
                </ExploreContext.Provider>
            </MemberDashboardLayout>
        </Suspense>;
    }
    // Keep the PM shell's
    // global control styles outside the independently styled Growth content.
    // Guest sign-in, sign-up and password screens share this public header and
    // footer; authenticated auth/onboarding steps keep the account header below.
    if (!user) {
        const chromeHost = 'pm-app pm-page-shell pm-home-v2-shell pm-guest-public-shell pm-growth-chrome-host';
        return <NotificationCenterProvider><ExploreContext.Provider value={openExplore}>
            <div className="pm-page-shell pm-growth-public-frame">
                <PageAvailabilityBoundary />
                <a className="growth-skip" href="#growth-main">Skip to content</a>
                <div className={chromeHost}><HomeHeader homepageChrome unifiedSearchHref={growthSearchUrl()} /></div>
                <div className="growth-ui">{body}{dialogs}</div>
                <div className={chromeHost + ' pm-growth-footer-host'}><SiteFooter homepageChrome /></div>
            </div>
        </ExploreContext.Provider></NotificationCenterProvider>;
    }
    return <NotificationCenterProvider><ExploreContext.Provider value={openExplore}><div className="growth-ui">
        <PageAvailabilityBoundary />
        <a className="growth-skip" href="#growth-main">Skip to content</a>
        <header className="nav growth-expanded-nav" aria-label="PMwaypoint">
            <div className="wrap">
                <Logo href={homeHref} />
                <nav className="navlinks" aria-label="Main navigation">
                    {primary.filter(({ href }) => isVisible(href)).map(({ href, label }) => <Link key={href} className={`${isActive(href) ? 'active' : ''}${href === '/' ? ' home-link' : ''}`} aria-current={isActive(href) ? (path === href ? 'page' : 'location') : undefined} href={applicationUrl(href === '/' ? homeHref : href)} onClick={close}>{label}</Link>)}
                    <button type="button" aria-haspopup="dialog" onClick={openExplore}>{menuCopy.headerLabel} <ChevronDown className="ico" aria-hidden="true" /></button>
                </nav>
                <div className="actions">
                    <LanguageSwitcher/>
                    <button type="button" className="icon" aria-label="Search" aria-haspopup="dialog" onClick={() => setOpen('search')}><Search className="ico" /></button>
                    {member && isVisible('/dashboard?growth=saved') && <span className="desktoponly"><Link className="icon" href={applicationUrl('/dashboard?growth=saved')} aria-label="Saved content"><Bookmark className="ico" /></Link></span>}
                    {member ? <><NotificationBell />
                        <button type="button" className="avatar growth-account" aria-label="Account menu" aria-haspopup="dialog" onClick={() => setOpen('account')}>{initials}</button></>
                        : user?.is_admin ? <Link className="btn" href={applicationUrl('/admin')}>Administration</Link>
                        : <div className="row growth-auth-actions"><Link className="btn outline" href={applicationUrl('/login')}>Sign in</Link><Link className="btn" href={applicationUrl('/register')}>Join free</Link></div>}
                </div>
            </div>
        </header>
        <nav className="mobilebar" aria-label="Mobile navigation">
            {primary.filter(({ href }) => isVisible(href)).map(({ href, label, mobileIcon }) => <Link key={href} className={isActive(href) ? 'active' : ''} aria-current={isActive(href) ? (path === href ? 'page' : 'location') : undefined} aria-label={href === '/explore-ai' ? label : undefined} href={applicationUrl(href === '/' ? homeHref : href)} onClick={close}><GrowthMobileIcon name={mobileIcon} />{href === '/daily-challenge' ? 'Challenge' : href === '/newsroom' ? 'News' : href === '/explore-ai' ? 'AI' : label}</Link>)}
            <button type="button" aria-haspopup="dialog" aria-expanded={open === 'explore'} onClick={openExplore}><GrowthMobileIcon name="more" />{menuCopy.moreLabel}</button>
        </nav>
        {body}
        <footer className="footer">
            <div className="wrap">
                <div><Logo href={homeHref} footer /><p>Get better. Every day.</p><p className="small">A professional growth platform, built for lifelong learning.</p>{page.props.siteFooter?.show_social && <FooterSocial content={page.props.siteFooter} compact/>}</div>
                <div><h4>Explore</h4>{primary.slice(1).map(({ href, label }) => footerLink(href, label))}</div>
                <div><h4>Your growth</h4>
                    {footerLink(member ? memberNavigation.growth : '/login', 'My Growth')}
                    {member && footerLink(memberNavigation.learning, 'My Learning')}
                    {member && footerLink(profileHref, 'My profile')}
                    {footerLink(member ? memberNavigation.resume : '/ai-resume-assistant', 'AI Resume Builder')}
                    {footerLink(memberNavigation.interview, 'AI Interview Prep')}
                    {member && footerLink(memberNavigation.usage, 'AI Usage')}
                    {footerLink(plansHref, 'Compare plans')}
                    {member && footerLink(memberNavigation.billing, 'Billing & plan management')}
                </div>
                <div><h4>Support</h4>{footerLink('/help-center', 'Help & complaints')}{footerLink('/terms', 'Terms of use')}{footerLink('/privacy', 'Privacy policy')}{footerLink('/refund-policy', 'Refunds & cancellations')}{footerLink('/how-to-purchase', 'How to purchase')}</div>
            </div>
            <div className="wrap growth-copyright">© {new Date().getFullYear()} PMwaypoint</div>
        </footer>
        {dialogs}
    </div></ExploreContext.Provider></NotificationCenterProvider>;
}
