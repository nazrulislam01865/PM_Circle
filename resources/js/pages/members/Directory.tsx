import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { EditorialIcon } from '@/components/pm/EditorialIcon';
import type editorial from '@/data/member-directory.json';
import { applicationUrl } from '@/lib/application-url';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { LinkedPagination } from '@/components/pm/Pagination';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Check, Crown, Search, UsersRound, Zap, Plus, UserRoundCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import { PMDropdown, type PMDropdownOption } from '@/components/pm/PMDropdown';
import { PublicLayout } from '@/layouts/pm/PublicLayout';

type Member = {
    id: number;
    name: string;
    profile: { role: string | null; headline: string | null; industry: string | null; city: string | null; country: string | null; avatar_path: string | null };
    plan: 'free' | 'plus' | 'pro';
    followers_count: number;
    contributions_count: number;
    is_following: boolean;
    can_follow?: boolean;
};
type Filters = { role: string; industry: string; location: string; tab: 'all' | 'following'; sort: 'recent' | 'name' | 'followers' };
type Props = {
    content: typeof editorial;
    members: { data: Member[]; total: number; links: { url: string | null; label: string; active: boolean }[]; next_page_url: string | null; prev_page_url: string | null };
    search: string;
    filters: Filters;
    filterOptions: { roles: string[]; industries: string[]; locations: PMDropdownOption[] };
};

/** Directory controls deliberately submit search on Enter, avoiding focus-loss while typing. */
export default function Directory({ content, members, search, filters, filterOptions }: Props) {
    const [term, setTerm] = useState(search);
    const [submittingMember, setSubmittingMember] = useState<number | null>(null);
    const [followStates, setFollowStates] = useState<Record<number, { following: boolean; followers: number }>>({});
    const [followError, setFollowError] = useState('');
    useEffect(() => { setFollowStates({}); setFollowError(''); }, [members.data]);
    useEffect(() => setTerm(search), [search]);
    const viewer = usePage<{ auth?: { user?: { id: number } | null } }>().props.auth?.user;

    const visit = (next: Partial<Filters> & { search?: string }) => {
        const params = { search: term.trim(), ...filters, ...next };
        const sanitized = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== ''));
        router.get(applicationUrl('/members'), sanitized, { preserveScroll: true, preserveState: true, replace: true });
    };
    const submitSearch = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        visit({ search: term.trim() });
    };
    const toggleFollowing = async (member: Member) => {
        if (!viewer) { router.visit(applicationUrl('/login')); return; }
        if (submittingMember !== null || member.id === viewer.id) return;
        const current = followStates[member.id] ?? { following: member.is_following, followers: member.followers_count };
        if (!current.following && member.can_follow === false) return;
        setSubmittingMember(member.id);
        setFollowError('');
        try {
            const response = await fetch(applicationUrl(`/members/${member.id}/follow`), {
                method: current.following ? 'DELETE' : 'POST', credentials: 'same-origin',
                headers: {
                    Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '',
                },
            });
            if (response.redirected) throw new Error('Complete your member setup before following other members.');
            if (!response.ok) {
                throw new Error(response.status === 419 ? 'Session expired. Refresh and try again.'
                    : response.status === 429 ? 'Too many requests. Please try again shortly.'
                    : 'Could not update following. Please try again.');
            }
            const result = await response.json() as { following: boolean };
            setFollowStates(previous => ({ ...previous, [member.id]: {
                following: result.following,
                followers: Math.max(0, current.followers + (result.following === current.following ? 0 : result.following ? 1 : -1)),
            } }));
        } catch (reason) {
            setFollowError(reason instanceof Error ? reason.message : 'Could not update following.');
        } finally { setSubmittingMember(null); }
    };
    const hasFieldFilters = Boolean(search || filters.role || filters.industry || filters.location);
    const isFiltered = hasFieldFilters || filters.tab === 'following';
    const displayed = filters.tab === 'following' ? members.data.filter(member => (followStates[member.id]?.following ?? member.is_following)) : members.data;

    return <PublicLayout banner={content.banner}>
        <Head title={content.banner.title} /><PublicPageCover image={content.banner.image} alt={content.banner.imageAlt}/>
        <div className="pm-container pm-members-page" id="members-directory">
            <LegacyPageHeading><header className="pm-members-intro">
                <h1>{content.banner.title}</h1>
                <p>{content.banner.description}</p>
            </header></LegacyPageHeading>

            <div className="pm-members-toolbar">
                <form role="search" className="pm-members-search" onSubmit={submitSearch}>
                    <Search size={18} aria-hidden="true" />
                    <input type="search" aria-label={content.filters.searchLabel} value={term}
                        onChange={(event) => setTerm(event.target.value)} maxLength={80}
                        placeholder={content.filters.searchPlaceholder} />
                </form>
                <div className="pm-members-filters" role="group" aria-label={content.filters.filtersLabel}>
                    <PMDropdown id="members-role" aria-label={content.filters.roleLabel} placeholder={content.filters.rolePlaceholder} value={filters.role}
                        onValueChange={(role) => visit({ role })} options={filterOptions.roles.map((role) => ({ value: role, label: role }))} />
                    <PMDropdown id="members-industry" aria-label={content.filters.industryLabel} placeholder={content.filters.industryPlaceholder} value={filters.industry}
                        onValueChange={(industry) => visit({ industry })} options={filterOptions.industries.map((industry) => ({ value: industry, label: industry }))} />
                    <PMDropdown id="members-location" aria-label={content.filters.locationLabel} placeholder={content.filters.locationPlaceholder} value={filters.location}
                        onValueChange={(location) => visit({ location })} options={filterOptions.locations} />
                </div>
            </div>

            <nav className="pm-members-tabs pm-workspace-tabs" aria-label={content.filters.tabsLabel}>
                <Link href={applicationUrl("/members")} preserveState preserveScroll className={`pm-workspace-tab${filters.tab === 'all' ? ' is-active' : ''}`}
                    aria-current={filters.tab === 'all' ? 'page' : undefined}
                    onClick={(event) => { event.preventDefault(); visit({ tab: 'all' }); }}><EditorialIcon src={content.filters.allIcon} size={20}><UsersRound aria-hidden="true"/></EditorialIcon><span>{content.filters.allTab}</span></Link>
                <Link href={applicationUrl(viewer ? '/members?tab=following' : '/login')} preserveState preserveScroll
                    className={`pm-workspace-tab${filters.tab === 'following' ? ' is-active' : ''}`}
                    aria-current={filters.tab === 'following' ? 'page' : undefined}
                    onClick={viewer ? (event) => { event.preventDefault(); visit({ tab: 'following' }); } : undefined}><EditorialIcon src={content.filters.followingIcon} size={20}><UserRoundCheck aria-hidden="true"/></EditorialIcon><span>{content.filters.followingTab}</span></Link>
            </nav>

            <div className="pm-members-subheading">
                <div className="pm-members-sort"><span>{content.filters.sortTitle}</span>
                    <PMDropdown id="members-sort" aria-label={content.filters.sortLabel} placeholder={content.filters.recentSort} required value={filters.sort}
                        onValueChange={(sort) => visit({ sort: sort as Filters['sort'] })}
                        options={[{ value: 'recent', label: content.filters.recentSort }, { value: 'name', label: content.filters.nameSort }, { value: 'followers', label: content.filters.followersSort }]}/>
                </div>
            </div>

            {followError && <p className="pm-members-error" role="alert">{followError}</p>}
            {displayed.length ? <div className="pm-members-list">
                {displayed.map((member) => <article key={member.id} className="pm-members-row">
                    <div className="pm-members-person">
                        <Avatar name={member.name} src={member.profile.avatar_path} size={56} />
                        <div className="pm-members-person-info">
                            <div className="pm-members-name-line"><Link href={applicationUrl(`/members/${member.id}`)} className="pm-members-name">{member.name}</Link>
                                {member.plan !== 'free' && <span className={`pm-members-plan pm-members-plan-${member.plan}`}>
                                    {member.plan === 'pro' ? <Crown size={13} aria-hidden="true"/> : <Zap size={13} aria-hidden="true"/>}
                                    {member.plan === 'pro' ? 'Pro' : 'Plus'}
                                </span>}
                            </div>
                            <p className="pm-members-role">{member.profile.role || content.listing.roleFallback}</p>
                            <p className="pm-members-meta">{[member.profile.industry, [member.profile.city, member.profile.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || member.profile.headline || content.listing.memberFallback}</p>
                        </div>
                    </div>
                    <div className="pm-members-counts"><span>{(followStates[member.id]?.followers ?? member.followers_count).toLocaleString()} followers</span><span aria-hidden="true">·</span><span>{member.contributions_count.toLocaleString()} contributions</span></div>
                    <div className="pm-members-actions">
                        {viewer?.id !== member.id ? <button type="button"
                            className={`pm-members-follow${(followStates[member.id]?.following ?? member.is_following) ? ' is-following' : ''}`}
                            disabled={submittingMember === member.id || (!(followStates[member.id]?.following ?? member.is_following) && member.can_follow === false)}
                            aria-pressed={followStates[member.id]?.following ?? member.is_following}
                            aria-label={`${(followStates[member.id]?.following ?? member.is_following) ? content.listing.unfollowLabel : content.listing.followLabel} ${member.name}`}
                            onClick={() => { void toggleFollowing(member); }}>
                            {(followStates[member.id]?.following ?? member.is_following) ? <Check size={16} aria-hidden="true"/> : <Plus size={16} aria-hidden="true"/>}
                            {(followStates[member.id]?.following ?? member.is_following) ? content.listing.followingLabel : member.can_follow === false ? content.listing.unavailableLabel : content.listing.followLabel}
                        </button> : <span className="pm-members-follow-placeholder" aria-hidden="true" />}
                        <Link className="pm-members-profile-button" href={applicationUrl(`/members/${member.id}`)}>{content.listing.profileLabel}</Link>
                    </div>
                </article>)}
            </div> : <section className="pm-members-empty" role="status">
                <strong>{hasFieldFilters ? content.empty.filteredTitle : filters.tab === 'following' ? content.empty.followingTitle : content.empty.directoryTitle}</strong>
                <p>{hasFieldFilters ? content.empty.filteredText : filters.tab === 'following' ? content.empty.followingText : content.empty.directoryText}</p>
                {isFiltered && <Link href={applicationUrl("/members")} className="pm-members-profile-button" onClick={() => setTerm('')}>{content.empty.allLabel}</Link>}
            </section>}

            <LinkedPagination links={members.links} label={content.listing.paginationLabel}/>
            <p className="pm-members-privacy"><EditorialIcon src={content.listing.privacyIcon} size={16}><UsersRound size={16} aria-hidden="true"/></EditorialIcon>{content.listing.privacyText}</p>
        </div>
    </PublicLayout>;
}
