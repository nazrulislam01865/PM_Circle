import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router } from '@inertiajs/react';
import { CalendarDays, CheckCircle2, ListFilter, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
    ActivityGroup, ActivityInfo, ActivityRow, ActivitySelect, activityDateKey,
    type ActivityEntry, type ActivityFilters, type ActivityPage,
} from '@/components/activity/ActivityLogParts';
import { ClearHistoryDialog } from '@/components/activity/ClearHistoryDialog';
import { requestKey } from '@/lib/request-key';
import { PublicLayout } from '@/layouts/pm/PublicLayout';

const typeOptions: ReadonlyArray<{ value: ActivityFilters['type']; label: string }> = [
    { value: 'all', label: 'All activity types' },
    { value: 'exam', label: 'Mock exams' },
    { value: 'post', label: 'Published posts' },
    { value: 'reply', label: 'Discussions' },
    { value: 'scenario', label: 'Scenario responses' },
    { value: 'save', label: 'Saved posts' },
    { value: 'reaction', label: 'Post reactions' },
    { value: 'lesson', label: 'Completed lessons' },
    { value: 'quiz', label: 'Practice quizzes' },
    { value: 'clear', label: 'History cleared' },
];
const dateOptions: ReadonlyArray<{ value: ActivityFilters['range']; label: string }> = [
    { value: 'all', label: 'All dates' },
    { value: 'today', label: 'Today' },
    { value: '7days', label: 'Last 7 days' },
    { value: '30days', label: 'Last 30 days' },
    { value: '90days', label: 'Last 90 days' },
];
const sortOptions: ReadonlyArray<{ value: ActivityFilters['sort']; label: string }> = [
    { value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' },
];

type Group = { dateKey: string; items: ActivityEntry[] };

export default function ActivityLog({ activity, filters }: { activity: ActivityPage; filters: ActivityFilters }) {
    const [entries, setEntries] = useState(activity.items);
    const [cursor, setCursor] = useState(activity.nextCursor);
    const [currentFilters, setCurrentFilters] = useState(filters);
    const [busy, setBusy] = useState<'filter' | 'load' | 'clear' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const requestId = useRef(0);
    const [clearOpen, setClearOpen] = useState(false);
    const [clearError, setClearError] = useState<string | null>(null);
    const clearTrigger = useRef<HTMLButtonElement>(null);
    const clearRequest = useRef<string | null>(null);
    const clearing = useRef(false);

    const groups = useMemo(() => entries.reduce<Group[]>((result, entry) => {
        const dateKey = activityDateKey(entry.occurredAt);
        const latest = result[result.length - 1];
        if (latest?.dateKey === dateKey) latest.items.push(entry);
        else result.push({ dateKey, items: [entry] });
        return result;
    }, []), [entries]);

    function updateFilters(next: ActivityFilters) {
        if (busy) return;
        const token = ++requestId.current;
        setBusy('filter');
        setError(null);
        setNotice(null);
        router.get(applicationUrl('/activity-log'), next, {
            only: ['activity', 'filters'], replace: true, preserveScroll: true, preserveState: true,
            onSuccess: (page) => {
                if (requestId.current !== token) return;
                const result = page.props.activity as ActivityPage;
                setEntries(result.items);
                setCursor(result.nextCursor);
                setCurrentFilters(next);
            },
            onError: () => { if (requestId.current === token) setError('Unable to filter activity. Please try again.'); },
            onFinish: () => { if (requestId.current === token) setBusy(null); },
        });
    }

    async function loadMore() {
        if (busy || !cursor) return;
        setBusy('load');
        setError(null);
        const query = new URLSearchParams({ ...currentFilters, cursor });
        try {
            const response = await fetch(applicationUrl(`/activity-log/entries?${query}`), {
                credentials: 'same-origin', headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            });
            if (!response.ok) throw new Error('Unable to load additional activity.');
            const page: ActivityPage = await response.json();
            setEntries(previous => {
                const existing = new Set(previous.map(entry => entry.id));
                return [...previous, ...page.items.filter(entry => !existing.has(entry.id))];
            });
            setCursor(page.nextCursor);
        } catch {
            setError('Unable to load additional activity. Please try again.');
        } finally {
            setBusy(null);
        }
    }

    function clearHistory() {
        if (busy) return;
        setClearError(null);
        setClearOpen(true);
    }

    async function confirmClear(confirmation: string) {
        if (confirmation !== 'CLEAR' || busy || clearing.current) return;
        clearing.current = true;
        setBusy('clear');
        setClearError(null);
        setError(null);
        setNotice(null);
        try {
            clearRequest.current ??= requestKey();
            const response = await fetch(applicationUrl('/activity-log/history'), {
                method: 'DELETE', credentials: 'same-origin', headers: {
                    Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '',
                },
                body: JSON.stringify({ confirmation, request_id: clearRequest.current }),
            });
            if (!response.ok) {
                const retry = Number(response.headers.get('Retry-After')) || 60;
                if (response.status === 429) throw new Error(`Too many attempts. Try again in ${retry} seconds.`);
                if (response.status === 401 || response.status === 419) throw new Error('Your session has expired. Refresh the page and try again.');
                if (response.status === 403) throw new Error('You no longer have access to clear this activity history.');
                if (response.status === 422) throw new Error('Confirmation was not accepted. Close the dialog and try again.');
                throw new Error('Could not clear history. Please try again.');
            }
            const result: { activity: ActivityPage; message: string } = await response.json();
            clearRequest.current = null;
            setEntries(result.activity.items);
            setCursor(result.activity.nextCursor);
            setClearOpen(false);
            setNotice(result.message);
            const defaults: ActivityFilters = { type: 'all', range: 'all', sort: 'newest' };
            // Replace cached Inertia props as well as local state, so Back cannot restore cleared rows.
            router.replace({ url: applicationUrl('/activity-log'), props: previous => ({ ...previous, activity: result.activity, filters: defaults }), preserveScroll: true, preserveState: true });
            setCurrentFilters(defaults);
        } catch (cause) {
            setClearError(cause instanceof Error ? cause.message : 'Could not clear history. Please try again.');
        } finally {
            clearing.current = false;
            setBusy(null);
        }
    }

    return <PublicLayout><Head title="Activity Log" />
        <div className="pm-container pm-page pm-activity-page">
            <div className="pm-activity-heading">
                <div>
                    <nav aria-label="Breadcrumb" className="pm-activity-breadcrumb"><Link href={applicationUrl("/settings/profile")}>Profile</Link><span aria-hidden="true">/</span><span aria-current="page">Activity Log</span></nav>
                    <h1>Activity Log</h1>
                    <p>Review your activity across PMwaypoint.</p>
                </div>
                <button type="button" className="pm-button pm-button-outline pm-activity-clear" ref={clearTrigger} onClick={clearHistory} disabled={busy !== null}>
                    <Trash2 aria-hidden="true" />{busy === 'clear' ? 'Clearing...' : 'Clear history'}
                </button>
            </div>
            <div className="pm-activity-card" aria-busy={busy !== null}>
                <div className="pm-activity-toolbar">
                    <div className="pm-activity-filter-group">
                        <ActivitySelect label="Filter by activity type" value={currentFilters.type} options={typeOptions}
                            onChange={type => updateFilters({ ...currentFilters, type })} disabled={busy !== null}/>
                        <ActivitySelect label="Filter by date" value={currentFilters.range} options={dateOptions} icon={CalendarDays}
                            onChange={range => updateFilters({ ...currentFilters, range })} disabled={busy !== null}/>
                    </div>
                    <ActivitySelect label="Sort activity" value={currentFilters.sort} options={sortOptions} icon={ListFilter}
                        onChange={sort => updateFilters({ ...currentFilters, sort })} disabled={busy !== null}/>
                </div>
                {error && <p role="alert" className="pm-activity-message is-error">{error}</p>}
                {notice && <p role="status" className="pm-activity-message is-success"><CheckCircle2 aria-hidden="true"/>{notice}</p>}
                {entries.length ? <div className="pm-activity-list">
                    {groups.map(group => <ActivityGroup key={group.dateKey} dateKey={group.dateKey}>
                        {group.items.map(item => <ActivityRow key={item.id} entry={item}/>)}
                    </ActivityGroup>)}
                </div> : <div className="pm-activity-empty" role="status">
                    <h2>No activity found</h2>
                    <p>Your recorded activity will appear here. Try a different filter or participate in the community.</p>
                </div>}
                {cursor && <div className="pm-activity-load-more"><button type="button" className="pm-button pm-button-outline pm-activity-more-button" disabled={busy !== null} onClick={loadMore}>{busy === 'load' ? 'Loading...' : 'Load more'}</button></div>}
                <ActivityInfo />
            </div>
        </div>
        <ClearHistoryDialog open={clearOpen} busy={busy === 'clear'} error={clearError} trigger={clearTrigger}
            onClose={() => { setClearOpen(false); setClearError(null); }} onConfirm={confirmClear}/>
    </PublicLayout>;
}
