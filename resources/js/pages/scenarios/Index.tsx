import { Head, Link, router } from '@inertiajs/react';
import { Check, Clock, Grid2X2, List } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { useApplicationPage } from '@/hooks/use-application-page';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import { GrowthScenarioCard, type GrowthScenario } from '@/components/scenarios/GrowthScenarioCard';
import type { ChallengeFilters } from '@/components/scenarios/ScenarioLibraryFilters';
import '../../../css/pm-growth-challenge.css';

type Filters = ChallengeFilters & { level: string; completion: string };
type Props = {
    scenarios: { data: GrowthScenario[]; total: number; current_page: number; last_page: number };
    topics: { name: string }[];
    levels: string[];
    todaySlug: string | null;
    featured: Pick<GrowthScenario, 'slug' | 'title' | 'summary' | 'minutes' | 'published_at'> | null;
    week: {
        date: string;
        weekday: string;
        number: number;
        today: boolean;
        slug: string | null;
        completed?: boolean;
    }[];
    progress: { completed: number; average: number | null; streak: number } | null;
    filters: Filters;
    canInteract: boolean;
};
export default function Index({
    scenarios,
    topics,
    levels,
    todaySlug,
    featured,
    week,
    progress,
    filters,
    canInteract,
}: Props) {
    const { auth, memberShell } = useApplicationPage<{
        auth: { user: { is_admin?: boolean } | null };
        memberShell?: unknown;
    }>().props;
    const member = Boolean(auth?.user && !auth.user.is_admin && memberShell);
    const root = member ? '/dashboard/daily-challenge' : '/daily-challenge';
    const detail = (slug: string) => (member ? root : '/scenarios') + '/' + encodeURIComponent(slug);
    const [query, setQuery] = useState(filters.search);
    const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const [layout, setLayout] = useState('grid');
    const [join, setJoin] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [appended, setAppended] = useState<GrowthScenario[]>([]);
    const [busy, setBusy] = useState(false);
    const { available } = usePageVisibility();
    useEffect(() => {
        if (searchTimer.current === undefined) setQuery(filters.search);
    }, [filters.search]);
    useEffect(() => () => clearTimeout(searchTimer.current), []);
    function navigate(change: Partial<Filters>, page = 1, more = false) {
        clearTimeout(searchTimer.current);
        searchTimer.current = undefined;
        const next = { ...filters, search: query.trim(), ...change };
        const values = Object.fromEntries(
            Object.entries(next).filter(
                ([k, v]) =>
                    v &&
                    v !== 'all' &&
                    !(k === 'tab' && v === 'library') &&
                    !(k === 'sort' && v === 'latest'),
            ),
        );
        setError('');
        const prev = more ? [...appended, ...scenarios.data] : [];
        router.get(
            applicationUrl(root),
            { ...values, ...(page > 1 ? { page } : {}) },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setBusy(true),
                onSuccess: () => setAppended(prev),
                onError: () => setError('Unable to load these challenges. Please try again.'),
                onFinish: () => setBusy(false),
            },
        );
    }
    function changeSearch(value: string) {
        setQuery(value);
        clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => navigate({ search: value.trim() }), 350);
    }
    function resetFilters() {
        setQuery('');
        navigate({ tab: 'library', search: '', topic: '', status: 'all', time: 'all', sort: 'latest', level: '', completion: '' });
    }
    const cards = [...new Map([...appended, ...scenarios.data].map((s) => [s.id, s])).values()];
    const count = (n: number | string | null, label: string) => (
        <div className="stat">
            <strong>{n ?? '—'}</strong>
            <p>{label}</p>
        </div>
    );
    return (
        <GrowthLayout mainClassName="wrap gc-page">
            <Head title="Daily Challenge · PMwaypoint" />
            <div className="intro">
                <span className="tag">Daily brain gym</span>
                <h1>Daily Challenge</h1>
                <p>Exercise your thinking, one real professional situation at a time.</p>
            </div>
            <div className="bento">
                <div className="feature card">
                    <div>
                        <span className="tag">
                            {featured
                                ? 'Today’s challenge · ' +
                                  new Date(featured.published_at).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      timeZone: 'Asia/Dhaka',
                                  })
                                : 'Today’s challenge'}
                        </span>
                        <h2>{featured?.title ?? 'No challenge published today'}</h2>
                        <p>
                            {featured?.summary ?? 'Explore an available situation in the challenge library.'}
                        </p>
                    </div>
                    <div className="gc-cta">
                        {featured ? (
                            <Link className="btn mintbtn" href={applicationUrl(detail(featured.slug))}>
                                Take today’s challenge
                            </Link>
                        ) : (
                            <a className="btn mintbtn" href="#challenge-library">
                                Explore the library
                            </a>
                        )}
                    </div>
                </div>
                <div className="card mintcard">
                    <div className="between">
                        <Clock className="ico" />
                        <span className="tag green">Every day</span>
                    </div>
                    <h2 className="gc-feature-time">
                        {featured?.minutes ? featured.minutes + ' min.' : 'Practice.'}
                    </h2>
                    <h3>One real situation.</h3>
                    <p>Think it through, write your response and get AI-assisted feedback.</p>
                </div>
            </div>
            <div className={'grid gc-top-grid ' + (member ? 'g2' : '')}>
                <div className="card">
                    <h3>This week</h3>
                    <div className="spacer" />
                    <div className="week">
                        {(week ?? []).map((d) => {
                            const contents = (
                                <>
                                    <small>{d.weekday}</small>
                                    <b>{d.number}</b>
                                    {d.today ? (
                                        'Today'
                                    ) : d.completed ? (
                                        <Check className="ico" aria-label="Completed" />
                                    ) : (
                                        '·'
                                    )}
                                </>
                            );
                            const cl = 'day' + (d.today ? ' active' : '');
                            return d.slug ? (
                                <Link
                                    href={applicationUrl(detail(d.slug))}
                                    className={cl}
                                    key={d.date}
                                    aria-label={d.date + ' challenge'}
                                >
                                    {contents}
                                </Link>
                            ) : (
                                <span
                                    className={cl}
                                    key={d.date}
                                    aria-label={'No published challenge for ' + d.date}
                                >
                                    {contents}
                                </span>
                            );
                        })}
                    </div>
                </div>
                {member && progress && (
                    <div className="card">
                        <div className="between">
                            <h3>Your progress</h3>
                            {available(root + '?tab=mine') && (
                                <Link href={applicationUrl('/dashboard?growth=progress')} className="link">
                                    View progress
                                </Link>
                            )}
                        </div>
                        <div className="grid g3 gc-top-grid">
                            {count(progress.completed, 'Completed')}
                            {count(progress.average, 'Average score')}
                            {count(
                                progress.streak + ' ' + (progress.streak === 1 ? 'day' : 'days'),
                                'Streak',
                            )}
                        </div>
                    </div>
                )}
            </div>
            <section id="challenge-library" className="section">
                <div className="sectionhead">
                    <div>
                        <h2>Challenge library</h2>
                        <p>Find something to think about.</p>
                    </div>
                </div>
                <div className="tabs">
                    {(
                        [
                            ['library', 'All Challenges'],
                            ['open', 'Open discussions'],
                            ['discussed', 'Most discussed'],
                            ...(member
                                ? [
                                      ['mine', 'My Activity'],
                                      ['saved', 'Saved'],
                                  ]
                                : []),
                        ] as [Filters['tab'], string][]
                    )
                        .filter(([id]) => available(root + '?tab=' + id))
                        .map(([id, title]) => (
                            <button
                                type="button"
                                key={id}
                                aria-pressed={filters.tab === id}
                                className={filters.tab === id ? 'active' : ''}
                                onClick={() => navigate({ tab: id, status: 'all', sort: id === 'discussed' ? 'discussed' : 'latest' })}
                            >
                                {title}
                            </button>
                        ))}
                </div>
                <form
                    className="filters"
                    role="search"
                    onSubmit={(e) => {
                        e.preventDefault();
                        navigate({});
                    }}
                >
                    <input
                        type="search"
                        aria-label="Search challenges"
                        placeholder="Search challenges"
                        maxLength={80}
                        value={query}
                        onChange={(e) => changeSearch(e.target.value)}
                    />
                    <select
                        aria-label="Topic"
                        value={filters.topic ?? ''}
                        onChange={(e) => navigate({ topic: e.target.value })}
                    >
                        <option value="">All topics</option>
                        {topics.map((t) => (
                            <option key={t.name}>{t.name}</option>
                        ))}
                    </select>
                    <select
                        aria-label="Level"
                        value={filters.level ?? ''}
                        onChange={(e) => navigate({ level: e.target.value })}
                    >
                        <option value="">All levels</option>
                        {(levels ?? []).map((l) => (
                            <option key={l}>{l}</option>
                        ))}
                    </select>
                    <select
                        aria-label="Completion status"
                        value={filters.completion ?? ''}
                        onChange={(e) => navigate({ completion: e.target.value })}
                    >
                        <option value="">All statuses</option>
                        <option value="completed">Completed</option>
                        <option value="incomplete">Not completed</option>
                    </select>
                    <select
                        aria-label="Sort"
                        value={filters.sort}
                        onChange={(e) => navigate({ sort: e.target.value as Filters['sort'], ...(filters.tab === 'discussed' && e.target.value !== 'discussed' ? { tab: 'library' as const } : {}) })}
                    >
                        <option value="latest">Newest</option>
                        <option value="oldest">Oldest</option>
                        <option value="discussed">Most discussed</option>
                    </select>
                    <button
                        type="button"
                        className="icon"
                        aria-label="Grid view"
                        aria-pressed={layout === 'grid'}
                        onClick={() => setLayout('grid')}
                    >
                        <Grid2X2 className="ico" />
                    </button>
                    <button
                        type="button"
                        className="icon"
                        aria-label="List view"
                        aria-pressed={layout === 'list'}
                        onClick={() => setLayout('list')}
                    >
                        <List className="ico" />
                    </button>
                </form>
                <details className="gc-extra-filters" open={filters.status !== 'all' || filters.time !== 'all' ? true : undefined}>
                    <summary>More filters</summary>
                    <div className="filters">
                        <select aria-label="Discussion status" value={filters.status} onChange={(e) => navigate({ status: e.target.value as Filters['status'], ...(filters.tab === 'open' && e.target.value !== 'open' ? { tab: 'library' as const } : {}) })}>
                            <option value="all">All discussions</option>
                            <option value="open">Open discussions</option>
                            <option value="closed">Closed discussions</option>
                        </select>
                        <select aria-label="Publication date" value={filters.time} onChange={(e) => navigate({ time: e.target.value as Filters['time'] })}>
                            <option value="all">All dates</option>
                            <option value="30d">Last 30 days</option>
                            <option value="3m">Last 3 months</option>
                            <option value="year">This year</option>
                        </select>
                        <button type="button" className="btn outline" onClick={resetFilters}>Reset filters</button>
                    </div>
                </details>
                <p className="small" aria-live="polite">{scenarios.total} {scenarios.total === 1 ? 'challenge' : 'challenges'}</p>
                {error && <p role="alert">{error}</p>}
                <div aria-busy={busy} className={'grid g3 ' + (layout === 'list' ? 'listmode' : member ? '' : 'gc-public-grid')}>
                    {cards.map((s, i) => (
                        <GrowthScenarioCard
                            key={s.id}
                            scenario={s}
                            href={detail(s.slug)}
                            signedIn={Boolean(auth?.user)}
                            current={s.slug === todaySlug}
                            canInteract={canInteract}
                            onJoin={setJoin}
                            tone={i}
                        />
                    ))}
                </div>
                {!cards.length && <div className="empty">
                    <p>No challenges match these filters.</p>
                    <button className="btn outline" type="button" onClick={resetFilters}>Reset filters</button>
                </div>}
                {scenarios.current_page < scenarios.last_page && (
                    <div className="gc-more">
                        <button
                            type="button"
                            disabled={busy}
                            className="btn outline"
                            onClick={() => navigate({}, scenarios.current_page + 1, true)}
                        >
                            Load more
                        </button>
                    </div>
                )}
            </section>
            <JoinCommunityDialog
                action={join}
                onClose={() => setJoin(null)}
                hasAccount={Boolean(auth?.user)}
            />
        </GrowthLayout>
    );
}
