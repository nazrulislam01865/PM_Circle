import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Pagination } from '@/components/pm/Pagination';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowRight, Bookmark, List, MessageCircle, TrendingUp, UserRound } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ScenarioLibraryCard, type LibraryScenario } from '@/components/scenarios/ScenarioLibraryCard';
import { ScenarioLibraryFilters, type ChallengeFilters } from '@/components/scenarios/ScenarioLibraryFilters';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import type { DashboardShellData } from '@/types/dashboard';

type Props = {
    scenarios: { data: LibraryScenario[]; total: number; current_page: number; last_page: number; };
    topics: { name: string }[];
    todaySlug: string | null;
    filters: ChallengeFilters;
    canInteract: boolean;
};
const tabs = [
    { id: 'library', label: 'All scenarios', icon: List },
    { id: 'open', label: 'Open discussions', icon: MessageCircle },
    { id: 'discussed', label: 'Most discussed', icon: TrendingUp },
    { id: 'mine', label: 'My participation', icon: UserRound },
    { id: 'saved', label: 'Saved scenarios', icon: Bookmark },
] as const;

export default function Index({ scenarios, topics, todaySlug, filters, canInteract }: Props) {
    const { available } = usePageVisibility();
    const { auth, memberShell } = usePage<{
        auth: { user: { id: number; onboarding_step: number; is_admin?: boolean } | null };
        memberShell?: DashboardShellData | null;
    }>().props;
    const memberView = Boolean(memberShell && auth?.user && !auth.user.is_admin && auth.user.onboarding_step >= 3);
    const libraryRoot = memberView ? '/dashboard/daily-challenge' : '/daily-challenge';
    const hrefBase = memberView ? libraryRoot : '/scenarios';
    const [search, setSearch] = useState(filters.search);
    const [joinAction, setJoinAction] = useState<string | null>(null);
    const [error, setError] = useState('');
    const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => { if (searchTimer.current === undefined) setSearch(filters.search); }, [filters.search]);
    useEffect(() => () => clearTimeout(searchTimer.current), []);

    const navigate = (changes: Partial<ChallengeFilters>, page?: number) => {
        clearTimeout(searchTimer.current);
        searchTimer.current = undefined;
        const next = { ...filters, search: search.trim(), ...changes };
        setError('');
        router.get(applicationUrl(libraryRoot), {
            ...Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== '' && !(['status', 'time'].includes(key) && value === 'all') && !(key === 'tab' && value === 'library') && !(key === 'sort' && value === 'latest'))),
            ...(page && page > 1 ? { page } : {}),
        }, { preserveState: true, preserveScroll: true, replace: true, onError: () => setError('Unable to apply filters. Please try again.') });
    };
    const changeSearch = (value: string) => {
        setSearch(value);
        clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => navigate({ search: value.trim() }), 400);
    };
    const submitSearch = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); navigate({ search: search.trim() }); };
    const reset = () => { setSearch(''); navigate({ tab: 'library', search: '', topic: '', status: 'all', time: 'all', sort: 'latest' }); };

    const emptyMessage = filters.tab === 'saved' && !auth?.user
        ? { title: 'Sign in to see saved scenarios', description: 'Create an account or log in to save scenarios.' }
        : filters.tab === 'mine' && !auth?.user
            ? { title: 'Sign in to see your participation', description: 'Create an account or log in to track the challenges you respond to.' }
            : filters.tab === 'saved' && !filters.search && !filters.topic && filters.status === 'all' && filters.time === 'all'
                ? { title: 'No saved scenarios yet', description: 'Use Save on any scenario to find it here later.' }
                : { title: 'No matching scenarios', description: 'Try a different topic, search, or time filter.' };

    const content = <>
        <Head title="Scenario Library · PMwaypoint" />
        <div className="pm-challenge-page">
            <div className={memberView ? undefined : "pm-container pm-challenge-container"}>
                <div className={memberView ? "pm-member-workspace-heading pm-challenge-heading-row" : "pm-challenge-heading-row"}>
                    <LegacyPageHeading><div><h1>Scenario Library</h1><p>Real project scenarios to think, decide, and learn together.</p></div></LegacyPageHeading>
                    {todaySlug && <Link className="pm-challenge-today-link" href={applicationUrl(`${hrefBase}/${encodeURIComponent(todaySlug)}`)}>Today's scenario <ArrowRight size={16} aria-hidden="true"/></Link>}
                </div>
                <div className="pm-challenge-tabs pm-member-tertiary-sticky pm-workspace-tabs" role="group" aria-label="Scenario views">
                    {tabs.filter(({ id }) => available(`${libraryRoot}?tab=${id}`)).map(({ id, label, icon: Icon }) => <button key={id} type="button" className={`pm-challenge-tab pm-workspace-tab ${filters.tab === id ? 'is-active' : ''}`} aria-pressed={filters.tab === id} onClick={() => navigate({ tab: id, status: 'all', sort: id === 'discussed' ? 'discussed' : 'latest' })}><Icon aria-hidden="true"/><span>{label}</span></button>)}
                </div>
                <ScenarioLibraryFilters filters={filters} topics={topics} search={search} onSearch={changeSearch} onSubmit={submitSearch} onChange={navigate} onReset={reset}/>
                {error && <p className="pm-error" role="alert">{error}</p>}
                <section className="pm-challenge-results" aria-label="Scenarios">
                    <p className="pm-challenge-result-count" aria-live="polite">{scenarios.total} {scenarios.total === 1 ? 'scenario' : 'scenarios'} · Publication times in Dhaka</p>
                    <div className="pm-challenge-results-list">
                        {scenarios.data.map(scenario => <ScenarioLibraryCard key={scenario.id} scenario={scenario} featured={scenario.slug === todaySlug && scenario.status === 'published'} canInteract={canInteract} onJoin={setJoinAction} hrefBase={hrefBase}/>)}
                        {scenarios.data.length === 0 && <div className="pm-challenge-empty">
                            <h2>{emptyMessage.title}</h2>
                            <p>{emptyMessage.description}</p>
                            <button type="button" className="pm-button pm-button-outline" onClick={reset}>Reset filters</button>
                        </div>}
                    </div>
                    {scenarios.last_page > 1 && <div className="pm-challenge-pagination"><Pagination current={scenarios.current_page} last={scenarios.last_page} label="Scenario pages" onPageChange={page => navigate({}, page)}/></div>}
                </section>
            </div>
        </div>
        <JoinCommunityDialog action={joinAction} onClose={() => setJoinAction(null)} hasAccount={!!auth?.user}/>
    </>;

    if (memberView && memberShell) return <MemberDashboardLayout dashboard={memberShell}>{content}</MemberDashboardLayout>;
    return <PublicLayout siteLayout active="/daily-challenge" joinLabel="Join free" banner={{ title: 'Scenario Library', description: 'Real project scenarios to think, decide, and learn together.' }}>{content}</PublicLayout>;
}
