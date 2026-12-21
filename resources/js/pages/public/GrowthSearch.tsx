import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { EditorialIcon } from '@/components/pm/EditorialIcon';
import { GrowthLayout, growthSearchUrl } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';
import { Search } from 'lucide-react';

import type searchCopy from '@/data/public-search.json';

type Group = 'all' | 'challenges' | 'articles' | 'posts' | 'people' | 'career';
type Row = { href: string; title: string; subtitle?: string | null };
const groupKeys: Group[] = ['all', 'challenges', 'articles', 'posts', 'people', 'career'];

export default function GrowthSearch({ query, selectedType, groups, pageCopy: copy }: {
    pageCopy: typeof searchCopy; query: string; selectedType: Group; groups: Partial<Record<Group | 'platform', Row[]>>;
}) {
    const types = groupKeys.map(key => ({ key, label: copy.filters[key] }));
    const rows = [...types.flatMap(({ key, label }) => (groups[key] ?? []).map(row => ({ ...row, label }))),
        ...(groups.platform ?? []).map(row => ({ ...row, label: copy.filters.platform }))];
    return <GrowthLayout mainClassName="wrap section">
        <Head title={copy.banner.pageTitle} />
        <div className="intro"><h1>{copy.banner.title}</h1><p>{copy.banner.description}</p></div>
        <PublicPageCover image={copy.banner.image} alt={copy.banner.imageAlt}/>
        <form className="filters growth-search-form" action={growthSearchUrl()} method="get" role="search">
            <input type="search" aria-label={copy.filters.searchLabel} name="q" placeholder={copy.filters.searchLabel} defaultValue={query}
                minLength={2} maxLength={100} required onBlur={event => {
                    if (event.relatedTarget instanceof HTMLSelectElement) return;
                    const next = event.currentTarget.value.trim();
                    if (next.length >= 2 && next !== query) event.currentTarget.form?.requestSubmit();
                }} />
            <select name="type" aria-label={copy.filters.typeLabel} defaultValue={selectedType} onChange={event => {
                const form = event.currentTarget.form;
                const value = form?.querySelector<HTMLInputElement>('input[name="q"]')?.value.trim() ?? '';
                if (value.length >= 2) form?.requestSubmit();
            }}>
                {types.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
            <button type="submit" className="sr-only">{copy.filters.action}</button>
        </form>
        {query.length >= 2 && <p aria-live="polite">{rows.length} {rows.length === 1 ? copy.results.oneResult : copy.results.manyResults}</p>}
        {rows.length ? <div className="stack growth-search-results">
            {rows.map(row => <Link className="card" key={row.href} href={applicationUrl(row.href)}>
                <span className="tag">{row.label}</span><h3>{row.title}</h3>{row.subtitle && <p>{row.subtitle}</p>}
            </Link>)}
        </div> : <div className="empty"><EditorialIcon src={copy.results.emptyIcon} size={20} className="ico"><Search className="ico" aria-hidden="true" /></EditorialIcon>
            <p>{query.length < 2 ? copy.results.prompt : copy.results.empty}</p>
        </div>}
    </GrowthLayout>;
}
