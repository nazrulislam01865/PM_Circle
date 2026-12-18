import { Link } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { InsightsBadge, statusTone } from './InsightsShell';
import { AdminChoice } from '@/components/admin/AdminChoice';

type Draft = { id: number; title?: string | null; status: string; created_at: string | null; trend_quality?: { score?: number } | null };
type Page = { data: Draft[]; next_page_url: string | null; prev_page_url: string | null };

type DraftDetail = {
    id: number; status: string; title: string | null; summary: string | null;
    body_markdown: string | null; category: string | null; cover_status: string | null;
    cover_image_path: string | null; publication_at: string | null; created_at: string | null;
    trend_quality: { score?: number; flags?: string[] } | null;
    sources: { title: string | null; url: string | null }[];
    article_meta: Record<string, unknown> | null;
};

const statuses = [{ value: 'all', label: 'All review statuses' }, { value: 'pending_review', label: 'Pending review' }, { value: 'approved', label: 'Approved' }, { value: 'scheduled', label: 'Scheduled' }];
const reviewStatuses = new Set(['pending_review', 'approved', 'scheduled']);
const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

const toolbar: { label: string; markup: string }[] = [
    { label: 'Heading', markup: '\n\n## Heading' }, { label: 'Bold', markup: '**emphasis**' },
    { label: 'List', markup: '\n\n- Item\n- Item' }, { label: 'Table', markup: '\n\n| Measure | Value |\n| --- | --- |\n|  |  |' },
    { label: 'Quote', markup: '\n\n> Attributed quotation' }, { label: 'Callout', markup: '\n\n> **Note:** ' },
];

const checklistItems = [
    { key: 'sources', label: 'Source links verified' },
    { key: 'headline', label: 'Headline and takeaway checked' },
    { key: 'disclosure', label: 'AI disclosure checked' },
    { key: 'takeaway', label: 'Facts and figures cross-referenced' },
];

const extraChecklist = [
    'Tone matches editorial profile',
    'Images and media reviewed',
    'No sensitive or copyrighted content',
];

function DraftEditor({ draft, onBack }: { draft: DraftDetail; onBack: () => void }) {
    const [title, setTitle] = useState(draft.title ?? '');
    const [summary, setSummary] = useState(draft.summary ?? '');
    const [body, setBody] = useState(draft.body_markdown ?? '');
    const [access, setAccess] = useState('Public');
    const [topic, setTopic] = useState(draft.category ?? '');
    const [checks, setChecks] = useState<string[]>([]);
    const [extraChecks, setExtraChecks] = useState<boolean[]>(new Array(extraChecklist.length).fill(false));
    const [reviewNote, setReviewNote] = useState('');
    const [actionBusy, setActionBusy] = useState('');
    const [actionError, setActionError] = useState('');
    const [actionResult, setActionResult] = useState('');
    const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
    const bodyRef = useRef<HTMLTextAreaElement>(null);

    const qualityScore = draft.trend_quality?.score ?? null;
    const qualityFlags = draft.trend_quality?.flags ?? [];
    const verifiedSources = draft.sources.filter(s => s.url);

    const insert = (markup: string) => {
        const el = bodyRef.current;
        const at = el?.selectionStart ?? body.length;
        setBody(body.slice(0, at) + markup + body.slice(el?.selectionEnd ?? at));
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + markup.length, at + markup.length); });
    };

    const headers = {
        'Content-Type': 'application/json', Accept: 'application/json',
        'X-XSRF-TOKEN': decodeURIComponent(document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? ''),
    };

    function extractError(d: Record<string, unknown>): string {
        if (typeof d.message === 'string' && d.message) return d.message;
        if (typeof d.code === 'string' && d.code) return d.code.replaceAll('_', ' ');
        if (d.errors && typeof d.errors === 'object') return Object.values(d.errors as Record<string, string[]>).flat().join('. ');
        return 'Action failed.';
    }

    function doAction(action: 'approve' | 'return' | 'reject') {
        setActionError('');
        setActionResult('');

        const reason = reviewNote.trim() || 'Approved by editorial review';
        if (reason.length < 8) {
            setActionError('Review note must be at least 8 characters.');
            return;
        }

        if (action === 'approve') {
            if (checks.length < 4) {
                setActionError(`Complete all 4 required editorial checks before approving. ${4 - checks.length} remaining.`);
                return;
            }
            setActionBusy(action);
            fetch(applicationUrl(`/admin/ai/editorial/${draft.id}/approve`), {
                method: 'POST', headers,
                body: JSON.stringify({
                    reason,
                    publication_mode: 'immediate',
                    editorial_checks: ['sources', 'headline', 'takeaway', 'disclosure'],
                }),
            })
                .then(async res => {
                    const d = await res.json().catch(() => ({})) as Record<string, unknown>;
                    if (!res.ok) throw new Error(extractError(d));
                    if (d.status === 'published') {
                        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 150) + '-' + draft.id;
                        setPublishedSlug(slug);
                    }
                    setActionResult(d.status === 'published' ? 'Draft approved and published successfully.' : 'Draft approved successfully.');
                })
                .catch(e => setActionError(e instanceof Error ? e.message : 'Action failed.'))
                .finally(() => setActionBusy(''));
            return;
        }

        if (action === 'return') {
            setActionBusy(action);
            fetch(applicationUrl(`/admin/ai/insights/drafts/${draft.id}/retry`), {
                method: 'POST', headers, body: JSON.stringify({}),
            })
                .then(async res => {
                    const d = await res.json().catch(() => ({})) as Record<string, unknown>;
                    if (!res.ok) throw new Error(extractError(d));
                    setActionResult('Draft returned for regeneration.');
                    setTimeout(() => onBack(), 1500);
                })
                .catch(e => setActionError(e instanceof Error ? e.message : 'Action failed.'))
                .finally(() => setActionBusy(''));
            return;
        }

        if (action === 'reject') {
            if (!window.confirm('Are you sure you want to reject and remove this draft?')) return;
            setActionBusy(action);
            fetch(applicationUrl(`/admin/ai/insights/drafts/${draft.id}`), {
                method: 'DELETE', headers,
            })
                .then(async res => {
                    const d = await res.json().catch(() => ({})) as Record<string, unknown>;
                    if (!res.ok) throw new Error(extractError(d));
                    setActionResult('Draft rejected and removed.');
                    setTimeout(() => onBack(), 1500);
                })
                .catch(e => setActionError(e instanceof Error ? e.message : 'Action failed.'))
                .finally(() => setActionBusy(''));
        }
    }

    function toggleCheck(key: string) {
        setChecks(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    }

    return (
        <>
            <div style={{ marginBottom: 'var(--s4)' }}>
                <button type="button" className="pm-admin-button" onClick={onBack} style={{ marginBottom: 'var(--s3)' }}>← Back to review queue</button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s3)', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0 }}>Article editor</h2>
                    <InsightsBadge tone={statusTone(draft.status)}>{draft.status.replaceAll('_', ' ')}</InsightsBadge>
                    {qualityScore !== null && <span style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>Quality: {qualityScore}/100</span>}
                </div>
                <p style={{ color: 'var(--muted)', fontSize: 'var(--text-sm)', margin: 'var(--s1) 0 0' }}>
                    Draft #{draft.id} · {draft.category ?? 'Uncategorised'} · {draft.created_at ? formatDate(draft.created_at) : 'No date'}
                </p>
            </div>
            <div className="pm-insights-editor-form">
                <div className="pm-insights-editor-main">
                    <section className="pm-insights-card" style={{ display: 'grid', gap: 'var(--s4)' }}>
                        <h2 style={{ margin: 0 }}>Article details</h2>
                        <label className="pm-insights-config-field" htmlFor="review-headline">
                            Headline
                            <input id="review-headline" value={title} maxLength={180} onChange={e => setTitle(e.target.value)} />
                        </label>
                        <label className="pm-insights-config-field" htmlFor="review-summary">
                            Summary
                            <textarea id="review-summary" value={summary} maxLength={2000} onChange={e => setSummary(e.target.value)} style={{ minHeight: '5rem' }} />
                        </label>
                        <div className="pm-insights-field-grid">
                            <div className="pm-insights-config-field">
                                <label htmlFor="review-access">Access</label>
                                <select id="review-access" value={access} onChange={e => setAccess(e.target.value)}>
                                    <option value="Public">Public</option>
                                    <option value="Premium">Premium</option>
                                </select>
                            </div>
                            <div className="pm-insights-config-field">
                                <label htmlFor="review-topic">Topic</label>
                                <input id="review-topic" value={topic} onChange={e => setTopic(e.target.value)} placeholder="Enter topic" />
                            </div>
                        </div>

                        <h3 style={{ margin: 0 }}>Article body</h3>
                        <div className="pm-insights-editor-toolbar" role="toolbar" aria-label="Article body formatting">
                            {toolbar.map(item => <button type="button" key={item.label} onClick={() => insert(item.markup)}>{item.label}</button>)}
                        </div>
                        <label className="pm-insights-config-field" htmlFor="review-body">
                            <span className="sr-only">Article body (Markdown)</span>
                            <textarea id="review-body" ref={bodyRef} className="pm-insights-body-editor" value={body} onChange={e => setBody(e.target.value)} placeholder="Article body…" />
                        </label>

                        <div className="pm-insights-editor-actions">
                            <button type="button" className="pm-admin-button" disabled title="Revision saving is handled through the release workflow">Save new revision</button>
                            <button type="button" className="pm-admin-button" disabled title="Section regeneration is available through retry">Regenerate section</button>
                            <button type="button" className="pm-admin-button" disabled={draft.status !== 'pending_review'} title="Submit through editorial approval below">Submit for review</button>
                        </div>
                    </section>

                    <section className="pm-insights-card" style={{ display: 'grid', gap: 'var(--s3)' }}>
                        <h2 style={{ margin: 0 }}>Cover &amp; media</h2>
                        <div className="pm-insights-editor-media">
                            <div className="pm-insights-config-field">
                                <label>Cover image</label>
                                {draft.cover_image_path ? (
                                    <img src={applicationUrl(`/admin/ai/insights/drafts/${draft.id}/cover-preview`)} alt="Cover preview" style={{ maxWidth: '100%', borderRadius: 'var(--radius-md)', background: 'var(--surface-2)' }} />
                                ) : (
                                    <div style={{ background: 'var(--surface-2)', borderRadius: 'var(--radius-md)', padding: 'var(--s6) var(--s4)', textAlign: 'center', color: 'var(--muted)' }}>
                                        {draft.cover_status === 'queued' ? 'Cover generation in progress…' : 'No cover image generated'}
                                    </div>
                                )}
                            </div>
                        </div>
                        <button type="button" className="pm-admin-button" disabled={draft.cover_status === 'queued'}>Regenerate cover</button>
                    </section>
                </div>

                <aside className="pm-insights-editor-context">
                    <section className="pm-insights-card" style={{ display: 'grid', gap: 'var(--s3)' }}>
                        <h2 style={{ margin: 0 }}>Evidence &amp; verification</h2>
                        {qualityScore !== null && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s3)' }}>
                                <div style={{
                                    width: 56, height: 56, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontWeight: 700, fontSize: 'var(--text-lg)',
                                    background: qualityScore >= 80 ? 'var(--green-50, #f0fdf4)' : qualityScore >= 60 ? 'var(--amber-50, #fffbeb)' : 'var(--red-50, #fef2f2)',
                                    color: qualityScore >= 80 ? 'var(--green-700, #15803d)' : qualityScore >= 60 ? 'var(--amber-700, #b45309)' : 'var(--red-700, #b91c1c)',
                                    border: '2px solid currentColor',
                                }}>
                                    {qualityScore}
                                </div>
                                <div>
                                    <strong>Quality score</strong>
                                    <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
                                        {qualityScore >= 80 ? 'Passes quality threshold' : qualityScore >= 60 ? 'Below preferred threshold' : 'Below minimum threshold'}
                                    </p>
                                </div>
                            </div>
                        )}
                        {qualityFlags.length > 0 && (
                            <div>
                                <strong style={{ fontSize: 'var(--text-sm)' }}>Quality flags</strong>
                                <ul style={{ margin: 'var(--s1) 0 0', paddingLeft: 'var(--s4)', fontSize: 'var(--text-sm)' }}>
                                    {qualityFlags.map(f => <li key={f}>{f.replaceAll('_', ' ')}</li>)}
                                </ul>
                            </div>
                        )}
                        <strong style={{ fontSize: 'var(--text-sm)' }}>Verification status</strong>
                        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
                            {verifiedSources.length} verified source{verifiedSources.length !== 1 ? 's' : ''} linked.
                        </p>
                        {verifiedSources.length > 0 && (
                            <div style={{ marginTop: 'var(--s2)' }}>
                                {verifiedSources.map(s => (
                                    <p key={s.url} style={{ fontSize: 'var(--text-sm)', margin: 'var(--s1) 0' }}>
                                        <a href={s.url!} target="_blank" rel="noreferrer">{s.title || s.url}</a>
                                    </p>
                                ))}
                            </div>
                        )}
                    </section>

                    <section className="pm-insights-card" style={{ display: 'grid', gap: 'var(--s3)' }}>
                        <h2 style={{ margin: 0 }}>Editorial approval</h2>
                        <div className="pm-insights-config-field">
                            <label htmlFor="review-role">Review as</label>
                            <select id="review-role"><option>Editor</option><option>Senior editor</option><option>Publisher</option></select>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--s2)' }}>
                            <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>Required checks</strong>
                            {checklistItems.map(item => (
                                <label key={item.key} className="pm-insights-choice">
                                    <input type="checkbox" checked={checks.includes(item.key)} onChange={() => toggleCheck(item.key)} />
                                    {item.label}
                                </label>
                            ))}
                            <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', marginTop: 'var(--s2)' }}>Additional checks</strong>
                            {extraChecklist.map((item, i) => (
                                <label key={item} className="pm-insights-choice">
                                    <input type="checkbox" checked={extraChecks[i]} onChange={e => { const next = [...extraChecks]; next[i] = e.target.checked; setExtraChecks(next); }} />
                                    {item}
                                </label>
                            ))}
                        </div>
                        <label className="pm-insights-config-field" htmlFor="review-note">
                            Review note <span style={{ fontWeight: 400, color: 'var(--muted)' }}>(optional)</span>
                            <textarea id="review-note" value={reviewNote} onChange={e => setReviewNote(e.target.value)} placeholder="Reason or review note" style={{ minHeight: '4rem' }} />
                        </label>
                        {publishedSlug ? (
                            <div style={{ display: 'grid', gap: 'var(--s3)' }}>
                                <p role="status" style={{ fontSize: 'var(--text-sm)', color: 'var(--green-700, #15803d)', margin: 0, fontWeight: 600 }}>{actionResult}</p>
                                <div className="pm-insights-editor-actions">
                                    <Link className="pm-admin-button pm-admin-button-primary" href={applicationUrl(`/insights/${publishedSlug}`)}>Visit insight</Link>
                                    <button type="button" className="pm-admin-button" onClick={onBack}>Back to review queue</button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="pm-insights-editor-actions">
                                    <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={!!actionBusy || draft.status === 'approved'} onClick={() => doAction('approve')}>
                                        {actionBusy === 'approve' ? 'Approving…' : 'Approve version'}
                                    </button>
                                    <button type="button" className="pm-admin-button" disabled={!!actionBusy} onClick={() => doAction('return')}>
                                        {actionBusy === 'return' ? 'Returning…' : 'Return'}
                                    </button>
                                    <button type="button" className="pm-admin-button" disabled={!!actionBusy} onClick={() => doAction('reject')} style={{ color: 'var(--red-600, #dc2626)' }}>
                                        {actionBusy === 'reject' ? 'Rejecting…' : 'Reject'}
                                    </button>
                                </div>
                                {actionError && <p role="alert" className="pm-admin-error" style={{ fontSize: 'var(--text-sm)', margin: 0 }}>{actionError}</p>}
                                {actionResult && <p role="status" style={{ fontSize: 'var(--text-sm)', color: 'var(--green-700, #15803d)', margin: 0 }}>{actionResult}</p>}
                            </>
                        )}
                    </section>

                    <section className="pm-insights-card" style={{ display: 'grid', gap: 'var(--s3)' }}>
                        <h2 style={{ margin: 0 }}>Release controls</h2>
                        <div className="pm-insights-config-field">
                            <label>Publication status</label>
                            <select disabled value={draft.status}>
                                <option value="pending_review">Pending review</option>
                                <option value="approved">Approved</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="published">Published</option>
                            </select>
                        </div>
                        {draft.publication_at && <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>Scheduled: {formatDate(draft.publication_at)}</p>}
                        <div className="pm-insights-editor-actions">
                            <button type="button" className="pm-admin-button" disabled>Publish demo</button>
                            <button type="button" className="pm-admin-button" disabled>Schedule</button>
                            <button type="button" className="pm-admin-button" disabled>Withdraw</button>
                        </div>
                    </section>
                </aside>
            </div>
        </>
    );
}

export function InsightsReviewQueue() {
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<Page | null>(null);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('all');
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const [selectedDraft, setSelectedDraft] = useState<DraftDetail | null>(null);
    const [loadingDraft, setLoadingDraft] = useState<number | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        setRows(null); setError('');
        fetch(applicationUrl(`/admin/ai/insights/drafts?view=review&page=${page}`), { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
            .then(async response => { if (!response.ok) throw new Error(response.status === 403 ? 'You are not allowed to view this queue.' : 'Could not load the review queue.'); return response.json() as Promise<Page>; })
            .then(setRows).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load the review queue.'); });
        return () => controller.abort();
    }, [page, retry]);

    const openDraft = useCallback((id: number) => {
        setLoadingDraft(id);
        fetch(applicationUrl(`/admin/ai/insights/drafts/${id}`), { credentials: 'same-origin', headers: { Accept: 'application/json' } })
            .then(async res => { if (!res.ok) throw new Error('Could not load draft.'); return res.json() as Promise<DraftDetail>; })
            .then(setSelectedDraft)
            .catch(() => setError('Could not load draft details.'))
            .finally(() => setLoadingDraft(null));
    }, []);

    const shown = rows?.data.filter(row => reviewStatuses.has(row.status) && (status === 'all' || row.status === status) && `${row.title ?? ''} ${row.id}`.toLowerCase().includes(search.toLowerCase())) ?? [];

    if (selectedDraft) {
        return <DraftEditor draft={selectedDraft} onBack={() => { setSelectedDraft(null); setRetry(v => v + 1); }} />;
    }

    return (
        <section className="pm-insights-card">
            <div className="pm-insights-filters">
                <label className="sr-only" htmlFor="insights-review-search">Search titles or draft number</label>
                <input id="insights-review-search" type="search" placeholder="Search titles or draft number" value={search} onChange={event => setSearch(event.target.value)} />
                <AdminChoice id="insights-review-status" label="Review status" value={status} onChange={setStatus} options={statuses} />
            </div>
            {error && <div role="alert" className="pm-insights-callout">{error} <button type="button" onClick={() => { setRetry(value => value + 1); setError(''); }}>Retry</button></div>}
            {!rows && !error && <p role="status">Loading review queue…</p>}
            {rows && (
                <>
                    <div className="pm-insights-table-wrap">
                        <table className="pm-insights-table">
                            <thead><tr><th>Draft</th><th>Status</th><th>Quality score</th><th>Created</th><th>Review</th></tr></thead>
                            <tbody>
                                {shown.map(row => (
                                    <tr key={row.id}>
                                        <td><strong>{row.title || `Draft #${row.id}`}</strong><small className="pm-insights-row-meta">Draft #{row.id}</small></td>
                                        <td><InsightsBadge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</InsightsBadge></td>
                                        <td>{row.trend_quality?.score ?? '—'}</td>
                                        <td><time dateTime={row.created_at ?? undefined}>{formatDate(row.created_at)}</time></td>
                                        <td>
                                            <button type="button" className="pm-insights-table-action" disabled={loadingDraft === row.id} onClick={() => openDraft(row.id)}>
                                                {loadingDraft === row.id ? 'Loading…' : 'Review draft'}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {!shown.length && <p className="pm-insights-empty">No matching drafts on this page.</p>}
                    <div className="pm-insights-review-pagination">
                        <button type="button" disabled={!rows.prev_page_url} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button>
                        <span>Page {page}</span>
                        <button type="button" disabled={!rows.next_page_url} onClick={() => setPage(value => value + 1)}>Next</button>
                    </div>
                </>
            )}
        </section>
    );
}
