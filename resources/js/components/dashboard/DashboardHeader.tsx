import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Link as InertiaLink, router } from '@inertiajs/react';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { ChevronDown, History, LogOut, Menu, Search, Settings2, UserRound, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { DashboardAvatar } from '@/components/dashboard/DashboardAvatar';
import { NotificationBell } from '@/components/notifications/NotificationBell';

/** Member-only actions for the common site header; retains existing search and account routes. */
export function DashboardHeader({ name, avatar, isDemo, onMenu, compact = false, unifiedSearch = false }: { name: string; avatar?: string | null; isDemo: boolean; onMenu?: () => void; compact?: boolean; unifiedSearch?: boolean }) {
    const Link = usePrimaryNavigationLink();
    const [search, setSearch] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const searchInput = useRef<HTMLInputElement>(null);
    const searchButton = useRef<HTMLButtonElement>(null);
    const page = usePage<{ memberShell?: { plan?: string }; auth?: { user?: { name: string; avatar_path?: string | null; avatar?: string | null } | null } }>();
    const user = page.props.auth?.user;
    // 'premium' is the internal code for Plus.
    const plan = page.props.memberShell?.plan;
    const planLabel = plan === 'pro' ? 'Pro' : plan === 'premium' || plan === 'plus' ? 'Plus' : plan === 'free' ? 'Free' : null;
    // The authenticated identity is authoritative, including an explicitly removed photo.
    // Older page-specific shell projections may omit the avatar entirely.
    const accountName = user?.name ?? name;
    const accountAvatar = user?.avatar_path !== undefined ? user.avatar_path : user?.avatar !== undefined ? user.avatar : avatar;
    const { available } = usePageVisibility();
    const categories = page.url.startsWith('/learning') ? ['/learning', '/community'] : ['/community', '/learning'];
    const searchDestination = (unifiedSearch ? ['/search', ...categories] : categories).find(available);
    const globalSearch = searchDestination === '/search';
    const learningSearch = searchDestination === '/learning';
    const [menuOpen, setMenuOpen] = useState(false);
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const query = search.trim();
        if (query.length > 0 && searchDestination) {
            setSearchOpen(false);
            router.get(applicationUrl(searchDestination), globalSearch ? { q: query } : { search: query });
        }
    };
    const closeSearch = () => { setSearchOpen(false); searchButton.current?.focus(); };
    const toggleSearch = () => {
        if (searchOpen) { closeSearch(); return; }
        setMenuOpen(false);
        // Focus within the tap itself so mobile browsers can open their keyboard.
        flushSync(() => setSearchOpen(true));
        searchInput.current?.focus();
    };
    return <div className="pm-dash-header-controls">
        {onMenu && <button type="button" onClick={onMenu} className="pm-dash-mobile-menu" aria-label="Open dashboard navigation"><Menu size={23}/></button>}
        {searchDestination && <form className={`pm-site-member-search${searchOpen ? ' is-open' : ''}`} role="search" onSubmit={submit}>
            <button ref={searchButton} type="button" aria-label="Search PMwaypoint" aria-expanded={searchOpen} aria-controls="pm-member-search-panel"
                onClick={toggleSearch}><Search size={21} aria-hidden="true"/></button>
            <div id="pm-member-search-panel" className="pm-member-search-panel" hidden={!searchOpen}>
                <div className="pm-member-search-mobile-title"><strong>Search PMwaypoint</strong><button type="button" aria-label="Close search" onClick={closeSearch}><X size={20} aria-hidden="true"/></button></div>
                <input id="pm-member-search-input" ref={searchInput} aria-label="Search lessons, questions, people, or topics"
                    placeholder={globalSearch ? 'Search challenges, articles, posts and people…' : learningSearch ? 'Search learning paths and topics...' : 'Search community discussions...'}
                    value={search} maxLength={80} onChange={event => setSearch(event.target.value)}
                    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); closeSearch(); } }}
                    tabIndex={searchOpen ? 0 : -1} type="search" enterKeyHint="search"/>
                <button type="submit" className="pm-member-search-submit pm-button" disabled={!search.trim()}><Search size={18} aria-hidden="true"/> Search</button>
            </div>
        </form>}
        <div className="pm-dash-header-right">
            {planLabel && <Link href={applicationUrl('/membership')} className={`pm-header-plan${plan === 'free' ? '' : ' is-paid'}`} aria-label={`${planLabel} account. View plan`}>{planLabel}</Link>}
            <NotificationBell/>
            <button type="button" className="pm-dash-account-button" onClick={() => setMenuOpen(value => !value)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Account menu"><DashboardAvatar name={accountName} size={compact ? 32 : 40} demo={isDemo} src={accountAvatar}/><ChevronDown size={17}/></button>
            {menuOpen && <div className="pm-dash-account-menu" role="menu"><Link href={applicationUrl("/settings/profile?view=owner")} role="menuitem" onClick={Link === 'a' ? undefined : () => setMenuOpen(false)}><UserRound size={17}/> My profile</Link>{available('/activity-log') && <Link href={applicationUrl("/activity-log")} role="menuitem" onClick={Link === 'a' ? undefined : () => setMenuOpen(false)}><History size={17}/> Activity Log</Link>}<Link href={applicationUrl("/settings/account")} role="menuitem" onClick={Link === 'a' ? undefined : () => setMenuOpen(false)}><Settings2 size={17}/> Settings</Link><InertiaLink href={applicationUrl("/logout")} method="post" as="button" role="menuitem" onClick={() => { router.flushAll(); setMenuOpen(false); }}><LogOut size={17}/> Log out</InertiaLink></div>}
        </div>
    </div>;
}
