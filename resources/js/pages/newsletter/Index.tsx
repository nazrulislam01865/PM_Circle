import { Head, Link, router, usePage } from '@inertiajs/react';
import { BookOpen, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { GrowthNewsCard, shortDate, storyPath, type NewsStory } from '@/components/newsroom/GrowthNewsCard';
import '../../../css/pm-growth-news.css';

type Filters = { q: string; type: string; topic: string; geo: string };
type Props = {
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

function NewsList({ issues, saved, filters, facets }: Props) {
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
                <h1>News &amp; Insights</h1>
                <p>Stay curious. Stay ahead.</p>
            </header>
            <div className="notice">
                <Sparkles className="ico" aria-hidden="true" />{' '}
                <strong>AI-assisted editorial content.</strong> Read the sources and editorial notes alongside
                each story.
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
                    aria-label="Search news and insights"
                    type="search"
                    placeholder="Search news and insights"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onBlur={(e) => {
                        if (q.trim() !== filters.q && !e.currentTarget.form?.contains(e.relatedTarget))
                            browse({ q: q.trim() });
                    }}
                />
                {(
                    [
                        ['type', 'All types', facets.types],
                        ['topic', 'All topics', facets.topics],
                        ['geo', 'All geographies', facets.geographies],
                    ] as const
                ).map(([key, label, choices]) => (
                    <select
                        key={key}
                        aria-label={label}
                        value={filters[key]}
                        onChange={(e) => browse({ [key]: e.target.value })}
                    >
                        <option value="">{label}</option>
                        {[...new Set([...choices, ...(filters[key] ? [filters[key]] : [])])].map((c) => (
                            <option key={c}>{c}</option>
                        ))}
                    </select>
                ))}
            </form>
            <nav className="tabs" aria-label="Newsroom views">
                <Link
                    href={currentUrl(filters, false)}
                    preserveScroll
                    className={!saved ? 'active' : ''}
                    aria-current={!saved ? 'page' : undefined}
                >
                    Latest stories
                </Link>
                {(member || saved) && (
                    <Link
                        href={currentUrl(filters, true)}
                        preserveScroll
                        className={saved ? 'active' : ''}
                        aria-current={saved ? 'page' : undefined}
                    >
                        Saved
                    </Link>
                )}
            </nav>
            {!filtered && all.length > 0 && (
                <>
                    <section className="tiles growth-news-tiles" aria-label="Featured stories">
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
                                <h3>Daily Brief</h3>
                                <small>
                                    {shortDate(all[4].published_at)} · {Math.min(3, all.length - 4)} things to
                                    know
                                </small>
                            </div>
                            <div className="grid g3 growth-news-spaced">
                                {all.slice(4, 7).map((s) => (
                                    <Link key={s.slug} href={applicationUrl(storyPath(s.slug))}>
                                        <div className="meta">
                                            {[s.kind, s.geography].filter(Boolean).join(' · ')}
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
                        <h2>{filtered ? 'Search results' : 'More news & insights'}</h2>
                        <p>
                            {filtered
                                ? `${Math.max(0, issues.total - hidden.length)} stories`
                                : 'Explore perspectives across industries.'}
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
                        <BookOpen className="ico" />
                        <p>
                            {saved && !member
                                ? 'Sign in to see your saved articles.'
                                : saved
                                  ? 'No saved articles match these filters.'
                                  : filtered
                                    ? 'No matching articles.'
                                    : 'No published articles yet.'}
                        </p>
                        {saved && !member && (
                            <Link className="link" href={applicationUrl('/login')}>
                                Sign in
                            </Link>
                        )}
                    </div>
                )}
                {issues.page > 1 && !prior.length && (
                    <Link className="link" href={currentUrl(filters, saved)}>
                        Back to first page
                    </Link>
                )}
                {issues.page < issues.pages && (
                    <button className="btn outline" type="button" disabled={loading} onClick={more}>
                        {loading ? 'Loading…' : 'Load more'}
                    </button>
                )}
            </section>
            {available('/daily-challenge') && (
                <div className="card mintcard between">
                    <div>
                        <h3>Put what you read into practice.</h3>
                        <p>Try today’s Daily Challenge.</p>
                    </div>
                    <Link href={applicationUrl('/daily-challenge')} className="btn outline">
                        Explore challenges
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
            <Head title="News & Insights" />
            <NewsList key={currentUrl(props.filters, props.saved)} {...props} />
        </GrowthLayout>
    );
}
