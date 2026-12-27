import { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { PMDropdown } from '@/components/pm/PMDropdown';
import type { FeedFilterValues } from '@/types/dashboard';

const defaultLabels = { searchLabel: 'Search posts', postTypeLabel: 'Post type', allPostTypes: 'All post types', topicLabel: 'Topic', allTopics: 'All topics' };

/** The Home and Community feeds share this: search, post type, topic and sort. Phones fold the lists behind one button. */
export function FeedFilters({ values, formats, topics, onChange, labels, sortable = true }: {
    /** Community's texts can be changed by an administrator. */
    labels?: Partial<typeof defaultLabels>;
    /** Community sorts with its own tabs instead. */
    sortable?: boolean;
    values: FeedFilterValues;
    formats: string[];
    topics: string[];
    onChange: (next: FeedFilterValues) => void;
}) {
    const text = { ...defaultLabels, ...labels };
    const [search, setSearch] = useState(values.search);
    const [expanded, setExpanded] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    // A delayed search must use the newest filters, not the ones from when typing began.
    const latest = useRef({ values, onChange });
    latest.current = { values, onChange };
    const sent = useRef(values.search);

    useEffect(() => () => clearTimeout(timer.current), []);
    // Follow outside changes such as Back or Clear, but never overwrite text still being typed.
    useEffect(() => {
        if (values.search !== sent.current) { sent.current = values.search; setSearch(values.search); }
    }, [values.search]);

    const apply = (change: Partial<FeedFilterValues>) => {
        clearTimeout(timer.current);
        const next = { ...latest.current.values, search: search.trim(), ...change };
        sent.current = next.search;
        latest.current.onChange(next);
    };
    const type = (typed: string) => {
        setSearch(typed);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            sent.current = typed.trim();
            latest.current.onChange({ ...latest.current.values, search: typed.trim() });
        }, 350);
    };
    const active = [values.topic !== 'All', values.tag !== '', sortable && values.sort !== 'newest'].filter(Boolean).length;
    const clear = () => { setSearch(''); apply({ topic: 'All', tag: '', sort: 'newest', search: '' }); };

    return <form role="search" className={`pm-home-filters${expanded ? ' is-expanded' : ''}`} onSubmit={event => { event.preventDefault(); apply({}); }}>
        <div className="pm-home-filters-search">
            <Search size={18} aria-hidden="true"/>
            <input type="search" maxLength={80} aria-label={text.searchLabel} placeholder={text.searchLabel} value={search} onChange={event => type(event.target.value)}/>
        </div>
        <button type="button" className="pm-home-filters-toggle" aria-expanded={expanded} aria-controls="pm-home-filter-lists" onClick={() => setExpanded(open => !open)}>
            <SlidersHorizontal size={18} aria-hidden="true"/><span>Filters</span>{active > 0 && <b>{active}</b>}
        </button>
        <div id="pm-home-filter-lists" className="pm-home-filters-lists">
            <PMDropdown id="pm-home-filter-type" aria-label={text.postTypeLabel} required placeholder={text.allPostTypes} className={values.topic !== 'All' ? 'is-active' : ''}
                value={values.topic} onValueChange={topic => apply({ topic })}
                options={[{ value: 'All', label: text.allPostTypes }, ...Array.from(new Set([...formats, 'Poll', values.topic])).filter(value => value !== 'All').map(value => ({ value, label: value }))]}/>
            <PMDropdown id="pm-home-filter-topic" aria-label={text.topicLabel} required placeholder={text.allTopics} className={`pm-filter-topic${values.tag ? ' is-active' : ''}`}
                value={values.tag ? `topic:${values.tag}` : 'all'} onValueChange={value => apply({ tag: value === 'all' ? '' : value.slice(6) })}
                options={[{ value: 'all', label: text.allTopics }, ...Array.from(new Set([...topics, values.tag])).filter(Boolean).map(value => ({ value: `topic:${value}`, label: value }))]}/>
            {sortable && <PMDropdown id="pm-home-filter-sort" aria-label="Sort" required placeholder="Latest" className={values.sort !== 'newest' ? 'is-active' : ''}
                value={values.sort} onValueChange={sort => apply({ sort })}
                options={[{ value: 'newest', label: 'Latest' }, { value: 'liked', label: 'Most liked' }]}/>}
            {(active > 0 || values.search) && <button type="button" className="pm-home-filters-clear" onClick={clear}><X size={16} aria-hidden="true"/><span>Clear filters</span></button>}
        </div>
    </form>;
}
