import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Link as InertiaLink, router, usePage } from '@inertiajs/react';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { ChevronDown, History, LogOut, Menu, Search, Settings2, UserRound } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { DashboardAvatar } from '@/components/dashboard/DashboardAvatar';
import { NotificationBell } from '@/components/notifications/NotificationBell';

/** Member-only actions for the common site header; retains existing search and account routes. */
export function DashboardHeader({ name, avatar, isDemo, onMenu, compact = false }: { name: string; avatar?: string | null; isDemo: boolean; onMenu?: () => void; compact?: boolean }) {
    const Link = usePrimaryNavigationLink();
    const [search, setSearch] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const searchInput = useRef<HTMLInputElement>(null);
    const searchButton = useRef<HTMLButtonElement>(null);
    const page = usePage<{ auth?: { user?: { name: string; avatar_path?: string | null; avatar?: string | null } | null } }>();
    const user = page.props.auth?.user;
    // The authenticated identity is authoritative, including an explicitly removed photo.
    // Older page-specific shell projections may omit the avatar entirely.
    const accountName = user?.name ?? name;
    const accountAvatar = user?.avatar_path !== undefined ? user.avatar_path : user?.avatar !== undefined ? user.avatar : avatar;
    const { available } = usePageVisibility();
    const searchDestination = (page.url.startsWith('/learning') ? ['/learning', '/community'] : ['/community', '/learning']).find(available);
    const learningSearch = searchDestination === '/learning';
    const [menuOpen, setMenuOpen] = useState(false);
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const query = search.trim();
        if (query.length > 0 && searchDestination) router.get(searchDestination, { search: query });
    };
    return <div className="pm-dash-header-controls">
        {onMenu && <button type="button" onClick={onMenu} className="pm-dash-mobile-menu" aria-label="Open dashboard navigation"><Menu size={23}/></button>}
        {searchDestination && <form className={`pm-site-member-search${searchOpen ? ' is-open' : ''}`} role="search" onSubmit={submit}>
            <button ref={searchButton} type="button" aria-label="Search PMwaypoint" aria-expanded={searchOpen} aria-controls="pm-member-search-input"
                onClick={() => { setSearchOpen(value => !value); if (!searchOpen) requestAnimationFrame(() => searchInput.current?.focus()); }}><Search size={21} aria-hidden="true"/></button>
            <input id="pm-member-search-input" ref={searchInput} aria-label="Search lessons, questions, people, or topics"
                placeholder={learningSearch ? 'Search learning paths and topics...' : 'Search community discussions...'}
                value={search} maxLength={80} onChange={event => setSearch(event.target.value)}
                onKeyDown={event => { if (event.key === 'Escape') { setSearchOpen(false); searchButton.current?.focus(); } }}
                tabIndex={searchOpen ? 0 : -1}/>
        </form>}
        <div className="pm-dash-header-right">
            <NotificationBell/>
            <button type="button" className="pm-dash-account-button" onClick={() => setMenuOpen(value => !value)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Account menu"><DashboardAvatar name={accountName} size={compact ? 32 : 40} demo={isDemo} src={accountAvatar}/><ChevronDown size={17}/></button>
            {menuOpen && <div className="pm-dash-account-menu" role="menu"><Link href="/settings/profile" role="menuitem" onClick={Link === 'a' ? undefined : () => setMenuOpen(false)}><UserRound size={17}/> My profile</Link>{available('/activity-log') && <Link href="/activity-log" role="menuitem" onClick={Link === 'a' ? undefined : () => setMenuOpen(false)}><History size={17}/> Activity Log</Link>}<Link href="/settings/account" role="menuitem" onClick={Link === 'a' ? undefined : () => setMenuOpen(false)}><Settings2 size={17}/> Settings</Link><InertiaLink href="/logout" method="post" as="button" role="menuitem" onClick={() => setMenuOpen(false)}><LogOut size={17}/> Log out</InertiaLink></div>}
        </div>
    </div>;
}
