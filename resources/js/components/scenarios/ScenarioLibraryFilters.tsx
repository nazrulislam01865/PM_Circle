import { FormField } from '@/components/pm/FormField';
import { PMDropdown } from '@/components/pm/PMDropdown';
import type { FormEvent } from 'react';

export type ChallengeFilters = {
    tab: 'library' | 'open' | 'discussed' | 'mine' | 'saved';
    search: string;
    topic: string;
    status: 'all' | 'open' | 'closed';
    time: 'all' | '30d' | '3m' | 'year';
    sort: 'latest' | 'oldest' | 'discussed';
};

const statuses = [{ value: 'all', label: 'All statuses' }, { value: 'open', label: 'Open discussion' }, { value: 'closed', label: 'Closed discussion' }];
const times = [{ value: 'all', label: 'All time' }, { value: '30d', label: 'Last 30 days' }, { value: '3m', label: 'Last 3 months' }, { value: 'year', label: 'This year' }];
const sorts = [{ value: 'latest', label: 'Latest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'discussed', label: 'Most discussed' }];

export function ScenarioLibraryFilters({ filters, topics, search, onSearch, onSubmit, onChange, onReset }: {
    filters: ChallengeFilters;
    topics: { name: string }[];
    search: string;
    onSearch: (value: string) => void;
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
    onChange: (changes: Partial<ChallengeFilters>) => void;
    onReset: () => void;
}) {
    const topicOptions = [{ value: 'all', label: 'All topics' }, ...topics.map(topic => ({ value: topic.name, label: topic.name }))];
    return <form className="pm-challenge-filter-panel" role="search" aria-label="Filter scenarios" onSubmit={onSubmit}>
        <FormField label="Search" htmlFor="scenario-search">
            <input id="scenario-search" className="pm-input" name="search" type="search" placeholder="Search scenarios" maxLength={80} value={search} onChange={event => onSearch(event.target.value)} />
        </FormField>
        <FormField label="Topic" htmlFor="scenario-topic">
            <PMDropdown id="scenario-topic" required value={filters.topic || 'all'} options={topicOptions} placeholder="All topics" onValueChange={value => onChange({ topic: value === 'all' ? '' : value })}/>
        </FormField>
        <FormField label="Status" htmlFor="scenario-status">
            <PMDropdown id="scenario-status" required value={filters.tab === 'open' ? 'open' : filters.status} options={statuses} placeholder="All statuses" onValueChange={value => onChange({ status: value as ChallengeFilters['status'], ...(filters.tab === 'open' && value !== 'open' ? { tab: 'library' as const } : {}) })}/>
        </FormField>
        <FormField label="Published" htmlFor="scenario-published">
            <PMDropdown id="scenario-published" required value={filters.time} options={times} placeholder="All time" onValueChange={value => onChange({ time: value as ChallengeFilters['time'] })}/>
        </FormField>
        <FormField label="Sort by" htmlFor="scenario-sort">
            <PMDropdown id="scenario-sort" required value={filters.tab === 'discussed' ? 'discussed' : filters.sort} options={sorts} placeholder="Latest first" onValueChange={value => onChange({ sort: value as ChallengeFilters['sort'], ...(filters.tab === 'discussed' && value !== 'discussed' ? { tab: 'library' as const } : {}) })}/>
        </FormField>
        <button type="button" className="pm-button pm-button-outline pm-challenge-reset" onClick={onReset}>Reset filters</button>
    </form>;
}
