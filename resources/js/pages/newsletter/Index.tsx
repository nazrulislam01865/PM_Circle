import { PMDropdown } from '@/components/pm/PMDropdown';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { BookOpen, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { readerTopic } from '@/lib/public-editorial-label';
import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { GrowthNewsCard, shortDate, storyPath, type NewsStory } from '@/components/newsroom/GrowthNewsCard';
import '../../../css/pm-growth-news.css';

type Filters = { q: string; type: string; topic: string; geo: string };
import type newsroomCopy from '@/data/newsroom.json';
import { SectionIcon } from '@/components/pm/EditorialSectionIcon';
import { PublicPageCover } from '@/components/pm/PublicPageCover';

type Props = { pageCopy: typeof newsroomCopy;
    issues: { data: NewsStory[]; page: number; pages: number; total: number };
    saved: boolean;
    filters: Filters;
    facets: { types: string[]; topics: string[]; geographies: string[] };
};
const currentUrl = (f: Filters, saved: boolean, page = 1) => {
    const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    if (saved) params.set('saved', '1');
    if (page > 1) params.set('page', String(page));
    return applicationUrl('/newsroom' + (params.size ? '?' + params : ''));
};

function NewsList({ issues, saved, filters, facets, pageCopy: c }: Props) {
    const member = usePage<{ auth?: { user?: { is_admin?: boolean } | null } }>().props.auth?.user;
    const { available } = usePageVisibility();
    const [q, setQ] = useState(filters.q);
    const [prior, setPrior] = useState<NewsStory[]>([]);
    const [hidden, setHidden] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    useEffect(() => {
        setQ(filters.q);
    }, [filters.q]);
    const all = [
        ...new Map(
            [...prior, ...issues.data].filter((s) => !hidden.includes(s.slug)).map((s) => [s.slug, s]),
        ).values(),
    ];
    const filtered = saved || Object.values(filters).some(Boolean) || (issues.page > 1 && !prior.length);
    const browse = (next: Partial<Filters>) =>
        router.get(currentUrl({ ...filters, q, ...next }, saved), {}, { preserveScroll: true });
    const changeSaved = (s: NewsStory, b: boolean) => {
        if (saved && !b) setHidden((v) => [...v, s.slug]);
    };
    const more = () => {
        if (loading) return;
        setLoading(true);
        const before = all;
        router.get(
            currentUrl(filters, saved, issues.page + 1),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                only: ['issues'],
                onSuccess: () => setPrior(before),
                onFinish: () => setLoading(false),
            },
        );
    };
    return (
        <div className="growth-news">
            <header className="intro">
                <h1>{c.banner.title}</h1>
                <p>{c.banner.description}</p>
                <PublicPageCover image={c.banner.image} alt={c.banner.imageAlt}/>
            </header>
            <div className="notice">
                <SectionIcon icon={c.editorial.icon} fallback={<Sparkles className="ico" aria-hidden="true" />} />{' '}
                <strong>{c.editorial.title}</strong>{' '}{c.editorial.description}
            </div>
            <form
                className="filters"
                role="search"
                onSubmit={(event) => {
                    event.preventDefault();
                    browse({ q: q.trim() });
                }}
            >
                <input
                    aria-label={c.filters.searchLabel}
                    type="search"
                    placeholder={c.filters.searchLabel}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onBlur={(e) => {
                        if (q.trim() !== filters.q && !e.currentTarget.form?.contains(e.relatedTarget))
                            browse({ q: q.trim() });
                    }}
                />
                {(
                    [
                        ['type', c.filters.allTypes, facets.types],
                        ['topic', c.filters.allTopics, facets.topics],
                        ['geo', c.filters.allAreas, facets.geographies],
                    ] as const
                ).map(([key, label, choices]) => (
                    <PMDropdown
                        key={key}
                        id={'newsroom-filter-' + key}
                        className="pm-editorial-filter"
                        aria-label={label}
                        placeholder={label}
                        value={filters[key] ? 'topic:' + filters[key] : 'all'}
                        required
                        options={[
                            { value: 'all', label },
                            ...[...new Set([...choices, ...(filters[key] ? [filters[key]] : [])])]
                                .filter(Boolean).map(choice => ({ value: 'topic:' + choice, label: choice })),
                        ]}
                        onValueChange={value => browse({ [key]: value === 'all' ? '' : value.slice(6) })}
                    />
                ))}
            </form>
            <nav className="tabs" aria-label="Newsroom views">
                <Link
                    href={currentUrl(filters, false)}
                    preserveScroll
                    className={!saved ? 'active' : ''}
                    aria-current={!saved ? 'page' : undefined}
                >
                    {c.filters.latest}
                </Link>
                {(member || saved) && (
                    <Link
                        href={currentUrl(filters, true)}
                        preserveScroll
                        className={saved ? 'active' : ''}
                        aria-current={saved ? 'page' : undefined}
                    >
                        {c.filters.saved}
                    </Link>
                )}
            </nav>
            {!filtered && all.length > 0 && (
                <>
                    <section className="tiles growth-news-tiles" aria-label={c.features.featured}>
                        <div className="lead">
                            <GrowthNewsCard key={all[0].slug} story={all[0]} />
                        </div>
                        <div className="stack">
                            {all.slice(1, 4).map((s, i) => (
                                <GrowthNewsCard key={s.slug} story={s} index={i + 1} compact />
                            ))}
                        </div>
                    </section>
                    {all.length > 4 && (
                        <section className="card soft">
                            <div className="between">
                                <h3>{c.features.title}</h3>
                                <small>
                                    {shortDate(all[4].published_at)} · {Math.min(3, all.length - 4)} {c.features.description}
                                </small>
                            </div>
                            <div className="grid g3 growth-news-spaced">
                                {all.slice(4, 7).map((s) => (
                                    <Link key={s.slug} href={applicationUrl(storyPath(s.slug))}>
                                        <div className="meta">
                                            {[readerTopic(s.category, s.tags), s.geography].filter(Boolean).join(' · ')}
                                        </div>
                                        <h4>{s.title}</h4>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    )}
                </>
            )}
            <section className="section">
                <header className="sectionhead">
                    <div>
                        <h2>{filtered ? c.listing.results : c.listing.title}</h2>
                        <p>
                            {filtered
                                ? `${Math.max(0, issues.total - hidden.length)} stories`
                                : c.listing.description}
                        </p>
                    </div>
                </header>
                <div className="grid g3">
                    {all.slice(filtered ? 0 : 4).map((s, i) => (
                        <GrowthNewsCard
                            key={s.slug}
                            story={s}
                            index={i}
                            onSaved={(now) => changeSaved(s, now)}
                        />
                    ))}
                </div>
                {!all.length && (
                    <div className="empty">
                        <SectionIcon icon={c.listing.emptyIcon} fallback={<BookOpen className="ico" />} />
                        <p>
                            {saved && !member
                                ? c.listing.guestEmpty
                                : saved
                                  ? c.listing.emptySaved
                                  : filtered
                                    ? c.listing.emptyFiltered
                                    : c.listing.empty}
                        </p>
                        {saved && !member && (
                            <Link className="link" href={applicationUrl('/login')}>
                                {c.listing.signIn}
                            </Link>
                        )}
                    </div>
                )}
                {issues.page > 1 && !prior.length && (
                    <Link className="link" href={currentUrl(filters, saved)}>
                        {c.listing.back}
                    </Link>
                )}
                {issues.page < issues.pages && (
                    <button className="btn outline" type="button" disabled={loading} onClick={more}>
                        {loading ? c.listing.loading : c.listing.load}
                    </button>
                )}
            </section>
            {available('/daily-challenge') && (
                <div className="card mintcard between">
                    <div>
                        <h3>{c.practice.title}</h3>
                        <p>{c.practice.description}</p>
                    </div>
                    <Link href={applicationUrl('/daily-challenge')} className="btn outline">
                        {c.practice.action}
                    </Link>
                </div>
            )}
            <div className="spacer" />
        </div>
    );
}
export default function NewsletterIndex(props: Props) {
    return (
        <GrowthLayout mainClassName="wrap">
            <Head title={props.pageCopy.banner.title}><meta name="description" content={props.pageCopy.banner.description}/></Head>
            <NewsList key={currentUrl(props.filters, props.saved)} {...props} />
        </GrowthLayout>
    );
}
