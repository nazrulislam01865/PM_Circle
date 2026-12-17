import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { InsightsBadge, statusTone } from './InsightsShell';

type Draft = { id: number; title?: string | null; status: string; trend_quality?: { score?: number } | null };
type Page = { data: Draft[]; next_page_url: string | null; prev_page_url: string | null };
const statuses = ['All statuses', 'Pending review', 'Approved', 'Scheduled', 'Quality review', 'Originality review', 'Queued', 'Running'];

export function InsightsReviewQueue() {
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<Page | null>(null);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('All statuses');
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setRows(null); setError('');
        fetch(applicationUrl(`/admin/ai/insights/drafts?view=drafts&page=${page}`), { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
            .then(async response => { if (!response.ok) throw new Error(response.status === 403 ? 'You are not allowed to view this queue.' : 'Could not load the review queue.'); return response.json() as Promise<Page>; })
            .then(setRows).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load the review queue.'); });
        return () => controller.abort();
    }, [page, retry]);
    const shown = rows?.data.filter(row => (status === 'All statuses' || row.status.replaceAll('_', ' ').toLowerCase() === status.toLowerCase()) && `${row.title ?? ''} ${row.id}`.toLowerCase().includes(search.toLowerCase())) ?? [];
    return <section className="pm-insights-card"><div className="pm-insights-filters"><label className="sr-only" htmlFor="insights-review-search">Search titles or topic</label><input id="insights-review-search" type="search" placeholder="Search titles or topic" value={search} onChange={event => setSearch(event.target.value)}/><label className="sr-only" htmlFor="insights-review-status">Review status</label><select id="insights-review-status" value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(value => <option key={value}>{value}</option>)}</select></div>
        {error && <div role="alert" className="pm-insights-callout">{error} <button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
        {!rows && !error && <p role="status">Loading review queue…</p>}
        {rows && <><div className="pm-insights-table-wrap"><table className="pm-insights-table"><thead><tr><th>Title / topic</th><th>Status</th><th>Access</th><th>Score</th><th>Action</th></tr></thead><tbody>{shown.map(row => <tr key={row.id}><td><strong>{row.title || `Draft #${row.id}`}</strong><small className="pm-insights-row-meta">Draft #{row.id}</small></td><td><InsightsBadge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</InsightsBadge></td><td>Public</td><td>{row.trend_quality?.score ?? '—'}</td><td><Link className="pm-insights-table-action" href={applicationUrl(`/admin/ai/insights?section=reports&list=review&draft=${row.id}`)}>Open</Link></td></tr>)}</tbody></table></div>{!shown.length && <p className="pm-insights-empty">No matching articles.</p>}<div className="pm-insights-review-pagination"><button type="button" disabled={!rows.prev_page_url} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><span>Page {page}</span><button type="button" disabled={!rows.next_page_url} onClick={() => setPage(value => value + 1)}>Next</button></div><p className="pm-insights-list-note">Search and status filters apply to the current page. The existing encrypted draft store has no cross page title index.</p></>}
    </section>;
}
