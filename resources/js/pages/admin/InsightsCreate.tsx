import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { InsightsShell, InsightsCard } from '@/components/admin/insights/InsightsShell';
import { AdminChoice } from '@/components/admin/AdminChoice';

type Props = {
    topics: { value: string; label: string }[];
    articleTypes: { value: string; label: string }[];
    families: { value: string; label: string }[];
    researchConfigured: boolean;
};

const modes = [
    { key: 'auto', label: 'Automatic discovery now', desc: 'AI finds a trending topic, researches it, and writes a draft.', needsAi: true },
    { key: 'topic', label: 'Manual topic', desc: 'Choose a topic to guide AI research and writing.', needsAi: true },
    { key: 'url', label: 'From URL', desc: 'Use the source URL with a research brief.', needsAi: true },
    { key: 'documents', label: 'From documents', desc: 'Choose files and provide synthesis instructions.', needsAi: true },
    { key: 'instructions', label: 'From instructions', desc: 'Give detailed editorial instructions for AI to follow.', needsAi: true },
    { key: 'manual', label: 'Manual writing', desc: 'Write the article yourself in the editor. No AI cost.', needsAi: false },
] as const;

const accessOptions = [
    { value: 'Public', label: 'Public' },
    { value: 'Premium', label: 'Premium' },
];
const geographyOptions = [
    { value: 'Global', label: 'Global' },
    { value: 'Bangladesh', label: 'Bangladesh' },
    { value: 'South Asia', label: 'South Asia' },
];

type ModeKey = typeof modes[number]['key'];

export default function InsightsCreate({ topics, articleTypes, families, researchConfigured }: Props) {
    const [mode, setMode] = useState<ModeKey>('auto');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const [topic, setTopic] = useState('');
    const [brief, setBrief] = useState('');
    const [sourceUrl, setSourceUrl] = useState('');
    const [documents, setDocuments] = useState<FileList | null>(null);
    const [documentRights, setDocumentRights] = useState(false);
    const [articleTypeValue, setArticleTypeValue] = useState('');
    const [family, setFamily] = useState('');
    const [access, setAccess] = useState('Public');
    const [geography, setGeography] = useState('Global');

    const currentMode = modes.find(m => m.key === mode)!;
    const needsAi = currentMode.needsAi;
    const aiReady = researchConfigured;

    function generateSlotKey(): string {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const ts = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
        return `trend:manual-${ts}`;
    }

    function submit() {
        setError('');

        if (mode === 'manual') {
            router.visit(applicationUrl('/admin/insight-reports/create'));
            return;
        }

        if (!aiReady) {
            setError('AI research is not configured. Configure a provider in Configuration → AI Connections & Budgets, then test the connection.');
            return;
        }

        if (mode === 'instructions' && !brief.trim()) {
            setError('Enter editorial instructions.');
            return;
        }

        if (mode === 'url' && !sourceUrl.trim()) {
            setError('Enter a source URL.');
            return;
        }

        if (mode === 'documents') {
            setError('File synthesis is not available yet. Files are not uploaded or sent to the generation service.');
            return;
        }

        if (mode === 'topic' && !topic) {
            setError('Select a topic.');
            return;
        }

        const slotKey = generateSlotKey();
        let editorialBrief = brief;
        editorialBrief = [
            topic ? `Topic: ${topic}` : '',
            mode === 'url' ? `Source URL: ${sourceUrl.trim()}` : '',
            articleTypeValue ? `Article type: ${articleTypeValue}` : '',
            family ? `Family: ${family}` : '',
            `Geography: ${geography}`,
            editorialBrief,
        ].filter(Boolean).join('\n\n');

        setBusy(true);

        fetch(applicationUrl('/admin/ai/insights/drafts'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-XSRF-TOKEN': decodeURIComponent(document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? ''),
            },
            body: JSON.stringify({
                slot_key: slotKey,
                brief: editorialBrief || null,
            }),
        })
            .then(async (res) => {
                const data = await res.json();
                if (!res.ok) {
                    setError(data.code || data.message || `Generation failed (${res.status}).`);
                    setBusy(false);
                    return;
                }
                const draftId = data.draft_id ? String(data.draft_id) : '';
                const runsUrl = applicationUrl('/admin/ai/insights?section=operations&view=runs')
                    + (draftId ? `&generating=${encodeURIComponent(draftId)}` : '');
                router.visit(runsUrl);
            })
            .catch(() => { setError('Network error. Check your connection and try again.'); setBusy(false); });
    }

    return (
        <AdminLayout title="Create insight" active="/admin/ai/insights" selectedTrendSection="create" insightsMode>
            <InsightsShell active="create" title="Create insight" subtitle="Choose the assignment method. All generated content stays private until reviewed.">
                <InsightsCard title="Generation method" className="pm-insights-create-methods">
                    <div className="pm-insights-modegrid" role="group" aria-label="Choose a creation method">
                        {modes.map(m => (
                            <button
                                key={m.key}
                                type="button"
                                aria-pressed={m.key === mode}
                                className={`pm-insights-mode-btn${m.key === mode ? ' is-active' : ''}`}
                                onClick={() => { setMode(m.key); setError(''); }}
                            >
                                <strong>{m.label}</strong>
                                <span>{m.desc}</span>
                            </button>
                        ))}
                    </div>
                </InsightsCard>

                <InsightsCard title={currentMode.label}>
                        {needsAi && !aiReady && (
                            <div className="pm-insights-callout is-warning" style={{ marginBottom: 'var(--s4)' }}>
                                AI research is not configured. <Link href={applicationUrl('/admin/ai/insights?section=setup')}>Open Configuration</Link> to set up a provider connection before generating.
                            </div>
                        )}
                        {mode === 'documents' && <div className="pm-insights-callout is-warning" role="status">Files can be selected for preparation, but this app does not have a safe document ingestion endpoint, so they cannot be submitted or synthesized yet.</div>}
                        {mode === 'manual' && <div className="pm-insights-callout">Write and save the headline, summary, body, and article details in the existing editor.</div>}

                        <div className="pm-insights-field-grid">
                            <div className="pm-insights-config-field">
                                <AdminChoice id="create-topic" label="Topic" value={topic} onChange={setTopic} options={topics} placeholder={mode === 'topic' ? 'Choose a topic' : 'Auto'} required={mode === 'topic'} />
                                <small>{mode === 'manual' ? 'Choose the topic when writing in the article editor.' : 'Options are managed in Master Data. The selected topic guides this assignment.'}</small>
                            </div>
                            <div className="pm-insights-config-field">
                                <AdminChoice id="create-type" label="Article type" value={articleTypeValue} onChange={setArticleTypeValue} options={articleTypes} placeholder="Auto" />
                                <small>{mode === 'manual' ? 'Select the type when writing in the article editor.' : 'The selected type guides the assignment brief.'}</small>
                            </div>
                            <div className="pm-insights-config-field">
                                <AdminChoice id="create-family" label="Family" value={family} onChange={setFamily} options={families} placeholder="Auto" />
                                <small>{mode === 'manual' ? 'Choose the category when writing in the article editor.' : 'The selected family guides the assignment brief. Final classification is checked during review.'}</small>
                            </div>
                            <div className="pm-insights-config-field">
                                <AdminChoice id="create-access" label="Access" value={access} onChange={setAccess} options={accessOptions} />
                                <small>{access === 'Premium' ? 'Premium access is selected. Publication still requires an entitlement contract.' : 'Public access is selected.'}</small>
                            </div>
                            {mode !== 'manual' && <div className="pm-insights-config-field">
                                <AdminChoice id="create-geography" label="Geography" value={geography} onChange={setGeography} options={geographyOptions} />
                            </div>}
                            {mode === 'auto' && <div className="pm-insights-config-field"><label htmlFor="create-quantity">Quantity</label><input id="create-quantity" value="1 article per run" disabled /><small>Each run creates one draft.</small></div>}
                            {mode === 'topic' && (
                                <div className="pm-insights-config-field">
                                    <small>The AI will research and write about this specific topic.</small>
                                </div>
                            )}

                            {mode === 'url' && (
                                <div className="pm-insights-config-field pm-insights-field-full">
                                    <label htmlFor="create-url">Source URL</label>
                                    <label htmlFor="create-url">Source URL</label><input id="create-url" type="url" placeholder="https://example.com/article" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} required />
                                    <small>The URL and your brief guide the research request; the system does not fetch this exact URL yet.</small>
                                </div>
                            )}

                            {mode === 'documents' && (
                                <div className="pm-insights-config-field pm-insights-field-full">
                                    <label htmlFor="create-documents">Research documents</label>
                                    <label htmlFor="create-documents" className="pm-insights-upload-drop"><span className="pm-insights-upload-icon" aria-hidden="true">↑</span><strong>{documents?.length ? `${documents.length} file${documents.length === 1 ? '' : 's'} selected` : 'Choose research files'}</strong><span>PDF, DOCX, or TXT · up to 10 MB each</span><input id="create-documents" type="file" accept=".pdf,.docx,.txt" multiple onChange={e => setDocuments(e.target.files)} /></label>
                                    {documents?.length ? <ul className="pm-insights-upload-list">{Array.from(documents).map(file => <li key={`${file.name}:${file.size}`}>{file.name} <span>{(file.size / 1024 / 1024).toFixed(1)} MB</span></li>)}</ul> : null}
                                    <label className="pm-insights-choice"><input type="checkbox" checked={documentRights} onChange={e => setDocumentRights(e.target.checked)} /> I have permission to use these materials</label>
                                </div>
                            )}


                            {(mode === 'auto' || mode === 'topic' || mode === 'instructions') && (
                                <div className="pm-insights-config-field pm-insights-field-full">
                                    <label htmlFor="create-brief">
                                        {mode === 'instructions' ? 'Editorial instructions (required)' : 'Editorial brief / angle (optional)'}
                                    </label>
                                    <textarea
                                        id="create-brief"
                                        value={brief}
                                        onChange={e => setBrief(e.target.value)}
                                        placeholder={mode === 'instructions'
                                            ? 'Describe what the article should cover, the angle, key points, and any constraints…'
                                            : 'Optional guidance for the AI: preferred angle, emphasis, context…'}
                                        style={{ minHeight: '6rem' }}
                                    />
                                </div>
                            )}
                        </div>

                        {mode === 'auto' && (
                            <div className="pm-insights-callout" style={{ marginTop: 'var(--s4)' }}>
                                The AI will automatically discover a trending topic based on your configured settings, research it using web sources, and produce a draft for editorial review.
                            </div>
                        )}


                        {error && <p role="alert" className="pm-admin-error" style={{ marginTop: 'var(--s3)' }}>{error}</p>}

                        <div className="pm-insights-editor-actions" style={{ marginTop: 'var(--s4)' }}>
                            <button
                                type="button"
                                className="pm-admin-button pm-admin-button-primary"
                                disabled={busy || mode === 'documents' || (needsAi && !aiReady)}
                                onClick={submit}
                            >
                                {busy ? 'Starting generation…' : mode === 'manual' ? 'Open article editor' : 'Start generation'}
                            </button>
                        </div>
                    </InsightsCard>
            </InsightsShell>
        </AdminLayout>
    );
}
