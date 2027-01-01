import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { NotificationCenterProvider } from '@/components/notifications/NotificationCenter';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { Head, Link, usePage } from '@inertiajs/react';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Database, ExternalLink, Flag, House, LayoutDashboard, LogOut, Menu, PanelTop, ClipboardCheck, Gift, Route, Image, Settings2, CalendarDays, X, BookOpen, Heart, MessageSquareMore, Search, Award, History, Newspaper, ToggleRight } from 'lucide-react';
import { aiManagementGroupFor, aiManagementGroups, aiSettingsLinks, aiWorkspaceLinks, canSeeRequestAllowances, requestAllowanceDestination } from '@/components/admin/ai/workspace-navigation';
import { Brand } from '@/components/pm/Brand';
import { CourseReturnLink } from '@/components/admin/CourseReturnLink';
import { CompactWorkspaceHeader } from '@/components/pm/CompactWorkspaceHeader';
import { Avatar } from '@/components/pm/Avatar';
import { homepageSections, type HomepageSection, type HomepageSectionVisibility } from '@/components/admin/homepage-sections';
import { pmpPublicSections } from '@/components/admin/pmp-public-sections';
import type { PmpPublicSection } from '@/types/pmp-public';
import { dropdownGroups, navigationGroups } from '@/components/admin/catalog-groups';

type Props = {
    title: string;
    subtitle?: string;
    children: ReactNode;
    active: string;
    selectedHomeSection?: HomepageSection;
    onSelectHomeSection?: (section: HomepageSection) => void;
    homepageVisibility?: HomepageSectionVisibility;
    selectedCatalogCategory?: string;
    selectedDailySection?: string;
    selectedTrendSection?: string;
    selectedDailyTab?: string;
    selectedPmpSection?: PmpPublicSection;
    onSelectPmpSection?: (section: PmpPublicSection) => void;
    pmpVisibility?: Record<PmpPublicSection, boolean>;
    headingAction?: ReactNode;
    breadcrumb?: string[];
    topbarAction?: ReactNode;
    dashboardHeader?: { pendingReviews: number };
    insightsMode?: boolean;
};

// Keep navigation UI state when the frame is rebuilt, such as after visiting a public page,
// independently of the document scroll position.
const adminDrawerMedia = '(max-width: 58rem)';

const adminSidebarState = {
    scrollTop: 0,
    groups: { daily: false, workspace: false, home: false, master: false, navigation: false, pmp: false, achievements: false, learning: false, settings: false },
};

const publicPageControls = [
    { title: 'About PMwaypoint', href: '/admin/public-pages/about' },
    { title: 'Daily Challenge page', href: '/admin/public-pages/daily-challenge' },
    { title: 'Newsroom page', href: '/admin/public-pages/newsroom' },
    { title: 'Insights page', href: '/admin/public-pages/insights' },
    { title: 'Community page', href: '/admin/public-pages/community-public' },
    { title: 'Member Directory', href: '/admin/public-pages/member-directory' },
    { title: 'Public Search', href: '/admin/public-pages/public-search' },
    { title: 'Discover PM', href: '/admin/public-pages/discover-pm-public' },
    { title: 'Explore popup', href: '/admin/public-pages/explore-menu' },
    { title: 'AI at PMwaypoint', href: '/admin/public-pages/explore-ai' },
    { title: 'Public AI Resume Builder', href: '/admin/public-pages/ai-resume-assistant' },
    { title: 'Compare Plans', href: '/admin/public-pages/compare-plans' },
    { title: 'Policy Centre', href: '/admin/public-pages/policy-centre' },
    { title: 'Cookies & local data', href: '/admin/public-pages/browser-data' },
    { title: 'Refund Policy', href: '/admin/public-pages/refund-policy' },
    { title: 'Payment & access', href: '/admin/public-pages/how-to-purchase' },
    { title: 'Help & Complaints', href: '/admin/public-pages/public-support' },
    { title: 'Help guide content', href: '/admin/public-pages/help-guides' },
    { title: 'Exam simulator catalogue', href: '/admin/public-pages/simulator-catalog' },
    { title: 'Simulator previews', href: '/admin/public-pages/simulator-previews' },
    { title: 'Coming Soon sections', href: '/admin/public-pages/launch-content' },
] as const;

/**
 * Shows a table's rows as labelled cards whenever its columns do not fit the space it has,
 * which depends on the sidebar and window size rather than on the device.
 */
function useStackableTables(root: HTMLElement | null) {
    if (!root) return;
    const fit = () => root.querySelectorAll<HTMLTableElement>('table:not(.pm-moderation-table)').forEach(table => {
        const headings = Array.from(table.tHead?.rows[table.tHead.rows.length - 1]?.cells ?? [], cell => cell.textContent?.trim() ?? '');
        const space = table.parentElement?.clientWidth ?? 0;
        if (!headings.length || !space) return;
        table.querySelectorAll<HTMLTableRowElement>(':scope > tbody > tr').forEach(row => Array.from(row.cells).forEach((cell, index) => {
            const text = cell.colSpan > 1 ? '' : headings[index] ?? '';
            if (cell.dataset.label !== text) cell.dataset.label = text;
        }));
        table.classList.remove('pm-stack-table');
        // About 7.5rem per column keeps words and status labels whole.
        table.classList.toggle('pm-stack-table', space < Math.max(400, headings.length * 120) || table.scrollWidth > space + 1);
    });
    fit();
    const changes = new MutationObserver(fit);
    changes.observe(root, { childList: true, subtree: true });
    const sizes = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    sizes?.observe(root);
    return () => { changes.disconnect(); sizes?.disconnect(); };
}

type FrameProps = Omit<Props, 'title' | 'subtitle' | 'headingAction' | 'topbarAction'>;
const AdminFrameContext = createContext<((frame: Omit<FrameProps, 'children'>) => void) | null>(null);

/**
 * The sidebar and top bar, kept mounted by Inertia while the page inside changes, so opening
 * another tab or page replaces only the content. Each page describes itself through AdminLayout.
 */
export function AdminShell({ children }: { children?: ReactNode }) {
    const [frame, setFrame] = useState<Omit<FrameProps, 'children'>>({ active: '' });
    return <AdminFrameContext.Provider value={setFrame}><AdminFrame {...frame}>{children}</AdminFrame></AdminFrameContext.Provider>;
}

/** One admin page: tells the frame what to highlight and draws the heading and content. */
export function AdminLayout({ title, subtitle, headingAction, topbarAction, children, ...frame }: Props) {
    const setFrame = useContext(AdminFrameContext);
    // Runs after every render, because pages pass their current handlers and counts.
    useLayoutEffect(() => setFrame?.(frame));
    const { access } = useAdminAccess();
    const { active, breadcrumb, selectedHomeSection, selectedCatalogCategory, selectedPmpSection } = frame;
    const aiGroup = adminAiGroup(frame);
    const sectionLabel = homepageSections.find(section => section.key === selectedHomeSection)?.name;
    const catalogLabel = selectedCatalogCategory === 'admin_role' && breadcrumb?.at(-1) === 'Roles' ? undefined : [...dropdownGroups, ...navigationGroups].find(group => group.key === selectedCatalogCategory)?.label;
    const pmpLabel = active === '/admin/exam-simulator/pmp' ? pmpPublicSections.find(section => section.key === selectedPmpSection)?.title : undefined;
    const page = <>
        <Head title={`${title} · PMwaypoint Admin`} />
        <CourseReturnLink />
        <div className="pm-admin-breadcrumb-row">
        <div className="pm-admin-breadcrumb">{breadcrumb ? breadcrumb.map((item, index) => <span key={item}>{index > 0 && <span aria-hidden="true"> / </span>}{index === breadcrumb.length - 1 ? <strong>{item}</strong> : item}</span>) : <><span>PMwaypoint</span><span aria-hidden="true">/</span><span>Administration</span><span aria-hidden="true">/</span><strong>{title}</strong></>}
            {(sectionLabel || catalogLabel || pmpLabel) && <><span aria-hidden="true">/</span><span>{sectionLabel || catalogLabel || pmpLabel}</span></>}
        </div>
            {access?.unrestricted !== false && aiGroup && active !== aiGroup.href && <Link href={applicationUrl(aiGroup.href)} className="pm-ai-management-back">Back to {aiGroup.title}</Link>}
            {topbarAction}
        </div>
        <div className="pm-admin-page-heading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{headingAction}</div>
        {children}
    </>;
    return setFrame ? page : <AdminFrame {...frame}>{page}</AdminFrame>;
}

function adminAiGroup({ active, selectedDailySection, selectedDailyTab }: Pick<Props, 'active' | 'selectedDailySection' | 'selectedDailyTab'>) {
    const isDaily = active.startsWith('/admin/ai/daily-challenge/workspace');
    return aiManagementGroupFor(active === '/admin/ai/course-assistant-settings' ? '' : active, isDaily && selectedDailySection === "setup" && selectedDailyTab === "ai");
}

function AdminFrame({ children, active, selectedHomeSection, onSelectHomeSection, homepageVisibility, selectedCatalogCategory, selectedDailySection, selectedDailyTab, selectedPmpSection, onSelectPmpSection, pmpVisibility, dashboardHeader, insightsMode = false }: FrameProps) {
    const { auth } = usePage<{ auth?: { user?: { name?: string } | null } }>().props;
    const { access, can } = useAdminAccess();
    const delegated = access?.unrestricted === false;
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchValue, setSearchValue] = useState('');
    const [profileOpen, setProfileOpen] = useState(false);
    const [publicContentOpen, setPublicContentOpen] = useState(active.startsWith('/admin/public-pages/'));
    useEffect(() => { if (active.startsWith('/admin/public-pages/')) setPublicContentOpen(true); }, [active]);
    const fullQuickLinks = [
        { title: 'Overview', href: '/admin' },
        { title: 'Reaction icons', href: '/admin/reaction-icons' },
        { title: 'Community moderation', href: '/admin/post-reports' },
        { title: 'Audit Log', href: '/admin/audit-log' },
        { title: 'Daily Challenge', href: '/admin/ai/daily-challenge/workspace' },
        ...aiManagementGroups.filter(item => item.key !== 'overview').map(item => ({ title: `AI: ${item.title}`, href: item.href })),
        ...aiSettingsLinks,
        ...aiWorkspaceLinks,
        { title: 'Resume templates', href: '/admin/resume-templates' },
        { title: 'Interview preparation', href: '/admin/interview-preparation' },
        { title: 'Course library', href: '/admin/learning/courses' },
        { title: 'Bulk upload', href: '/admin/learning/courses/import' },
        { title: 'Browse Courses control', href: '/admin/learning/courses/catalog-settings' },
        { title: 'Community events', href: '/admin/events' },
        { title: 'Achievements & badges', href: '/admin/achievements' },
        { title: 'Manage rewards', href: '/admin/profile-rewards' },
        { title: 'Homepage control', href: '/admin/homepage' },
        { title: 'Site branding', href: '/admin/branding' },
        { title: 'Coming soon', href: '/admin/coming-soon' },
        { title: 'Module control', href: '/admin/module-control' },
        { title: 'Page visibility', href: '/admin/page-visibility' },
        ...publicPageControls,
        { title: 'Newsletter', href: '/admin/newsletter' },
        { title: 'Terms and Conditions', href: '/admin/legal/terms' },
        { title: 'Privacy Policy', href: '/admin/legal/privacy' },
        { title: 'Membership overview', href: '/admin/membership-overview' },
        { title: 'Plans & pricing', href: '/admin/membership-validity?view=plans' },
        { title: 'Module access', href: '/admin/module-access' },
        { title: 'Member memberships', href: '/admin/membership-validity?view=members' },
        { title: 'Payments & orders', href: '/admin/membership-payments' },
        { title: 'Membership settings', href: '/admin/membership-settings' },
        { title: 'PMP questions', href: '/admin/exam-simulator/pmp/questions' },
        { title: 'Master data', href: '/admin/master-data' },
        { title: 'Support requests', href: '/admin/support-requests' },
        { title: 'Navigation control', href: '/admin/navigation' },
        { title: 'Footer control', href: '/admin/footer' },
        { title: 'PMP public page', href: '/admin/exam-simulator/pmp' },
        { title: 'Access Roles & Permissions', href: '/admin/staff-access' },
        { title: 'Staff Users', href: '/admin/staff-users' },
        { title: 'Roles (Master Data)', href: '/admin/master-data/roles' },
    ];
    const quickLinks = delegated ? access?.navigation ?? [] : fullQuickLinks;
    const isDaily = active.startsWith('/admin/ai/daily-challenge/workspace');
    const [dailyOpen, setDailyOpen] = useState(() => isDaily || adminSidebarState.groups.daily);
    const isAchievements = active.startsWith('/admin/achievements');
    const [achievementsOpen, setAchievementsOpen] = useState(() => isAchievements || adminSidebarState.groups.achievements);
    const isHomepage = active === '/admin/homepage';
    const isMaster = active === '/admin/master-data' || active === '/admin/master-data/roles';
    const isBranding = active === '/admin/branding';
    const isNavigation = active === '/admin/navigation' || active === '/admin/footer' || active === '/admin/page-visibility';
    const isPmp = active === '/admin/exam-simulator/pmp';
    const isPmpBank = active === '/admin/exam-simulator/pmp/questions';
    const isCourseAi = active === '/admin/ai/course-assistant-settings';
    const aiGroup = adminAiGroup({ active, selectedDailySection, selectedDailyTab });
    const isAiWorkspace = !!aiGroup;
    const [workspaceOpen, setWorkspaceOpen] = useState(() => isAiWorkspace || adminSidebarState.groups.workspace);
    const isCatalogSettings = active === '/admin/learning/courses/catalog-settings';
    const isBulkUpload = active.startsWith('/admin/learning/courses/import');
    const isCourseLibrary = active.startsWith('/admin/learning/courses') && !isCatalogSettings && !isBulkUpload;
    const isAiCourses = active === '/admin/learning/ai-courses' || active.startsWith('/admin/learning/ai-courses/');
    const isAiCourseAll = active === '/admin/learning/ai-courses/all' || /^\/admin\/learning\/ai-courses\/\d+(?:\/|$)/.test(active);
    const isAiCourseCreate = active === '/admin/learning/ai-courses/create';
    const isAiCourseReview = active === '/admin/learning/ai-courses/review';
    const isAiCourseReleases = active === '/admin/learning/ai-courses/releases';
    const isAiCourseAnalytics = active === '/admin/learning/ai-courses/analytics';
    const isLearning = isCourseLibrary || isBulkUpload || isCourseAi || isAiCourses;
    const [learningOpen, setLearningOpen] = useState(() => isLearning || adminSidebarState.groups.learning);
    const [homeOpen, setHomeOpen] = useState(() => isHomepage || adminSidebarState.groups.home);
    const [masterOpen, setMasterOpen] = useState(() => isMaster || adminSidebarState.groups.master);
    const [navOpen, setNavOpen] = useState(() => isNavigation || adminSidebarState.groups.navigation);
    const [pmpOpen, setPmpOpen] = useState(() => isPmp || adminSidebarState.groups.pmp);
    const isSettings = active === '/admin/staff-access' || active === '/admin/staff-users';
    const [settingsOpen, setSettingsOpen] = useState(() => isSettings || adminSidebarState.groups.settings);
    const [mobileOpen, setMobileOpen] = useState(false);
    const sidebarRef = useRef<HTMLElement>(null);
    const mobileTriggerRef = useRef<HTMLButtonElement>(null);
    const drawerCloseRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const media = window.matchMedia(adminDrawerMedia);
        const onResize = () => {
            if (!media.matches) {
                setMobileOpen(false);
                requestAnimationFrame(() => {
                    if (sidebarRef.current) sidebarRef.current.scrollTop = adminSidebarState.scrollTop;
                });
            }
        };
        media.addEventListener('change', onResize);
        return () => media.removeEventListener('change', onResize);
    }, []);

    useEffect(() => {
        if (!mobileOpen) return;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        drawerCloseRef.current?.focus();
        function onKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                event.preventDefault();
                setMobileOpen(false);
            } else if (event.key === 'Tab') {
                const controls = Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])
                    .filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
                const first = controls[0];
                const last = controls[controls.length - 1];
                if (!first || !last) return;
                const focused = document.activeElement;
                if (!sidebarRef.current?.contains(focused) || (event.shiftKey ? focused === first : focused === last)) {
                    event.preventDefault();
                    (event.shiftKey ? last : first).focus();
                }
            }
        }
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = previousOverflow;
            if (window.matchMedia(adminDrawerMedia).matches) mobileTriggerRef.current?.focus();
        };
    }, [mobileOpen]);

    useLayoutEffect(() => {
        adminSidebarState.groups = { daily: dailyOpen, workspace: workspaceOpen, home: homeOpen, master: masterOpen, navigation: navOpen, pmp: pmpOpen, achievements: achievementsOpen, learning: learningOpen, settings: settingsOpen };
    }, [dailyOpen, workspaceOpen, homeOpen, masterOpen, navOpen, pmpOpen, achievementsOpen, learningOpen, settingsOpen]);

    useLayoutEffect(() => {
        const sidebar = sidebarRef.current;
        if (sidebar && !window.matchMedia(adminDrawerMedia).matches) {
            sidebar.scrollTop = adminSidebarState.scrollTop;
        }
    }, []);

    function rememberSidebarPosition() {
        const sidebar = sidebarRef.current;
        // Mobile uses a separate, collapsible navigation surface. Its zero
        // scroll position must not overwrite the desktop sidebar position.
        if (sidebar && !window.matchMedia(adminDrawerMedia).matches) {
            adminSidebarState.scrollTop = sidebar.scrollTop;
        }
    }

    // Both catalog areas reuse one Inertia page; expand the matching group on route changes.
    useEffect(() => {
        setMobileOpen(false);
        if (isDaily) setDailyOpen(true);
        if (isAchievements) setAchievementsOpen(true);
        if (isLearning) setLearningOpen(true);
        if (isAiWorkspace) setWorkspaceOpen(true);
        if (isHomepage) setHomeOpen(true);
        if (isMaster) setMasterOpen(true);
        if (isNavigation) setNavOpen(true);
        if (isPmp) setPmpOpen(true);
        if (isSettings) setSettingsOpen(true);
    }, [active, isDaily, isAiWorkspace, isHomepage, isMaster, isNavigation, isPmp, isAchievements, isLearning, isSettings]);

    function adminGroup(icon: ReactNode, label: string, base: string, opened: boolean, toggle: () => void, groups: readonly { key: string; label: string }[]) {
        const activeGroup = active === base || (base === '/admin/master-data' && active === '/admin/master-data/roles') || (base === '/admin/navigation' && active === '/admin/footer');
        const id = `admin-${base.replace(/\W/g, '-')}-children`;
        return <>
            <div className={`pm-admin-nav-parent ${activeGroup ? 'is-current-group' : ''}`}>
                <Link href={applicationUrl(base)} className={`pm-admin-nav-link pm-admin-nav-parent-link ${activeGroup ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    {icon}<span className="pm-admin-nav-text">{label}</span>
                </Link>
                <button type="button" className="pm-admin-nav-toggle" aria-label={`${opened ? 'Collapse' : 'Expand'} ${label}`} aria-expanded={opened} aria-controls={id} onClick={toggle}>
                    {opened ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
                </button>
            </div>
            {opened && <div id={id} className="pm-admin-submenu" aria-label={`${label} sections`}>
                {groups.map(group => <Link key={group.key} href={applicationUrl(group.key === 'admin_role' ? '/admin/master-data/roles' : `${base}?category=${group.key}`)}
                    aria-current={activeGroup && selectedCatalogCategory === group.key ? 'page' : undefined}
                    className={`pm-admin-submenu-link ${activeGroup && selectedCatalogCategory === group.key ? 'is-active' : ''}`}
                    onClick={() => setMobileOpen(false)}>
                    <span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{group.label}</span>
                </Link>)}
                {base === '/admin/navigation' && <Link href={applicationUrl("/admin/page-visibility")} aria-current={active === '/admin/page-visibility' ? 'page' : undefined} className={`pm-admin-submenu-link ${active === '/admin/page-visibility' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Page visibility</span></Link>}
                {base === '/admin/navigation' && <Link href={applicationUrl("/admin/footer")}
                    aria-current={active === '/admin/footer' ? 'page' : undefined}
                    className={`pm-admin-submenu-link ${active === '/admin/footer' ? 'is-active' : ''}`}
                    onClick={() => setMobileOpen(false)}>
                    <span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Footer control</span>
                </Link>}
            </div>}
        </>;
    }

    function settingsGroup() {
        const links = [{ title: 'Access Roles & Permissions', href: '/admin/staff-access', allowed: can('access.view') }, { title: 'Staff Users', href: '/admin/staff-users', allowed: can('staff.view') }].filter(item => item.allowed);
        if (!links.length) return null;
        return <>
            <button type="button" className={`pm-admin-nav-link pm-admin-courses-toggle ${isSettings ? 'is-active' : ''}`} aria-expanded={settingsOpen} aria-controls="pm-admin-settings-submenu" onClick={() => setSettingsOpen(open => !open)}><Settings2 size={18} aria-hidden="true"/><span>Settings</span>{settingsOpen ? <ChevronDown size={17} aria-hidden="true"/> : <ChevronRight size={17} aria-hidden="true"/>}</button>
            {settingsOpen && <div id="pm-admin-settings-submenu" className="pm-admin-submenu" aria-label="Settings sections">{links.map(item => <Link key={item.href} href={applicationUrl(item.href)} aria-current={active === item.href ? 'page' : undefined} className={`pm-admin-submenu-link ${active === item.href ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{item.title}</span></Link>)}</div>}
        </>;
    }

    return <div className={`pm-admin${insightsMode ? ' pm-admin--insights' : ''}`}>
        {mobileOpen && <div className="pm-admin-drawer-backdrop" aria-hidden="true" onClick={() => setMobileOpen(false)}/>}
        <aside ref={sidebarRef} role={mobileOpen ? 'dialog' : undefined} aria-modal={mobileOpen || undefined} className={`pm-admin-sidebar${mobileOpen ? ' is-mobile-open' : ''}`} aria-label="Admin sidebar" onScroll={rememberSidebarPosition} onClickCapture={rememberSidebarPosition}>
            <div className="pm-admin-brand"><Brand/><span className="pm-admin-brand-label">ADMINISTRATION</span></div>
            <div className="pm-admin-drawer-heading"><strong>Administration</strong><button ref={drawerCloseRef} type="button" className="pm-admin-mobile-toggle pm-admin-drawer-close" aria-label="Close admin navigation" onClick={() => setMobileOpen(false)}><X size={22} aria-hidden="true"/></button></div>
            <nav id="pm-admin-navigation" aria-label="Administrator navigation" className={`pm-admin-nav ${mobileOpen ? 'is-mobile-open' : ''}`}>
                {delegated ? <>
                    {Array.from(new Set((access?.navigation ?? []).filter(item => item.group !== 'Settings').map(item => item.group))).map(group => <div key={group}>
                        <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">{group}</h2>
                        {(access?.navigation ?? []).filter(item => item.group === group).map(item => <Link key={item.href} href={applicationUrl(item.href)} className={`pm-admin-nav-link ${active === item.href ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><PanelTop size={18} aria-hidden="true"/><span>{item.title}</span></Link>)}
                    </div>)}
                    {settingsGroup()}
                </> : <>
                <h2 className="pm-admin-nav-label">Overview</h2>
                <Link href={applicationUrl("/admin")} aria-current={active === '/admin' ? 'page' : undefined} className={`pm-admin-nav-link ${active === '/admin' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <LayoutDashboard size={18} aria-hidden="true"/> <span>Overview</span>
                </Link>
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">Learning &amp; exams</h2>
                <button type="button" className={`pm-admin-nav-link pm-admin-courses-toggle ${isLearning ? 'is-active' : ''}`} aria-expanded={learningOpen} aria-controls="pm-admin-learning-submenu" onClick={() => setLearningOpen(open => !open)}>
                    <BookOpen size={18} aria-hidden="true"/><span>Courses</span>{learningOpen ? <ChevronDown size={17} aria-hidden="true"/> : <ChevronRight size={17} aria-hidden="true"/>}
                </button>
                {learningOpen && <div id="pm-admin-learning-submenu" className="pm-admin-submenu" aria-label="Courses sections">
                    <Link href={applicationUrl("/admin/learning/ai-courses/all")} aria-current={isAiCourseAll ? 'page' : undefined} className={`pm-admin-submenu-link ${isAiCourseAll ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>All Courses</span></Link>
                    <Link href={applicationUrl("/admin/learning/ai-courses/create")} aria-current={isAiCourseCreate ? 'page' : undefined} className={`pm-admin-submenu-link ${isAiCourseCreate ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Create Course</span></Link>
                    <Link href={applicationUrl("/admin/learning/ai-courses/review")} aria-current={isAiCourseReview ? 'page' : undefined} className={`pm-admin-submenu-link ${isAiCourseReview ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Review Queue</span></Link>
                    <Link href={applicationUrl("/admin/learning/ai-courses/releases")} aria-current={isAiCourseReleases ? 'page' : undefined} className={`pm-admin-submenu-link ${isAiCourseReleases ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Published &amp; Versions</span></Link>
                    <Link href={applicationUrl("/admin/learning/ai-courses/analytics")} aria-current={isAiCourseAnalytics ? 'page' : undefined} className={`pm-admin-submenu-link ${isAiCourseAnalytics ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Course Analytics</span></Link>
                    <Link href={applicationUrl("/admin/learning/courses")} aria-current={isCourseLibrary ? 'page' : undefined} className={`pm-admin-submenu-link ${isCourseLibrary ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Course library</span></Link>
                    <Link href={applicationUrl("/admin/learning/courses/import")} aria-current={isBulkUpload ? 'page' : undefined} className={`pm-admin-submenu-link ${isBulkUpload ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>Bulk upload</span></Link>
                    <Link href={applicationUrl("/admin/ai/course-assistant-settings")} aria-current={isCourseAi ? 'page' : undefined} className={`pm-admin-submenu-link ${isCourseAi ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>AI settings</span></Link>
                </div>}
                <Link href={applicationUrl("/admin/exam-simulator/pmp/questions")} aria-current={isPmpBank ? 'page' : undefined}
                    className={`pm-admin-nav-link ${isPmpBank ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <ClipboardCheck size={18} aria-hidden="true"/><span>PMP questions &amp; settings</span>
                </Link>
                <button type="button" className={`pm-admin-nav-link pm-admin-nav-group-button ${isDaily ? 'is-active' : ''}`} aria-expanded={dailyOpen} aria-controls="pm-admin-daily-submenu" onClick={() => setDailyOpen(open => !open)}>
                    <ClipboardCheck size={18} aria-hidden="true"/><span>Daily Challenge</span>{dailyOpen ? <ChevronDown size={17} aria-hidden="true"/> : <ChevronRight size={17} aria-hidden="true"/>}
                </button>
                {dailyOpen && <div id="pm-admin-daily-submenu" className="pm-admin-submenu" aria-label="Daily Challenge sections">
                    {[['challenges', 'Challenges'], ['setup', 'Setup']].map(([key, label]) => {
                        const selected = isDaily && selectedDailySection === key;
                        return <Link key={key} href={applicationUrl(`/admin/ai/daily-challenge/workspace?section=${key}`)} aria-current={selected ? 'page' : undefined} className={`pm-admin-submenu-link ${selected ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{label}</span></Link>;
                    })}
                </div>}
                <Link href={applicationUrl("/admin/resume-templates")} aria-current={active === '/admin/resume-templates' ? 'page' : undefined}
                    className={`pm-admin-nav-link ${active === '/admin/resume-templates' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <PanelTop size={18} aria-hidden="true"/><span>Resume templates</span>
                </Link>
                <Link href={applicationUrl("/admin/interview-preparation")} aria-current={active === '/admin/interview-preparation' ? 'page' : undefined}
                    className={`pm-admin-nav-link ${active === '/admin/interview-preparation' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <MessageSquareMore size={18} aria-hidden="true"/><span>Interview preparation</span>
                </Link>
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">Community &amp; rewards</h2>
                <Link href={applicationUrl("/admin/post-reports")} className={`pm-admin-nav-link ${(active === "/admin/post-reports") ? "is-active" : ""}`} onClick={() => setMobileOpen(false)}><Flag size={18} aria-hidden="true"/><span>Community moderation</span></Link>
                <Link href={applicationUrl("/admin/events")} aria-current={active === '/admin/events' ? 'page' : undefined} className={`pm-admin-nav-link ${active === '/admin/events' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><CalendarDays size={18} aria-hidden="true"/><span>Community events</span></Link>
                <Link href={applicationUrl("/admin/reaction-icons")} aria-current={active === '/admin/reaction-icons' ? 'page' : undefined}
                    className={`pm-admin-nav-link ${active === '/admin/reaction-icons' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <Heart size={18} aria-hidden="true"/><span>Reaction icons</span>
                </Link>
                <button type="button" className={`pm-admin-nav-link pm-admin-nav-group-button ${isAchievements ? 'is-active' : ''}`} aria-expanded={achievementsOpen} aria-controls="pm-admin-achievements-submenu" onClick={() => setAchievementsOpen(open => !open)}>
                    <Award size={18} aria-hidden="true"/><span>Achievements &amp; badges</span>{achievementsOpen ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
                </button>
                {achievementsOpen && <div id="pm-admin-achievements-submenu" className="pm-admin-submenu" aria-label="Achievement sections">
                    {[['badges','All badges'],['works','Task & event rewards'],['awards','Award records'],['preview','Member preview']].map(([key,label]) => {
                        const selected = isAchievements && (selectedCatalogCategory === key || key === 'badges' && selectedCatalogCategory === 'editor');
                        return <Link key={key} href={applicationUrl(`/admin/achievements?view=${key}`)} aria-current={selected ? 'page' : undefined} className={`pm-admin-submenu-link ${selected ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{label}</span></Link>;
                    })}
                </div>}
                <Link href={applicationUrl("/admin/profile-rewards")} aria-current={active === '/admin/profile-rewards' ? 'page' : undefined}
                    className={`pm-admin-nav-link ${active === '/admin/profile-rewards' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <Gift size={18} aria-hidden="true"/><span>Profile rewards</span>
                </Link>
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">Membership &amp; billing</h2>
                {[
                    { href: '/admin/membership-overview', label: 'Overview', Icon: LayoutDashboard },
                    { href: '/admin/membership-validity?view=plans', label: 'Plans & pricing', Icon: CalendarDays },
                    { href: '/admin/module-access', label: 'Module access', Icon: ClipboardCheck },
                    { href: '/admin/membership-validity?view=members', label: 'Member memberships', Icon: Search },
                    { href: '/admin/membership-payments', label: 'Payments & orders', Icon: History },
                    { href: '/admin/membership-settings', label: 'Settings', Icon: Settings2 },
                ].map(({href, label, Icon}) => <Link key={href} href={applicationUrl(href)} aria-current={active === href ? 'page' : undefined} className={`pm-admin-nav-link ${active === href ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><Icon size={18} aria-hidden="true"/><span>{label}</span></Link>)}
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">AI &amp; editorial</h2>
                <button type="button" className={`pm-admin-nav-link pm-admin-nav-group-button ${isAiWorkspace ? 'is-active' : ''}`}
                    aria-expanded={workspaceOpen} aria-controls="pm-admin-ai-workspace-submenu" onClick={() => setWorkspaceOpen(open => !open)}>
                    <Settings2 size={18} aria-hidden="true"/><span>AI Management</span>
                    {workspaceOpen ? <ChevronDown size={17} aria-hidden="true"/> : <ChevronRight size={17} aria-hidden="true"/>}
                </button>
                {workspaceOpen && <div id="pm-admin-ai-workspace-submenu" className="pm-admin-submenu pm-ai-workspace-nav" aria-label="AI Management">
                    {canSeeRequestAllowances(can) && <Link className="pm-admin-submenu-link" href={applicationUrl(requestAllowanceDestination.href)} onClick={() => setMobileOpen(false)}>
                        <CalendarDays size={18} aria-hidden="true"/><span>{requestAllowanceDestination.title}</span>
                    </Link>}
                    {aiManagementGroups.map(item => <Link key={item.href} href={applicationUrl(item.href)} aria-current={active === item.href ? 'page' : undefined}
                        className={`pm-admin-submenu-link ${aiGroup?.key === item.key ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                        <item.icon size={18} aria-hidden="true"/><span>{item.title}</span>
                    </Link>)}
                </div>}
                <Link href={applicationUrl("/admin/newsletter/review")} aria-current={active === '/admin/newsletter' ? 'page' : undefined} className={`pm-admin-nav-link ${active === '/admin/newsletter' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><Newspaper size={18} aria-hidden="true"/><span>Newsletter</span></Link>
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">Website &amp; navigation</h2>
                <Link href={applicationUrl("/admin/branding")} aria-current={isBranding ? 'page' : undefined}
                    className={`pm-admin-nav-link ${isBranding ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <Image size={18} aria-hidden="true"/><span>Site branding</span>
                </Link>
                <Link href={applicationUrl("/admin/module-control")} aria-current={active === '/admin/module-control' ? 'page' : undefined}
                    className={`pm-admin-nav-link ${active === '/admin/module-control' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <ToggleRight size={18} aria-hidden="true"/><span>Module control</span>
                </Link>
                <Link href={applicationUrl("/admin/coming-soon")} aria-current={active === '/admin/coming-soon' ? 'page' : undefined}
                    className={`pm-admin-nav-link ${active === '/admin/coming-soon' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                    <CalendarDays size={18} aria-hidden="true"/><span>Coming soon</span>
                </Link>
                <div className={`pm-admin-nav-parent ${isHomepage ? 'is-current-group' : ''}`}>
                    <Link href={applicationUrl("/admin/homepage")} className={`pm-admin-nav-link pm-admin-nav-parent-link ${isHomepage ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                        <PanelTop size={18} aria-hidden="true"/><span className="pm-admin-nav-text">Homepage control</span>
                    </Link>
                    <button type="button" className="pm-admin-nav-toggle" aria-label={`${homeOpen ? 'Collapse' : 'Expand'} Homepage control`} aria-expanded={homeOpen} aria-controls="pm-admin-homepage-submenu" onClick={() => setHomeOpen(value => !value)}>
                        {homeOpen ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
                    </button>
                </div>
                {homeOpen && <div id="pm-admin-homepage-submenu" className="pm-admin-submenu" aria-label="Homepage sections">
                    {homepageSections.map(section => {
                        const selected = isHomepage && section.key === selectedHomeSection;
                        return onSelectHomeSection && isHomepage
                            ? <button key={section.key} type="button" className={`pm-admin-submenu-link ${selected ? 'is-active' : ''}`} aria-current={selected ? 'step' : undefined}
                                onClick={() => { onSelectHomeSection(section.key); setMobileOpen(false); }}>
                                <span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{section.name}</span>
                                {homepageVisibility && !homepageVisibility[section.key] && <span className="pm-admin-submenu-status">Hidden</span>}
                            </button>
                            : <Link key={section.key} href={applicationUrl(`/admin/homepage?section=${section.key}`)}
                                className={`pm-admin-submenu-link ${selected ? 'is-active' : ''}`} aria-current={selected ? 'page' : undefined} onClick={() => setMobileOpen(false)}>
                                <span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{section.name}</span>
                            </Link>;
                    })}
                </div>}
                <Link href={applicationUrl("/admin/learning/courses/catalog-settings")} aria-current={isCatalogSettings ? 'page' : undefined} className={`pm-admin-nav-link ${isCatalogSettings ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><PanelTop size={18} aria-hidden="true"/><span>Browse Courses control</span></Link>
                <div className={`pm-admin-nav-parent ${isPmp ? 'is-current-group' : ''}`}>
                    <Link href={applicationUrl("/admin/exam-simulator/pmp")} aria-current={isPmp ? 'page' : undefined}
                        className={`pm-admin-nav-link pm-admin-nav-parent-link ${isPmp ? 'is-active' : ''}`}
                        onClick={() => setMobileOpen(false)}>
                        <ClipboardCheck size={18} aria-hidden="true"/><span className="pm-admin-nav-text">PMP public page</span>
                    </Link>
                    <button type="button" className="pm-admin-nav-toggle" aria-label={`${pmpOpen ? 'Collapse' : 'Expand'} PMP public page`}
                        aria-controls="pm-admin-pmp-submenu" aria-expanded={pmpOpen} onClick={() => setPmpOpen(open => !open)}>
                        {pmpOpen ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
                    </button>
                </div>
                {pmpOpen && <div id="pm-admin-pmp-submenu" className="pm-admin-submenu" aria-label="PMP public page sections">
                    {pmpPublicSections.map(section => {
                        const selected = isPmp && section.key === selectedPmpSection;
                        const contents = <><span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{section.title}</span>
                            {pmpVisibility && !pmpVisibility[section.key] && <span className="pm-admin-submenu-status">Hidden</span>}</>;
                        return isPmp && onSelectPmpSection
                            ? <button key={section.key} type="button" className={`pm-admin-submenu-link ${selected ? 'is-active' : ''}`}
                                aria-current={selected ? 'step' : undefined}
                                onClick={() => { onSelectPmpSection(section.key); setMobileOpen(false); }}>{contents}</button>
                            : <Link key={section.key} href={applicationUrl(`/admin/exam-simulator/pmp?section=${section.key}`)}
                                className="pm-admin-submenu-link" onClick={() => setMobileOpen(false)}>{contents}</Link>;
                    })}
                </div>}
                <button type="button" className={`pm-admin-nav-link ${active.startsWith('/admin/public-pages/') ? 'is-active' : ''}`}
                    aria-expanded={publicContentOpen} aria-controls="admin-public-page-content"
                    onClick={() => setPublicContentOpen(value => !value)}>
                    <PanelTop size={18} aria-hidden="true"/><span>Public page content</span>
                    {publicContentOpen ? <ChevronDown size={16} aria-hidden="true"/> : <ChevronRight size={16} aria-hidden="true"/>}
                </button>
                {publicContentOpen && <div id="admin-public-page-content" className="pm-admin-submenu" aria-label="Public pages">
                    {publicPageControls.map(item => <Link key={item.href} href={applicationUrl(item.href)}
                        aria-current={active === item.href ? 'page' : undefined}
                        className={`pm-admin-submenu-link ${active === item.href ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}>
                        <span className="pm-admin-submenu-marker" aria-hidden="true"/><span>{item.title}</span>
                    </Link>)}
                </div>}
                {adminGroup(<Route size={18} aria-hidden="true"/>, 'Navigation control', '/admin/navigation', navOpen, () => setNavOpen(value => !value), navigationGroups)}
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">Legal &amp; support</h2>
                <Link href={applicationUrl("/admin/legal/terms")} aria-current={active === '/admin/legal/terms' ? 'page' : undefined} className={`pm-admin-nav-link ${active === '/admin/legal/terms' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><ClipboardCheck size={18} aria-hidden="true"/><span>Terms and Conditions</span></Link>
                <Link href={applicationUrl("/admin/legal/privacy")} aria-current={active === '/admin/legal/privacy' ? 'page' : undefined} className={`pm-admin-nav-link ${active === '/admin/legal/privacy' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><ClipboardCheck size={18} aria-hidden="true"/><span>Privacy Policy</span></Link>
                <Link href={applicationUrl("/admin/support-requests")} className={`pm-admin-nav-link ${active === '/admin/support-requests' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><MessageSquareMore size={18} aria-hidden="true"/><span>Support requests</span></Link>
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">System administration</h2>
                {adminGroup(<Database size={18} aria-hidden="true"/>, 'Master data', '/admin/master-data', masterOpen, () => setMasterOpen(value => !value), dropdownGroups)}
                <Link href={applicationUrl("/admin/audit-log")} aria-current={active === '/admin/audit-log' ? 'page' : undefined} className={`pm-admin-nav-link ${active === '/admin/audit-log' ? 'is-active' : ''}`} onClick={() => setMobileOpen(false)}><History size={18} aria-hidden="true"/><span>Audit Log</span></Link>
                {settingsGroup()}
                </>}
                <h2 className="pm-admin-nav-label pm-admin-nav-label-separate">Quick links</h2>
                <Link href={applicationUrl("/")} className="pm-admin-nav-link" onClick={() => setMobileOpen(false)}><House size={18} aria-hidden="true"/><span>Public homepage</span><ExternalLink size={14} aria-hidden="true"/></Link>
                <Link href={applicationUrl("/admin/logout")} method="post" as="button" className="pm-admin-nav-link pm-admin-logout" onClick={() => setMobileOpen(false)}><LogOut size={18} aria-hidden="true"/><span>Sign out</span></Link>
            </nav>
        </aside>
        <div className="pm-admin-body" inert={mobileOpen || undefined}>
            <CompactWorkspaceHeader label="Administrator header" className="pm-admin-topbar" leading={<div className="pm-admin-mobile-header-leading">
                    <button ref={mobileTriggerRef} className="pm-admin-mobile-toggle" type="button" aria-label="Open admin navigation" aria-controls="pm-admin-navigation" aria-expanded={mobileOpen} onClick={() => { setSearchOpen(false); setProfileOpen(false); setMobileOpen(true); }}>
                        {mobileOpen ? <X size={22}/> : <Menu size={22}/>}
                    </button>
                    <Brand href="/admin" iconOnly/>
                </div>} actions={<div className="pm-dash-header-controls pm-admin-overview-top-actions">
                    <div className="pm-admin-overview-top-popover" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false); }} onKeyDown={event => { if (event.key === 'Escape') { setSearchOpen(false); event.currentTarget.querySelector('button')?.focus(); } }}>
                        <button className="pm-admin-overview-header-button" aria-label="Search admin pages" aria-expanded={searchOpen} type="button" onClick={() => { setSearchOpen(!searchOpen); setProfileOpen(false); }}><Search size={21}/></button>
                        {searchOpen && <div className="pm-admin-overview-popover pm-admin-overview-search">
                            <label htmlFor="pm-admin-quick-search">Find an admin page</label>
                            <input id="pm-admin-quick-search" type="search" autoFocus value={searchValue} placeholder="Search admin pages" onChange={event => setSearchValue(event.target.value)}/>
                            <div className="pm-admin-overview-search-results">
                                {quickLinks.filter(item => item.title.toLowerCase().includes(searchValue.trim().toLowerCase())).map(item => <Link href={applicationUrl(item.href)} key={item.href} onClick={() => setSearchOpen(false)}>{item.title}</Link>)}
                                {!quickLinks.some(item => item.title.toLowerCase().includes(searchValue.trim().toLowerCase())) && <span>No matching admin pages</span>}
                            </div>
                        </div>}
                    </div>
                    <div className="pm-dash-header-right">
                        {can('moderation.manage') && <Link href={applicationUrl("/admin/post-reports")} className="pm-admin-overview-header-button" aria-label={dashboardHeader ? `${dashboardHeader.pendingReviews} pending moderation items` : 'Community moderation'} title="Pending moderation"><Flag size={21}/>{dashboardHeader && dashboardHeader.pendingReviews > 0 && <span className="pm-admin-overview-header-count">{dashboardHeader.pendingReviews > 99 ? '99+' : dashboardHeader.pendingReviews}</span>}</Link>}
                        {!delegated && <NotificationCenterProvider admin><NotificationBell admin/></NotificationCenterProvider>}
                        <div className="pm-admin-overview-top-popover pm-admin-overview-user" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setProfileOpen(false); }} onKeyDown={event => { if (event.key === 'Escape') { setProfileOpen(false); event.currentTarget.querySelector('button')?.focus(); } }}>
                            <button type="button" className="pm-dash-account-button" aria-label="Administrator account" aria-expanded={profileOpen} onClick={() => { setProfileOpen(!profileOpen); setSearchOpen(false); }}>
                                <Avatar name={auth?.user?.name || 'Admin'} size={32} disableDemoFallback/><ChevronDown size={17}/>
                            </button>
                            {profileOpen && <div className="pm-admin-overview-popover pm-admin-overview-profile-menu">
                                <span className="pm-admin-account-name">{auth?.user?.name || 'Admin'}</span>
                                <Link href={applicationUrl("/")} onClick={() => setProfileOpen(false)}>View website <ExternalLink size={14}/></Link>
                                <Link href={applicationUrl("/admin/logout")} method="post" as="button" onClick={() => setProfileOpen(false)}>Sign out <LogOut size={14}/></Link>
                            </div>}
                        </div>
                    </div>
                </div>}/>
            <main className="pm-admin-content" id="admin-main" ref={useStackableTables}>
                {children}
            </main>
        </div>
    </div>;
}
