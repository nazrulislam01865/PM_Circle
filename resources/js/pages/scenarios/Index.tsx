import type challengePage from '@/data/daily-challenge.json';
import { Head, Link, router } from '@inertiajs/react';
import { Check, Clock, Grid2X2, List } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { useApplicationPage } from '@/hooks/use-application-page';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import { GrowthScenarioCard, type GrowthScenario } from '@/components/scenarios/GrowthScenarioCard';
import { SectionIcon } from '@/components/pm/EditorialSectionIcon';
import { ScenarioImage } from '@/components/scenarios/ScenarioImage';
import type { ChallengeFilters } from '@/components/scenarios/ScenarioLibraryFilters';
import '../../../css/pm-growth-challenge.css';

type Filters = ChallengeFilters & { level: string; completion: string };
type Props = {
    content: typeof challengePage;
    scenarios: { data: GrowthScenario[]; total: number; current_page: number; last_page: number };
    topics: { name: string }[];
    levels: string[];
    todaySlug: string | null;
    featured: Pick<GrowthScenario, 'id' | 'slug' | 'title' | 'summary' | 'minutes' | 'published_at' | 'cover_image_path'> | null;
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
    content,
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
            <Head title={content.banner.title + ' · PMwaypoint'} />
            <div className="intro">
                <span className="tag">{content.banner.eyebrow}</span>
                <h1>{content.banner.title}</h1>
                <p>{content.banner.description}</p>
            </div>
            <div className="bento">
                <div className="feature card">
                    <div>
                        <span className="tag">
                            {featured
                                ? content.featured.label + ' · ' +
                                  new Date(featured.published_at).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      timeZone: 'Asia/Dhaka',
                                  })
                                : content.featured.label}
                        </span>
                        <h2>{featured?.title ?? content.featured.emptyTitle}</h2>
                        <p>
                            {featured?.summary ?? content.featured.emptyDescription}
                        </p>
                    </div>
                    {featured && <figure className="gc-feature-art" aria-hidden="true">
                        {featured.cover_image_path
                            ? <ScenarioImage scenario={{ ...featured, topics: [] }} loading="lazy" />
                            : <img src={applicationUrl(content.featured.image || '/images/home/growth/delivery-tradeoff.webp')} width={1280} height={720} loading="lazy" decoding="async" alt="" />}
                    </figure>}
                    <div className="gc-cta">
                        {featured ? (
                            <Link className="btn mintbtn" href={applicationUrl(detail(featured.slug))}>
                                {content.featured.startLabel}
                            </Link>
                        ) : (
                            <a className="btn mintbtn" href="#challenge-library">
                                {content.featured.libraryLabel}
                            </a>
                        )}
                    </div>
                </div>
                <div className="card mintcard">
                    <div className="between">
                        <SectionIcon icon={content.practice.icon} fallback={<Clock className="ico" />} />
                        <span className="tag green">{content.practice.badge}</span>
                    </div>
                    <h2 className="gc-feature-time">
                        {featured?.minutes ? featured.minutes + ' min.' : content.practice.emptyLabel}
                    </h2>
                    <h3>{content.practice.title}</h3>
                    <p>{content.practice.description}</p>
                </div>
            </div>
            <div className={'grid gc-top-grid ' + (member ? 'g2' : '')}>
                <div className="card">
                    <h3>{content.week.title}</h3>
                    <div className="spacer" />
                    <div className="week">
                        {(week ?? []).map((d) => {
                            const contents = (
                                <>
                                    <small>{d.weekday}</small>
                                    <b>{d.number}</b>
                                    {d.today ? (
                                        content.week.todayLabel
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
                            <h3>{content.progress.title}</h3>
                            {available(root + '?tab=mine') && (
                                <Link href={applicationUrl('/dashboard?growth=progress')} className="link">
                                    {content.progress.linkLabel}
                                </Link>
                            )}
                        </div>
                        <div className="grid g3 gc-top-grid">
                            {count(progress.completed, content.progress.completedLabel)}
                            {count(progress.average, content.progress.averageLabel)}
                            {count(
                                progress.streak + ' ' + (progress.streak === 1 ? 'day' : 'days'),
                                content.progress.streakLabel,
                            )}
                        </div>
                    </div>
                )}
            </div>
            <section id="challenge-library" className="section">
                <div className="sectionhead">
                    <div>
                        <h2>{content.library.title}</h2>
                        <p>{content.library.description}</p>
                    </div>
                </div>
                <div className="tabs">
                    {(
                        [
                            ['library', content.library.allTab],
                            ['open', content.library.openTab],
                            ['discussed', content.library.discussedTab],
                            ...(member
                                ? [
                                      ['mine', content.library.activityTab],
                                      ['saved', content.library.savedTab],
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
                        aria-label={content.filters.searchLabel}
                        placeholder={content.filters.searchLabel}
                        maxLength={80}
                        value={query}
                        onChange={(e) => changeSearch(e.target.value)}
                    />
                    <select
                        aria-label="Topic"
                        value={filters.topic ?? ''}
                        onChange={(e) => navigate({ topic: e.target.value })}
                    >
                        <option value="">{content.filters.topicLabel}</option>
                        {topics.map((t) => (
                            <option key={t.name}>{t.name}</option>
                        ))}
                    </select>
                    <select
                        aria-label="Level"
                        value={filters.level ?? ''}
                        onChange={(e) => navigate({ level: e.target.value })}
                    >
                        <option value="">{content.filters.levelLabel}</option>
                        {(levels ?? []).map((l) => (
                            <option key={l}>{l}</option>
                        ))}
                    </select>
                    <select
                        aria-label="Completion status"
                        value={filters.completion ?? ''}
                        onChange={(e) => navigate({ completion: e.target.value })}
                    >
                        <option value="">{content.filters.statusLabel}</option>
                        <option value="completed">{content.filters.completeLabel}</option>
                        <option value="incomplete">{content.filters.incompleteLabel}</option>
                    </select>
                    <select
                        aria-label="Sort"
                        value={filters.sort}
                        onChange={(e) => navigate({ sort: e.target.value as Filters['sort'], ...(filters.tab === 'discussed' && e.target.value !== 'discussed' ? { tab: 'library' as const } : {}) })}
                    >
                        <option value="latest">{content.filters.latestLabel}</option>
                        <option value="oldest">{content.filters.oldestLabel}</option>
                        <option value="discussed">{content.filters.discussedLabel}</option>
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
                    <summary>{content.filters.moreLabel}</summary>
                    <div className="filters">
                        <select aria-label="Discussion status" value={filters.status} onChange={(e) => navigate({ status: e.target.value as Filters['status'], ...(filters.tab === 'open' && e.target.value !== 'open' ? { tab: 'library' as const } : {}) })}>
                            <option value="all">{content.filters.allDiscussions}</option>
                            <option value="open">{content.filters.openLabel}</option>
                            <option value="closed">{content.filters.closedLabel}</option>
                        </select>
                        <select aria-label="Publication date" value={filters.time} onChange={(e) => navigate({ time: e.target.value as Filters['time'] })}>
                            <option value="all">{content.filters.allDates}</option>
                            <option value="30d">{content.filters.monthLabel}</option>
                            <option value="3m">{content.filters.quarterLabel}</option>
                            <option value="year">{content.filters.yearLabel}</option>
                        </select>
                        <button type="button" className="btn outline" onClick={resetFilters}>{content.library.resetLabel}</button>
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
                    <p>{content.library.emptyText}</p>
                    <button className="btn outline" type="button" onClick={resetFilters}>{content.library.resetLabel}</button>
                </div>}
                {scenarios.current_page < scenarios.last_page && (
                    <div className="gc-more">
                        <button
                            type="button"
                            disabled={busy}
                            className="btn outline"
                            onClick={() => navigate({}, scenarios.current_page + 1, true)}
                        >
                            {content.library.moreLabel}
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
