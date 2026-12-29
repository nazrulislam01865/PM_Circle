import { money } from '@/components/admin/ai/GenerationUsage';
import { Link, router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { NewsletterStudio } from '@/components/admin/newsletter/NewsletterStudio';
import { StageList } from '@/components/admin/newsletter/StageList';
import { api, dateTime, errorText } from '@/components/admin/newsletter/api';
import {
    statusLabels,
    type IssueStatus,
    type Run,
    type StudioProps,
} from '@/components/admin/newsletter/types';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';

type Feed = {
    id: number;
    label: string;
    url: string;
    last_checked_at: string | null;
    last_error: string | null;
    headlines: number;
};
type Memory = {
    id: number;
    title: string;
    entity_slug: string;
    category: string;
    mode: string;
    status: IssueStatus;
    published_at: string | null;
    created_at: string;
};
type CommentReport = {
    id: number;
    reason: string;
    created_at: string;
    body: string;
    title: string;
    slug: string;
    reporter: string;
};
type Props = StudioProps & {
    filters: Partial<Record<'kind' | 'result' | 'q' | 'topic', string>>;
    runs: { data: Run[]; total: number; page: number; pages: number };
    memory: Memory[];
    feeds: Feed[];
    commentReports: CommentReport[];
};
const kinds = {
    auto: 'Scheduled',
    manual: 'Manual draft',
    simulation: 'Simulation',
};
const outcomes: Record<string, string> = {
    published: 'Published',
    scheduled: 'Approved for slot',
    review: 'Sent to review',
    skipped: 'Skipped',
    held: 'Slot held',
    failed: 'Failed',
    simulated: 'Dry run',
};

const scenarios = {
    fresh: 'Normal fresh news run',
    duplicate: 'Duplicate news detected',
    empty: 'No fresh news available',
    image_timeout: 'Image API timeout',
};

export default function NewsletterLogs({
    filters,
    runs,
    memory,
    feeds,
    commentReports,
    ...studio
}: Props) {
    const { can } = useAdminAccess();
    const { settings } = studio;
    const [label, setLabel] = useState('');
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [reportError, setReportError] = useState('');
    const [query, setQuery] = useState(filters.q ?? '');
    const [topic, setTopic] = useState(filters.topic ?? '');
    const address = (changes: Props['filters'] & { page?: string }) => {
        const search = new URLSearchParams(
            Object.entries({ ...filters, ...changes }).filter(
                (entry): entry is [string, string] => !!entry[1],
            ),
        );
        return applicationUrl(`/admin/newsletter/logs?${search}`);
    };
    const filter = (changes: Props['filters']) =>
        router.visit(address(changes), {
            preserveState: true,
            preserveScroll: true,
        });
    const filtered = !!(filters.kind || filters.result || filters.q);
    const refresh = () => router.reload({ only: ['feeds'] });
    async function add(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await api('/feeds', 'POST', {
                label: label.trim(),
                url: url.trim(),
            });
            setLabel('');
            setUrl('');
            refresh();
        } catch (failure) {
            setError(errorText(failure));
        }
        setBusy(false);
    }
    async function remove(feed: Feed) {
        if (
            busy ||
            !window.confirm(`Remove "${feed.label}" and its unused headlines?`)
        )
            return;
        setBusy(true);
        setError('');
        try {
            await api(`/feeds/${feed.id}`, 'DELETE');
            refresh();
        } catch (failure) {
            setError(errorText(failure));
        }
        setBusy(false);
    }
    async function review(report: CommentReport, decision: string) {
        if (
            busy ||
            !window.confirm(
                decision === 'approved'
                    ? 'Hide this comment and its replies?'
                    : 'Keep this comment and close the report?',
            )
        )
            return;
        setBusy(true);
        setReportError('');
        try {
            await api(`/comment-reports/${report.id}`, 'PATCH', { decision });
            router.reload({ only: ['commentReports'] });
        } catch (failure) {
            setReportError(errorText(failure));
        }
        setBusy(false);
    }
    const released = (entry: Memory) => {
        const date = new Date(
            `${(entry.published_at ?? entry.created_at).replace(' ', 'T')}Z`,
        );
        date.setUTCDate(date.getUTCDate() + settings.cooldown_days);
        return dateTime(date.toISOString(), settings.timezone).split(',')[0];
    };

    return (
        <NewsletterStudio
            tab="logs"
            title="Memory & Logs"
            subtitle="Every run, the topics in cooldown, and the approved news feeds."
            studio={studio}
        >
            <section className="nl-card nl-section">
                <div>
                    <h2>Pipeline runs</h2>
                    <p>
                        Open a run to see what each stage decided. Simulations
                        are dry runs and never count towards uptime, cost or
                        memory.
                    </p>
                </div>
                <form
                    className="nl-filters"
                    role="search"
                    onSubmit={(event) => {
                        event.preventDefault();
                        filter({ q: query.trim() });
                    }}
                >
                    <label className="nl-field">
                        Type
                        <select
                            className="nl-input nl-select"
                            value={filters.kind ?? ''}
                            onChange={(event) =>
                                filter({ kind: event.target.value })
                            }
                        >
                            <option value="">All runs</option>
                            <option value="production">Production only</option>
                            <option value="auto">Scheduled</option>
                            <option value="manual">Manual drafts</option>
                            <option value="simulation">Simulations</option>
                        </select>
                    </label>
                    <label className="nl-field">
                        Result
                        <select
                            className="nl-input nl-select"
                            value={filters.result ?? ''}
                            onChange={(event) =>
                                filter({ result: event.target.value })
                            }
                        >
                            <option value="">Any result</option>
                            <option value="finished">
                                Published or scheduled
                            </option>
                            <option value="attention">
                                Review, held or skipped
                            </option>
                            <option value="failed">Failed</option>
                        </select>
                    </label>
                    <label className="nl-field">
                        Search runs
                        <input
                            className="nl-input"
                            type="search"
                            maxLength={100}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                        />
                    </label>
                    <button type="submit" className="nl-button">
                        Search
                    </button>
                </form>
                {!runs.data.length ? (
                    <p>
                        {filtered
                            ? 'No run matches these filters.'
                            : 'No runs yet. Simulate a run to check your setup for free.'}
                    </p>
                ) : (
                    <div className="nl-runs">
                        {runs.data.map((run) => (
                            <details key={run.id}>
                                <summary>
                                    <span
                                        className={`nl-badge is-${run.status === 'failed' ? 'red' : run.kind === 'simulation' || run.status !== 'completed' ? 'blue' : ['published', 'scheduled'].includes(run.outcome ?? '') ? 'green' : 'amber'}`}
                                    >
                                        {run.outcome
                                            ? (outcomes[run.outcome] ??
                                              run.outcome)
                                            : run.status === 'queued'
                                              ? 'Queued'
                                              : 'Running'}
                                    </span>
                                    <strong>
                                        {run.issue_title ??
                                            run.topic ??
                                            (run.scenario &&
                                                scenarios[run.scenario]) ??
                                            kinds[run.kind]}
                                    </strong>
                                    <span>{kinds[run.kind]}</span>
                                    <span className="nl-mono">
                                        {run.kind === 'simulation'
                                            ? 'No tokens used'
                                            : run.tokens
                                              ? `${run.tokens.toLocaleString()} metered tokens${run.usage ? ` · ${money(run.usage.cost)}` : ''}`
                                              : 'No tokens'}
                                    </span>
                                    <span>
                                        {dateTime(
                                            run.created_at,
                                            settings.timezone,
                                        )}
                                    </span>
                                </summary>
                                <div>
                                    {run.message && (
                                        <p className="nl-note">{run.message}</p>
                                    )}
                                    {run.stages.length ? (
                                        <StageList
                                            stages={run.stages}
                                            estimated={
                                                run.kind === 'simulation'
                                            }
                                        />
                                    ) : (
                                        <p>No stages recorded yet.</p>
                                    )}
                                    {run.issue_id && (
                                        <Link
                                            className="nl-link"
                                            href={applicationUrl(
                                                `/admin/newsletter/review?issue=${run.issue_id}`,
                                            )}
                                        >
                                            Open issue
                                        </Link>
                                    )}
                                </div>
                            </details>
                        ))}
                    </div>
                )}
                {runs.pages > 1 && (
                    <nav className="nl-pager" aria-label="Run pages">
                        {runs.page > 1 && (
                            <Link
                                href={address({
                                    page: String(runs.page - 1),
                                })}
                            >
                                ← Newer
                            </Link>
                        )}
                        <span>
                            Page {runs.page} of {runs.pages}
                        </span>
                        {runs.page < runs.pages && (
                            <Link
                                href={address({
                                    page: String(runs.page + 1),
                                })}
                            >
                                Older →
                            </Link>
                        )}
                    </nav>
                )}
            </section>
            <section className="nl-card nl-section">
                <div>
                    <h2>Deduplication memory</h2>
                    <p>
                        Topics used in the last {settings.cooldown_days} days.
                        Automatic runs will not repeat them
                        {settings.share_memory
                            ? ''
                            : ', except topics used only in manual drafts'}
                        .
                    </p>
                </div>
                <form
                    className="nl-filters"
                    role="search"
                    onSubmit={(event) => {
                        event.preventDefault();
                        filter({ topic: topic.trim() });
                    }}
                >
                    <label className="nl-field">
                        Search topics
                        <input
                            className="nl-input"
                            type="search"
                            maxLength={100}
                            value={topic}
                            onChange={(event) => setTopic(event.target.value)}
                        />
                    </label>
                    <button type="submit" className="nl-button">
                        Search
                    </button>
                </form>
                {!memory.length ? (
                    <p>
                        {filters.topic
                            ? 'No topic in cooldown matches.'
                            : 'No topics are in cooldown.'}
                    </p>
                ) : (
                    <div className="nl-table">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Topic</th>
                                    <th scope="col">Category</th>
                                    <th scope="col">Origin</th>
                                    <th scope="col">Status</th>
                                    <th scope="col">Free again</th>
                                </tr>
                            </thead>
                            <tbody>
                                {memory.map((entry) => (
                                    <tr key={entry.id}>
                                        <td>
                                            <strong>{entry.title}</strong>
                                            <br />
                                            <code className="nl-mono">
                                                {entry.entity_slug}
                                            </code>
                                        </td>
                                        <td>{entry.category}</td>
                                        <td>
                                            {entry.mode === 'auto'
                                                ? 'Auto'
                                                : 'Manual'}
                                        </td>
                                        <td>{statusLabels[entry.status]}</td>
                                        <td>{released(entry)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
            <section className="nl-card nl-section">
                <div>
                    <h2>Approved news feeds</h2>
                    <p>
                        The only sites the pipeline reads for news. Add public
                        HTTPS RSS or Atom addresses.
                    </p>
                </div>
                {!feeds.length ? (
                    <p>
                        No feeds yet. Without feeds, every scheduled slot uses
                        your no-news fallback.
                    </p>
                ) : (
                    <div className="nl-table">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Feed</th>
                                    <th scope="col">Headlines</th>
                                    <th scope="col">Last read</th>
                                    <th scope="col">State</th>
                                    {can('newsletter.delete') && (
                                        <th scope="col">
                                            <span className="sr-only">
                                                Actions
                                            </span>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {feeds.map((feed) => (
                                    <tr key={feed.id}>
                                        <td>
                                            <strong>{feed.label}</strong>
                                            <br />
                                            <span>{feed.url}</span>
                                        </td>
                                        <td>{feed.headlines}</td>
                                        <td>
                                            {dateTime(
                                                feed.last_checked_at,
                                                settings.timezone,
                                            ) || 'Never'}
                                        </td>
                                        <td>{feed.last_error ?? 'Working'}</td>
                                        {can('newsletter.delete') && (
                                            <td>
                                                <button
                                                    type="button"
                                                    className="nl-button is-danger"
                                                    aria-label={`Remove ${feed.label}`}
                                                    disabled={busy}
                                                    onClick={() => remove(feed)}
                                                >
                                                    Remove
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {can('newsletter.manage') && (
                    <form className="nl-feed-form" onSubmit={add}>
                        <label className="nl-field">
                            Name
                            <input
                                className="nl-input"
                                required
                                maxLength={120}
                                value={label}
                                onChange={(event) =>
                                    setLabel(event.target.value)
                                }
                            />
                        </label>
                        <label className="nl-field">
                            Feed address
                            <input
                                className="nl-input"
                                type="url"
                                required
                                maxLength={500}
                                placeholder="https://"
                                value={url}
                                onChange={(event) => setUrl(event.target.value)}
                            />
                        </label>
                        <button
                            type="submit"
                            className="nl-button is-navy"
                            disabled={busy}
                        >
                            {busy ? 'Checking...' : 'Add feed'}
                        </button>
                    </form>
                )}
                {error && (
                    <p className="nl-error" role="alert">
                        {error}
                    </p>
                )}
            </section>
            <section className="nl-card nl-section">
                <div>
                    <h2>Reported comments</h2>
                    <p>
                        Newsroom comments that readers reported. Hiding a
                        comment also hides its replies.
                    </p>
                </div>
                {!commentReports.length ? (
                    <p>No reports are waiting.</p>
                ) : (
                    <div className="nl-table">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Comment</th>
                                    <th scope="col">Reason</th>
                                    <th scope="col">Reported</th>
                                    {can('newsletter.manage') && (
                                        <th scope="col">
                                            <span className="sr-only">
                                                Actions
                                            </span>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {commentReports.map((report) => (
                                    <tr key={report.id}>
                                        <td>
                                            <Link
                                                href={applicationUrl(
                                                    `/newsroom/${report.slug}`,
                                                )}
                                            >
                                                {report.title}
                                            </Link>
                                            <br />
                                            <span>{report.body}</span>
                                        </td>
                                        <td>
                                            {report.reason}
                                            <br />
                                            <span>{report.reporter}</span>
                                        </td>
                                        <td>
                                            {dateTime(
                                                report.created_at,
                                                settings.timezone,
                                            )}
                                        </td>
                                        {can('newsletter.manage') && (
                                            <td>
                                                <button
                                                    type="button"
                                                    className="nl-button is-danger"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        review(
                                                            report,
                                                            'approved',
                                                        )
                                                    }
                                                >
                                                    Hide comment
                                                </button>{' '}
                                                <button
                                                    type="button"
                                                    className="nl-button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        review(
                                                            report,
                                                            'rejected',
                                                        )
                                                    }
                                                >
                                                    Keep comment
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {reportError && (
                    <p className="nl-error" role="alert">
                        {reportError}
                    </p>
                )}
            </section>
        </NewsletterStudio>
    );
}
