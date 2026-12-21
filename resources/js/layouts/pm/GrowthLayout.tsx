import '../../../css/pm-growth-prototype.css';
import { HomeHeader } from '@/components/home/v2/HomeHeader';
import { SiteFooter } from '@/components/pm/SiteFooter';
import { PageAvailabilityBoundary } from '@/components/availability/PageAvailabilityBoundary';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { NotificationCenterProvider } from '@/components/notifications/NotificationCenter';
import { applicationPrefix, applicationUrl, canonicalPath } from '@/lib/application-url';
import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, Bookmark, ChevronDown, Ellipsis, Home, Newspaper, Search, Sprout, UsersRound, X, Zap } from 'lucide-react';
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';

const primary = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/daily-challenge', label: 'Daily Challenge', icon: Zap },
    { href: '/newsroom', label: 'News & Insights', icon: Newspaper },
    { href: '/community', label: 'Community', icon: UsersRound },
];
export const growthTools = [
    { href: '/simulators', label: 'Exam Simulator', description: 'Prepare with realistic practice and clear feedback.' },
    { href: '/ai-resume-assistant', label: 'AI Resume Assistant', description: 'Build a clearer, stronger professional resume.' },
    { href: '/interview-preparation', label: 'AI Interview Preparation', description: 'Practice interviews and grow your confidence.' },
    { href: '/learning', label: 'AI-assisted Courses', description: 'Learn at your pace, with guidance when you need it.' },
    { href: '/events', label: 'Events', description: 'Connect with professionals at upcoming events.' },
];
type User = { id: number; name: string; is_admin?: boolean; onboarding_step?: number; email_verified_at?: string | null };
type DialogKind = 'explore' | 'search' | 'account' | null;
type Shared = { branding?: { name?: string; logo_url?: string; custom_logo?: boolean; footer_logo_url?: string; custom_footer_logo?: boolean }; auth?: { user?: User | null }; emailVerificationRequired?: boolean; growthNewsroomEnabled?: boolean };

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
function MenuDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    useEffect(() => {
        const node = dialog.current;
        if (node && !node.open) node.showModal();
        return () => { if (node?.open) node.close(); };
    }, []);
    return <dialog ref={dialog} className="growth-dialog modal" aria-labelledby={titleId} onCancel={onClose}
        onClick={event => { if (event.target === event.currentTarget) { const b = event.currentTarget.getBoundingClientRect(); if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) onClose(); } }}>
        <div className="between"><h3 id={titleId}>{title}</h3><button type="button" className="icon" aria-label="Close" onClick={onClose}><X className="ico" /></button></div>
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
    const isActive = (href: string) => path === href || (href !== '/' && path.startsWith(`${href}/`)) || (href === '/daily-challenge' && (/^\/(?:scenarios|dashboard\/daily-challenge)(?:\/|$)/).test(path));
    const [open, setOpen] = useState<DialogKind>(null);
    const homeHref = '/';
    const close = () => setOpen(null);
    const openExplore = () => setOpen('explore');
    useEffect(() => { setOpen(null); }, [page.url]);
    const footerLink = (href: string, label: string) => isVisible(href) ? <Link key={href} href={applicationUrl(href)}>{label}</Link> : null;
    const profileHref = user ? `/members/${user.id}` : '/login';
    const initials = user?.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    const body = headerOnly ? children : <main id="growth-main" className={mainClassName} tabIndex={-1}>{children}</main>;
    const dialogs = <>
        {open === 'explore' && <MenuDialog title="Explore PMwaypoint" onClose={close}>
            <div className="grid g2">{[
                { href: '/newsroom', label: 'News & Insights', verb: 'Discover', icon: Newspaper },
                { href: '/daily-challenge', label: 'Daily Challenge', verb: 'Practice', icon: Zap },
                { href: '/community', label: 'Community', verb: 'Connect', icon: UsersRound },
                { href: member ? '/dashboard?growth=overview' : '/login', label: 'Your personal workspace', verb: 'My Growth', icon: Sprout },
            ].filter(x => isVisible(x.href)).map(({ href, label, verb, icon: Icon }) => <Link className="card" key={href} href={applicationUrl(href)} onClick={close}><Icon className="ico violet" /><h4>{verb}</h4><p>{label}</p></Link>)}</div>
            <div className="line" /><h4>More ways to grow</h4><div className="stack growth-dialog-body">
                {growthTools.filter(x => isVisible(x.href)).map(x => <Link className="between" key={x.href} href={applicationUrl(x.href)} onClick={close}><span>{x.label}</span><ArrowRight className="ico" /></Link>)}
            </div>
        </MenuDialog>}
        {open === 'search' && <MenuDialog title="Search PMwaypoint" onClose={close}>
            <form className="stack" action={growthSearchUrl()} method="get">
                <label className="sr-only" htmlFor="growth-quick-search">Search PMwaypoint</label>
                <input id="growth-quick-search" type="search" name="q" placeholder="Search challenges, articles, posts and people…" required maxLength={100} autoFocus />
                <button type="submit" className="btn">Search</button>
            </form>
        </MenuDialog>}
        {open === 'account' && user && <MenuDialog title="Your account" onClose={close}>
            <div className="row author"><span className="avatar">{initials}</span><strong>{user.name}</strong></div><div className="line" />
            <div className="stack">{[[profileHref,'My profile'],['/dashboard?growth=overview','My Growth'],['/dashboard?growth=saved','Saved content'],['/settings/account','Account settings'],['/settings/profile?tab=privacy','Privacy'],['/membership','Membership'],['/help-center','Help & support']].map(([href,label]) => footerLink(href,label))}
                <Link as="button" href={applicationUrl('/logout')} method="post" className="btn ghost">Sign out</Link>
            </div>
        </MenuDialog>}
    </>;
    // Auth and signed-in spaces retain their own navigation. Keep the PM shell's
    // global control styles outside the independently styled Growth content.
    if (!user && !authFlow) {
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
        <header className="nav" aria-label="PMwaypoint">
            <div className="wrap">
                <Logo href={homeHref} />
                <nav className="navlinks" aria-label="Main navigation">
                    {primary.filter(({ href }) => isVisible(href)).map(({ href, label }) => <Link key={href} className={`${isActive(href) ? 'active' : ''}${href === '/' ? ' home-link' : ''}`} aria-current={isActive(href) ? (path === href ? 'page' : 'location') : undefined} href={applicationUrl(href === '/' ? homeHref : href)} onClick={close}>{label}</Link>)}
                    <button type="button" aria-haspopup="dialog" onClick={openExplore}>Explore <ChevronDown className="ico" aria-hidden="true" /></button>
                </nav>
                <div className="actions">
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
            {primary.filter(({ href }) => isVisible(href)).map(({ href, label, icon: Icon }) => <Link key={href} className={isActive(href) ? 'active' : ''} aria-current={isActive(href) ? 'location' : undefined} href={applicationUrl(href === '/' ? homeHref : href)} onClick={close}><Icon className="ico" aria-hidden="true" />{href === '/daily-challenge' ? 'Challenge' : href === '/newsroom' ? 'News' : label}</Link>)}
            <button type="button" aria-haspopup="dialog" onClick={openExplore}><Ellipsis className="ico" />More</button>
        </nav>
        {body}
        <footer className="footer">
            <div className="wrap">
                <div><Logo href={homeHref} footer /><p>Get better. Every day.</p><p className="small">A professional growth platform, built for lifelong learning.</p></div>
                <div><h4>Explore</h4>{primary.slice(1).map(({ href, label }) => footerLink(href, label))}</div>
                <div><h4>Your growth</h4>{footerLink(member ? '/dashboard?growth=overview' : '/login', 'My Growth')}{footerLink(profileHref, 'My profile')}{footerLink(member ? '/membership' : '/pricing?view=membership', 'Membership')}</div>
                <div><h4>Support</h4>{footerLink('/help-center', 'Help Center')}{footerLink('/privacy', 'Privacy policy')}{footerLink('/terms', 'Terms of use')}</div>
            </div>
            <div className="wrap growth-copyright">© {new Date().getFullYear()} PMwaypoint</div>
        </footer>
        {dialogs}
    </div></ExploreContext.Provider></NotificationCenterProvider>;
}
