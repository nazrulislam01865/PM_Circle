import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { router } from '@inertiajs/react';
import { MemberAccountDialog } from '@/components/dashboard/MemberAccountDialog';
import { MemberModal } from '@/components/dashboard/MemberModal';
import { PlanBadge } from '@/components/pm/PlanBadge';

/** The prototype's suggested topics in the search dialog. */
const popularSearches = ['AI', 'Project management', 'Career'];
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { ChevronDown, Menu, Search } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { DashboardAvatar } from '@/components/dashboard/DashboardAvatar';
import { LanguageSwitcher } from '@/components/pm/LanguageSwitcher';
import { NotificationBell } from '@/components/notifications/NotificationBell';

/** Member-only actions for the common site header; retains existing search and account routes. */
export function DashboardHeader({ name, avatar, isDemo, onMenu, compact = false, unifiedSearch = false }: { name: string; avatar?: string | null; isDemo: boolean; onMenu?: () => void; compact?: boolean; unifiedSearch?: boolean }) {
    const Link = usePrimaryNavigationLink();
    const [search, setSearch] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const searchInput = useRef<HTMLInputElement>(null);
    const searchButton = useRef<HTMLButtonElement>(null);
    const page = usePage<{ memberShell?: { plan?: string; member?: { role?: string | null } }; auth?: { user?: { name: string; avatar_path?: string | null; avatar?: string | null } | null } }>();
    const user = page.props.auth?.user;
    const plan = page.props.memberShell?.plan;
    const role = page.props.memberShell?.member?.role ?? null;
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
    const go = (term: string) => {
        const query = term.trim();
        if (query.length > 0 && searchDestination) {
            setSearchOpen(false);
            router.get(applicationUrl(searchDestination), globalSearch ? { q: query } : { search: query });
        }
    };
    const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); go(search); };
    // The modal returns focus to the search button itself when it closes.
    const closeSearch = () => setSearchOpen(false);
    const toggleSearch = () => {
        if (searchOpen) { closeSearch(); return; }
        setMenuOpen(false);
        // Focus within the tap itself so mobile browsers can open their keyboard.
        flushSync(() => setSearchOpen(true));
        searchInput.current?.focus();
    };
    return <div className="pm-dash-header-controls">
        {onMenu && <button type="button" onClick={onMenu} className="pm-dash-mobile-menu" aria-label="Open dashboard navigation"><Menu size={23}/></button>}
        {searchDestination && <div className="pm-site-member-search">
            <button ref={searchButton} type="button" aria-label="Search PMwaypoint" aria-haspopup="dialog" aria-expanded={searchOpen} aria-controls="pm-member-search-panel"
                onClick={toggleSearch}><Search size={21} aria-hidden="true"/></button>
        </div>}
        {searchDestination && searchOpen && <MemberModal id="pm-member-search-panel" title="Search PMwaypoint" closeLabel="Close search" className="pm-member-search-dialog" onClose={closeSearch}>
            <form role="search" onSubmit={submit}>
                <input id="pm-member-search-input" ref={searchInput} autoFocus aria-label="Search lessons, questions, people, or topics"
                    placeholder={globalSearch ? 'Search challenges, articles, people…' : learningSearch ? 'Search learning paths and topics...' : 'Search community discussions...'}
                    value={search} maxLength={80} onChange={event => setSearch(event.target.value)}
                    type="search" enterKeyHint="search"/>
                <button type="submit" className="pm-member-search-submit" disabled={!search.trim()}>Search</button>
            </form>
            <div className="pm-member-search-popular">
                <p>Popular searches</p>
                <div>{popularSearches.map(term => <button key={term} type="button" onClick={() => go(term)}>{term}</button>)}</div>
            </div>
        </MemberModal>}
        <div className="pm-dash-header-right">
            <LanguageSwitcher/>
            <NotificationBell/>
            <button type="button" className="pm-dash-account-button" onClick={() => setMenuOpen(value => !value)} aria-haspopup="dialog" aria-expanded={menuOpen} aria-label="Your account"><span className="pm-plan-avatar"><DashboardAvatar name={accountName} size={compact ? 32 : 40} demo={isDemo} src={accountAvatar} eager/>{plan && <PlanBadge plan={plan} small/>}</span>{compact && <span className="pm-dash-account-label">Menu</span>}<ChevronDown size={17}/></button>
            {menuOpen && <MemberAccountDialog name={accountName} role={role} avatar={<DashboardAvatar name={accountName} size={48} demo={isDemo} src={accountAvatar}/>} visible={available} plan={plan} onClose={() => setMenuOpen(false)}/>}
        </div>
    </div>;
}
