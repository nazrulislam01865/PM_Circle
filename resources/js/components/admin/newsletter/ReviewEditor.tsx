import { GenerationProgress, GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { router } from '@inertiajs/react';
import { Check, RotateCw } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { ago, api, ApiError, dateTime, errorText } from './api';
import { ApproveDialog, EditorPreview, UnsavedDialog } from './ReviewDialogs';
import type { Issue, NewsletterSettings, PageLayout } from './types';

const contentOf = (issue: Issue) => ({
    category: issue.category,
    editorial_type: issue.editorial_type ?? '',
    geography: issue.geography ?? '',
    title: issue.title,
    summary: issue.summary,
    takeaways: [0, 1, 2].map((index) => issue.takeaways[index] ?? ''),
    body_markdown: issue.body_markdown,
    slug: issue.slug,
    meta_description: issue.meta_description,
    layout: issue.presentation.layout,
    tags: issue.tags.join(', '),
    references: issue.references.map((reference) => reference.key),
});
/** Tags are typed as one comma-separated line and sent as a list. */
const tagList = (text: string) =>
    text
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);
/** Starting points an editor can drop into the body and then fill with the article's own content. */
const snippets = {
    table: '| Step | Purpose | Who owns it |\n|---|---|---|\n| Replace | with the | article content |\n| Replace | with the | article content |',
    chart: [
        '<svg viewBox="0 0 320 170" role="img" aria-label="Replace with what the chart compares">',
        '<line x1="30" y1="135" x2="305" y2="135" stroke="#94a3b8" />',
        '<rect x="55" y="55" width="50" height="80" fill="#1d4ed8" />',
        '<rect x="135" y="85" width="50" height="50" fill="#3b82f6" />',
        '<rect x="215" y="35" width="50" height="100" fill="#60a5fa" />',
        '<text x="80" y="155" text-anchor="middle" font-size="12" fill="#334155">Label A</text>',
        '<text x="160" y="155" text-anchor="middle" font-size="12" fill="#334155">Label B</text>',
        '<text x="240" y="155" text-anchor="middle" font-size="12" fill="#334155">Label C</text>',
        '</svg>',
    ].join('\n'),
    diagram: [
        '<svg viewBox="0 0 360 90" role="img" aria-label="Replace with the process this shows">',
        '<rect x="10" y="25" width="90" height="40" rx="8" fill="#1d4ed8" />',
        '<text x="55" y="50" text-anchor="middle" font-size="12" fill="#ffffff">Step one</text>',
        '<line x1="100" y1="45" x2="135" y2="45" stroke="#334155" stroke-width="2" />',
        '<rect x="135" y="25" width="90" height="40" rx="8" fill="#2563eb" />',
        '<text x="180" y="50" text-anchor="middle" font-size="12" fill="#ffffff">Step two</text>',
        '<line x1="225" y1="45" x2="260" y2="45" stroke="#334155" stroke-width="2" />',
        '<rect x="260" y="25" width="90" height="40" rx="8" fill="#3b82f6" />',
        '<text x="305" y="50" text-anchor="middle" font-size="12" fill="#ffffff">Step three</text>',
        '</svg>',
    ].join('\n'),
};
const layouts: [PageLayout, string][] = [
    ['standard', 'Standard'],
    ['feature', 'Feature story'],
    ['briefing', 'News briefing'],
    ['guide', 'Step-by-step guide'],
];
type Fields = ReturnType<typeof contentOf>;
const same = (a: Fields, b: Fields) => JSON.stringify(a) === JSON.stringify(b);

export function ReviewEditor({
    initial,
    settings,
}: {
    initial: Issue;
    settings: NewsletterSettings;
}) {
    const id = useId();
    const { can } = useAdminAccess();
    const [issue, setIssue] = useState(initial);
    const [fields, setFields] = useState(() => contentOf(initial));
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [problems, setProblems] = useState<Record<string, string>>({});
    const [conflict, setConflict] = useState('');
    const [notice, setNotice] = useState('');
    const [dialog, setDialog] = useState<'preview' | 'approve' | null>(null);
    const [leaving, setLeaving] = useState<string | null>(null);
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');
    const [fallbackTest, setFallbackTest] = useState<{
        cover: string | null;
        enabled: boolean;
    } | null>(null);
    const allowLeave = useRef(false);
    const body = useRef<HTMLTextAreaElement>(null);
    const timezone = settings.timezone;
    const live = issue.status === 'published';
    const dirty = !same(fields, contentOf(issue));
    // Once published (or scheduled), the article is final from this editor;
    // unpublish/cancel the schedule first to make further changes.
    const open = issue.status === 'pending_review';
    const editable = open && can('newsletter.edit_all');
    const coverBusy = ['queued', 'running'].includes(issue.cover_status);
    const set = (changes: Partial<Fields>) => {
        setFields((current) => ({ ...current, ...changes }));
        setNotice('');
    };

    // Unsaved edits stop in-app navigation until the person decides, and warn before the tab closes.
    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        const stop = router.on('before', (event) => {
            const { visit } = event.detail;
            if (
                allowLeave.current ||
                visit.method !== 'get' ||
                visit.only.length ||
                visit.prefetch
            )
                return;
            event.preventDefault();
            setLeaving(visit.url.href);
        });
        return () => {
            window.removeEventListener('beforeunload', warn);
            stop();
        };
    }, [dirty]);

    // Follow a running image job. Edits made meanwhile are kept; text changed by someone else is a conflict.
    const base = useRef(issue);
    base.current = issue;
    useEffect(() => {
        if (!coverBusy) return;
        let checks = 0;
        const timer = setInterval(async () => {
            if (++checks > 60) return clearInterval(timer);
            try {
                const next = (
                    await api<{ issue: Issue }>(`/issues/${issue.id}`)
                ).issue;
                if (['queued', 'running'].includes(next.cover_status))
                    return setIssue((current) => ({
                        ...current,
                        cover_status: next.cover_status,
                        cover_usage: next.cover_usage,
                    }));
                clearInterval(timer);
                if (!same(contentOf(next), contentOf(base.current)))
                    return setConflict(
                        'Someone else changed this article while the hero visual was being created.',
                    );
                setIssue(next);
                setNotice(
                    next.cover_message ? '' : 'The hero visual is ready.',
                );
                router.reload({ only: ['issues'] });
            } catch {
                // A missed check is repeated on the next tick.
            }
        }, 4000);
        return () => clearInterval(timer);
    }, [coverBusy, issue.id]);

    const adopt = (next: Issue, message: string) => {
        setIssue(next);
        setFields(contentOf(next));
        setProblems({});
        setError('');
        setNotice(message);
        setFallbackTest(null);
        router.reload({ only: ['issues', 'pendingReviews'] });
    };

    async function act(
        name: string,
        path: string,
        method: 'POST' | 'PUT' | 'GET',
        body: unknown,
        message: string,
    ): Promise<boolean> {
        if (busy) return false;
        setBusy(name);
        setError('');
        setProblems({});
        setNotice('');
        try {
            adopt(
                (
                    await api<{ issue: Issue }>(
                        `/issues/${issue.id}${path}`,
                        method,
                        body,
                    )
                ).issue,
                message,
            );
            return true;
        } catch (failure) {
            if (failure instanceof ApiError) setProblems(failure.fields);
            if (
                name === 'save' &&
                failure instanceof ApiError &&
                failure.status === 409
            )
                setConflict(failure.message);
            else
                setError(
                    name === 'save' &&
                        failure instanceof ApiError &&
                        Object.keys(failure.fields).length
                        ? 'Not saved. Check the marked fields.'
                        : errorText(failure),
                );
            return false;
        } finally {
            setBusy('');
        }
    }
    const save = () =>
        act(
            'save',
            '',
            'PUT',
            { ...fields, tags: tagList(fields.tags), revision: issue.revision },
            'Saved.',
        );
    /** Actions on the server use saved text, so pending edits are saved first. */
    const settled = async () => !dirty || (await save());

    async function testFallback() {
        if (busy) return;
        setBusy('test');
        setError('');
        try {
            setFallbackTest(
                await api(`/issues/${issue.id}/cover`, 'POST', {
                    action: 'test',
                }),
            );
        } catch (failure) {
            setError(errorText(failure));
        }
        setBusy('');
    }

    const problem = (key: string) =>
        problems[key] && (
            <p className="nl-error" id={`${id}-${key}-error`} role="alert">
                {problems[key]}
            </p>
        );
    const common = (key: keyof Fields) => ({
        id: `${id}-${key}`,
        readOnly: !editable,
        'aria-invalid': problems[key] ? true : undefined,
        'aria-describedby': problems[key] ? `${id}-${key}-error` : undefined,
    });
    const label = (key: keyof Fields, text: string) => (
        <label className="nl-overline" htmlFor={`${id}-${key}`}>
            {text}
        </label>
    );
    const length = [...fields.title].length;
    /** Put a table or chart at the cursor, on its own lines, so Markdown reads it as one block. */
    const insert = (snippet: string) => {
        const area = body.current;
        const text = fields.body_markdown;
        const at = area ? area.selectionStart : text.length;
        const before = text.slice(0, at).replace(/\s*$/, '');
        const after = text.slice(at).replace(/^\s*/, '');
        set({
            body_markdown: `${before}${before ? '\n\n' : ''}${snippet}\n\n${after}`.trimEnd(),
        });
    };
    const toggleReference = (key: string) =>
        set({
            references: fields.references.includes(key)
                ? fields.references.filter((other) => other !== key)
                : [...fields.references, key],
        });
    const shown = fallbackTest?.cover ?? issue.cover;

    return (
        <section className="nl-card nl-editor" aria-label="Article editor">
            <header>
                <div>
                    <span className={`nl-badge is-${issue.badge.tone}`}>
                        {issue.badge.label}
                    </span>
                    <span className="nl-badge is-plain nl-mono">
                        Confidence: {issue.confidence}%
                    </span>
                    {live && issue.has_changes && (
                        <span className="nl-badge is-amber">
                            Edits not live
                        </span>
                    )}
                </div>
                {!live && (
                    <div>
                        <button
                            type="button"
                            className="nl-button"
                            disabled={!editable || !!busy}
                            onClick={save}
                        >
                            {busy === 'save' ? 'Saving...' : 'Save draft'}
                        </button>
                        <button
                            type="button"
                            className="nl-button"
                            onClick={() => setDialog('preview')}
                        >
                            Preview
                        </button>
                        <button
                            type="button"
                            className="nl-button is-green-solid"
                            disabled={
                                !open ||
                                // While saving, the button keeps focus for when the dialog closes.
                                (!!busy && busy !== 'save') ||
                                !can('newsletter.publish')
                            }
                            title={
                                can('newsletter.publish')
                                    ? undefined
                                    : 'You need publish access.'
                            }
                            onClick={async () => {
                                if (await settled()) setDialog('approve');
                            }}
                        >
                            <Check size={13} aria-hidden="true" />
                            Approve &amp; publish
                        </button>
                    </div>
                )}
            </header>
            <div className="nl-editor-body">
                {conflict && (
                    <div className="nl-note is-danger" role="alert">
                        {conflict}{' '}
                        <button
                            type="button"
                            className="nl-link"
                            disabled={!!busy}
                            onClick={async () => {
                                if (
                                    await act(
                                        'load',
                                        '',
                                        'GET',
                                        undefined,
                                        'Loaded the latest version.',
                                    )
                                )
                                    setConflict('');
                            }}
                        >
                            Load the latest version
                        </button>{' '}
                        Your unsaved edits here will be replaced.
                    </div>
                )}
                {error && (
                    <p className="nl-error" role="alert">
                        {error}
                    </p>
                )}
                {(notice || (dirty && editable)) && (
                    <p className="nl-save-state" role="status">
                        {dirty
                            ? 'Unsaved changes.'
                            : `${notice} Last saved ${dateTime(issue.updated_at, timezone)}.`}
                    </p>
                )}
                {issue.status === 'pending_review' &&
                    issue.review_reasons.length > 0 && (
                        <div className="nl-note is-warning">
                            <strong>Why this needs review</strong>
                            <ul>
                                {issue.review_reasons.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                {issue.status === 'approved' && (
                    <p className="nl-note">
                        Publishes {dateTime(issue.publication_at, timezone)} (
                        {timezone}). Cancel the schedule to edit it.
                    </p>
                )}
                {issue.reject_reason && issue.status === 'rejected' && (
                    <p className="nl-note">Rejected: {issue.reject_reason}</p>
                )}
                <div className="nl-hero">
                    <div className="nl-hero-bar">
                        <p>
                            <b>16:9 editorial hero visual</b> (No text/logos)
                        </p>
                        <div>
                            <button
                                type="button"
                                className="nl-button"
                                disabled={!editable || !!busy || coverBusy}
                                onClick={async () => {
                                    if (await settled())
                                        await act(
                                            'cover',
                                            '/cover',
                                            'POST',
                                            { action: 'retry' },
                                            'The new hero visual is queued.',
                                        );
                                }}
                            >
                                <RotateCw size={12} aria-hidden="true" />
                                {coverBusy
                                    ? 'Creating Visual...'
                                    : 'Regenerate editorial visual'}
                            </button>
                            <button
                                type="button"
                                className="nl-button is-amber"
                                disabled={!editable || !!busy}
                                onClick={testFallback}
                            >
                                Test fallback cover
                            </button>
                        </div>
                    </div>
                    <div className="nl-media">
                        {shown ? (
                            <img
                                src={
                                    fallbackTest?.cover ?? applicationUrl(shown)
                                }
                                alt={issue.hero_alt}
                            />
                        ) : (
                            <span>
                                {coverBusy
                                    ? 'Creating the hero visual...'
                                    : 'No hero visual yet'}
                            </span>
                        )}
                    </div>
                    {coverBusy ? (
                        <GenerationProgress
                            title="Creating the hero visual"
                            queued={issue.cover_status === 'queued'}
                            usage={issue.cover_usage}
                        />
                    ) : (
                        <GenerationUsage usage={issue.cover_usage} />
                    )}
                    {fallbackTest && (
                        <div className="nl-note is-warning" role="status">
                            <strong>Fallback test</strong>{' '}
                            {fallbackTest.cover
                                ? fallbackTest.enabled
                                    ? 'This cover is available and is used when the image service fails.'
                                    : 'This cover is available, but the automatic fallback is switched off in Backend Setup.'
                                : 'The fallback cover file is missing.'}{' '}
                            The article was not changed.
                            <span className="nl-actions">
                                {fallbackTest.cover && (
                                    <button
                                        type="button"
                                        className="nl-link"
                                        disabled={!!busy || coverBusy}
                                        onClick={async () => {
                                            if (await settled())
                                                await act(
                                                    'cover',
                                                    '/cover',
                                                    'POST',
                                                    { action: 'fallback' },
                                                    'Fallback cover applied to this draft.',
                                                );
                                        }}
                                    >
                                        Use this cover
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="nl-link"
                                    onClick={() => setFallbackTest(null)}
                                >
                                    End test
                                </button>
                            </span>
                        </div>
                    )}
                    {issue.cover_message && !coverBusy && (
                        <p className="nl-error">
                            The last image attempt failed. {issue.cover_message}
                        </p>
                    )}
                </div>
                <div className="nl-topic-headline">
                    <div className="nl-field">
                        {label('category', 'Topic badge')}
                        <input
                            {...common('category')}
                            className="nl-input is-strong"
                            list={`${id}-topics`}
                            maxLength={60}
                            value={fields.category}
                            onChange={(event) =>
                                set({ category: event.target.value })
                            }
                        />
                        <datalist id={`${id}-topics`}>
                            {settings.topics.map((topic) => (
                                <option key={topic.name} value={topic.name} />
                            ))}
                        </datalist>
                        {problem('category')}
                    </div>
                    <div className="nl-field">
                        <div className="nl-label-row">
                            {label('title', 'Headline')}
                            <span
                                className={`nl-mono ${length > settings.headline_max ? 'is-over' : 'is-green'}`}
                            >
                                {length} / {settings.headline_max} chars
                            </span>
                        </div>
                        <input
                            {...common('title')}
                            className="nl-input is-headline"
                            value={fields.title}
                            onChange={(event) =>
                                set({ title: event.target.value })
                            }
                        />
                        {problem('title')}
                    </div>
                </div>
                <div className="nl-topic-headline">
                    {(['editorial_type', 'geography'] as const).map(key => {
                        const options = key === 'editorial_type' ? (issue.editorial_type_options ?? []) : settings.regions.map(region => region.name);
                        return <div className="nl-field" key={key}>
                            {label(key, key === 'editorial_type' ? 'Public story type' : 'Geographic focus')}
                            <select {...common(key)} className="nl-input" value={fields[key]} disabled={!editable}
                                onChange={event => set({ [key]: event.target.value })}>
                                <option value="">Not specified</option>
                                {[...new Set([...options, ...(fields[key] ? [fields[key]] : [])])].map(option => <option key={option}>{option}</option>)}
                            </select>{problem(key)}
                        </div>;
                    })}
                </div>
                <div className="nl-field">
                    {label('tags', 'Tags (comma separated, 3 to 6)')}
                    <input
                        {...common('tags')}
                        className="nl-input is-slim"
                        placeholder="e.g. Project Intake, PMO, Governance"
                        value={fields.tags}
                        onChange={(event) => set({ tags: event.target.value })}
                    />
                    {tagList(fields.tags).length > 0 && (
                        <ul className="nl-article-tags" aria-label="Tag preview">
                            {tagList(fields.tags).map((tag) => (
                                <li key={tag}>{tag}</li>
                            ))}
                        </ul>
                    )}
                    {problem('tags')}
                </div>
                <div className="nl-field">
                    {label('summary', 'Subheadline / standfirst')}
                    <textarea
                        {...common('summary')}
                        className="nl-input"
                        rows={2}
                        maxLength={600}
                        value={fields.summary}
                        onChange={(event) =>
                            set({ summary: event.target.value })
                        }
                    />
                    {problem('summary')}
                </div>
                <fieldset className="nl-field">
                    <legend className="nl-overline">
                        Key takeaways (3 bullets)
                    </legend>
                    {fields.takeaways.map((item, index) => (
                        <div key={index}>
                            <input
                                className="nl-input is-slim"
                                aria-label={`Key takeaway ${index + 1}`}
                                aria-invalid={
                                    problems[`takeaways.${index}`]
                                        ? true
                                        : undefined
                                }
                                maxLength={300}
                                readOnly={!editable}
                                value={item}
                                onChange={(event) =>
                                    set({
                                        takeaways: fields.takeaways.map(
                                            (other, position) =>
                                                position === index
                                                    ? event.target.value
                                                    : other,
                                        ),
                                    })
                                }
                            />
                            {problem(`takeaways.${index}`)}
                        </div>
                    ))}
                </fieldset>
                <div className="nl-field">
                    {label(
                        'body_markdown',
                        'Article body (separate paragraphs with blank line)',
                    )}
                    {editable && (
                        <div
                            className="nl-body-tools"
                            role="toolbar"
                            aria-label="Insert into the article body"
                        >
                            <span>Insert:</span>
                            <button
                                type="button"
                                className="nl-button is-small"
                                onClick={() => insert(snippets.table)}
                            >
                                Table
                            </button>
                            <button
                                type="button"
                                className="nl-button is-small"
                                onClick={() => insert(snippets.chart)}
                            >
                                Bar chart
                            </button>
                            <button
                                type="button"
                                className="nl-button is-small"
                                onClick={() => insert(snippets.diagram)}
                            >
                                Flow diagram
                            </button>
                            <small>
                                Replace the sample labels and values with the
                                article&rsquo;s real content before publishing.
                            </small>
                        </div>
                    )}
                    <textarea
                        {...common('body_markdown')}
                        ref={body}
                        className="nl-input"
                        rows={7}
                        maxLength={30000}
                        value={fields.body_markdown}
                        onChange={(event) =>
                            set({ body_markdown: event.target.value })
                        }
                    />
                    {problem('body_markdown')}
                </div>
                <div className="nl-field">
                    {label('layout', 'Details page layout')}
                    <select
                        id={`${id}-layout`}
                        className="nl-input nl-select"
                        disabled={!editable}
                        value={fields.layout}
                        onChange={(event) =>
                            set({ layout: event.target.value as PageLayout })
                        }
                    >
                        {layouts.map(([value, text]) => (
                            <option key={value} value={value}>
                                {text}
                            </option>
                        ))}
                    </select>
                    {problem('layout')}
                </div>
                <div className="nl-seo">
                    <div className="nl-field">
                        {label('slug', 'SEO slug')}
                        <input
                            {...common('slug')}
                            className="nl-input is-slim nl-mono"
                            maxLength={180}
                            readOnly={!editable || live}
                            title={
                                live
                                    ? 'The web address is fixed while the article is published.'
                                    : undefined
                            }
                            value={fields.slug}
                            onChange={(event) =>
                                set({ slug: event.target.value })
                            }
                        />
                        {problem('slug')}
                    </div>
                    <div className="nl-field">
                        {label('meta_description', 'Meta description')}
                        <input
                            {...common('meta_description')}
                            className="nl-input is-slim"
                            maxLength={160}
                            value={fields.meta_description}
                            onChange={(event) =>
                                set({ meta_description: event.target.value })
                            }
                        />
                        {problem('meta_description')}
                    </div>
                </div>
                <div className="nl-field">
                    <h3 className="nl-overline">
                        Verified source attribution (live grounded URLs)
                    </h3>
                    {issue.sources.length ? (
                        <ul className="nl-source-chips">
                            {issue.sources.map((source) => (
                                <li
                                    key={source.url}
                                    className={
                                        source.live
                                            ? 'is-live'
                                            : source.live === false
                                              ? 'is-dead'
                                              : undefined
                                    }
                                >
                                    <i aria-hidden="true" />
                                    <a
                                        href={source.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={source.title}
                                    >
                                        {source.publisher}
                                    </a>
                                    <span>
                                        •{' '}
                                        {source.live
                                            ? 'Verified Editorial Signal'
                                            : source.live === false
                                              ? 'Could Not Be Verified'
                                              : 'Not Verified Yet'}
                                    </span>
                                    {source.checked_at && (
                                        <small>
                                            ({ago(source.checked_at)})
                                        </small>
                                    )}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p>
                            No source is attached. Check any factual claim
                            before publishing.
                        </p>
                    )}
                </div>
                <fieldset className="nl-field">
                    <legend className="nl-overline">
                        References
                    </legend>
                    <div className="nl-label-row">
                        <span role="status">
                            {fields.references.length} of{' '}
                            {issue.reference_options.length} selected. An
                            article needs at least one.
                        </span>
                        {editable && (
                            <button
                                type="button"
                                className="nl-button"
                                disabled={
                                    fields.references.length >=
                                    issue.reference_options.length
                                }
                                onClick={() =>
                                    set({
                                        references: issue.reference_options.map(
                                            (option) => option.key,
                                        ),
                                    })
                                }
                            >
                                Select all
                            </button>
                        )}
                    </div>
                    <div className="nl-reference-options">
                        {issue.reference_options.map((option) => {
                            const checked = fields.references.includes(
                                option.key,
                            );
                            return (
                                <label key={option.key}>
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={!editable}
                                        onChange={() =>
                                            toggleReference(option.key)
                                        }
                                    />
                                    <span>
                                        {option.label}
                                        <small>{option.publisher}</small>
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                    {problem('references')}
                </fieldset>
                {((issue.status === 'pending_review' && editable) ||
                    (['approved', 'published'].includes(issue.status) &&
                        can('newsletter.publish'))) && (
                    <footer className="nl-editor-footer">
                        {issue.status === 'pending_review' ? (
                            <>
                                <button
                                    type="button"
                                    className="nl-button is-danger"
                                    aria-expanded={rejecting}
                                    onClick={() => setRejecting(!rejecting)}
                                >
                                    Reject draft
                                </button>
                                {rejecting && (
                                    <>
                                        <input
                                            className="nl-input"
                                            aria-label="Reason for rejecting"
                                            placeholder="Reason for rejecting"
                                            maxLength={500}
                                            value={reason}
                                            onChange={(event) =>
                                                setReason(event.target.value)
                                            }
                                        />
                                        <button
                                            type="button"
                                            className="nl-button is-danger"
                                            disabled={
                                                !!busy ||
                                                reason.trim().length < 3
                                            }
                                            onClick={() =>
                                                act(
                                                    'reject',
                                                    '/reject',
                                                    'POST',
                                                    { reason },
                                                    'Rejected.',
                                                )
                                            }
                                        >
                                            Confirm reject
                                        </button>
                                    </>
                                )}
                            </>
                        ) : (
                            <button
                                type="button"
                                className="nl-button"
                                disabled={!!busy || dirty}
                                onClick={() => {
                                    if (
                                        window.confirm(
                                            live
                                                ? 'Remove this article from the website and return it to review?'
                                                : 'Cancel the schedule and return this article to review?',
                                        )
                                    )
                                        void act(
                                            'hold',
                                            '/hold',
                                            'POST',
                                            {},
                                            'Returned to review.',
                                        );
                                }}
                            >
                                {live ? 'Unpublish' : 'Cancel Schedule'}
                            </button>
                        )}
                    </footer>
                )}
            </div>
            {dialog === 'preview' && (
                <EditorPreview
                    article={{
                        ...fields,
                        sources: issue.sources,
                        tags: tagList(fields.tags),
                        references: issue.reference_options.filter((option) =>
                            fields.references.includes(option.key),
                        ),
                        presentation:
                            fields.layout === 'standard'
                                ? {
                                      layout: 'standard',
                                      blocks: [
                                          'summary',
                                          'hero',
                                          'takeaways',
                                          'body',
                                      ],
                                      highlight: null,
                                  }
                                : {
                                      ...issue.presentation,
                                      layout: fields.layout,
                                  },
                        cover: issue.cover,
                        hero_alt: issue.hero_alt,
                        published_at: issue.published_at,
                    }}
                    body={fields.body_markdown}
                    timezone={timezone}
                    unsaved={dirty}
                    onClose={() => setDialog(null)}
                />
            )}
            {dialog === 'approve' && (
                <ApproveDialog
                    issue={issue}
                    timezone={timezone}
                    onChecked={setIssue}
                    onDone={(next, message) => {
                        setDialog(null);
                        adopt(next, message);
                    }}
                    onConflict={(message) => {
                        setDialog(null);
                        setConflict(message);
                    }}
                    onClose={() => setDialog(null)}
                />
            )}
            {leaving && (
                <UnsavedDialog
                    busy={busy === 'save'}
                    onCancel={() => setLeaving(null)}
                    onDiscard={() => {
                        allowLeave.current = true;
                        router.visit(leaving);
                    }}
                    onSave={async () => {
                        const target = leaving;
                        if (await save()) {
                            allowLeave.current = true;
                            router.visit(target);
                        } else setLeaving(null);
                    }}
                />
            )}
        </section>
    );
}
