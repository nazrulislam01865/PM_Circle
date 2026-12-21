import { GrowthLayout, growthSearchUrl } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';
import { ArrowRight, Search } from 'lucide-react';

type Group = 'all' | 'challenges' | 'articles' | 'posts' | 'people';
type Row = { href: string; title: string; subtitle?: string | null };
const types: { key: Group; label: string }[] = [{ key: 'all', label: 'All' }, { key: 'challenges', label: 'Challenges' }, { key: 'articles', label: 'Articles' }, { key: 'posts', label: 'Community' }, { key: 'people', label: 'People' }];
export default function GrowthSearch({ query, selectedType, groups }: { query: string; selectedType: Group; groups: Partial<Record<Group, Row[]>> }) {
    const rows = types.flatMap(({ key, label }) => (groups[key] ?? []).map(row => ({ ...row, label })));
    return <GrowthLayout mainClassName="wrap section">
        <Head title="Search PMwaypoint" />
        <div className="intro"><h1>Search PMwaypoint</h1><p>Find challenges, articles, community conversations and people.</p></div>
        <form className="row growth-search-form" action={growthSearchUrl()} method="get">
            <input type="search" aria-label="Search PMwaypoint" name="q" placeholder="What are you looking for?" defaultValue={query} minLength={2} maxLength={100} required />
            {selectedType !== 'all' && <input type="hidden" name="type" value={selectedType} />}<button type="submit" className="btn"><Search className="ico" />Search</button>
        </form>
        <nav className="tabs" aria-label="Search result types">{types.map(({ key, label }) => <Link key={key} className={selectedType === key ? 'active' : ''} aria-current={selectedType === key ? 'page' : undefined}
            href={growthSearchUrl(new URLSearchParams({ q: query, type: key }))}>{label}</Link>)}</nav>
        {rows.length ? <div className="stack">{rows.map(row => <Link className="card between" key={row.href} href={applicationUrl(row.href)}><div><span className="tag">{row.label}</span><h3>{row.title}</h3>{row.subtitle && <p>{row.subtitle}</p>}</div><ArrowRight className="ico" /></Link>)}</div>
            : <div className="empty"><Search className="ico" /><p>{query.length < 2 ? 'Enter at least two characters to search.' : 'No matching results. Try a different search.'}</p></div>}
    </GrowthLayout>;
}
