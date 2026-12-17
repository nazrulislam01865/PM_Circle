import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { InsightsShell, InsightsCard, InsightsBadge } from '@/components/admin/insights/InsightsShell';

type Props = {
    topics: string[];
    articleType: string;
    researchConfigured: boolean;
    automationEnabled: boolean;
    manualEnabled: boolean;
};

const modes = [
    { key: 'auto', label: 'Automatic discovery now', desc: 'AI finds a trending topic, researches it, and writes a draft.', needsAi: true },
    { key: 'topic', label: 'Manual topic', desc: 'You choose the topic; AI handles research and writing.', needsAi: true },
    { key: 'url', label: 'From URL', desc: 'AI reads a source URL and writes an article about it.', needsAi: true },
    { key: 'documents', label: 'From documents', desc: 'Upload research documents for AI to synthesize.', needsAi: true },
    { key: 'instructions', label: 'From instructions', desc: 'Give detailed editorial instructions for AI to follow.', needsAi: true },
    { key: 'manual', label: 'Manual writing', desc: 'Write the article yourself in the editor. No AI cost.', needsAi: false },
] as const;

type ModeKey = typeof modes[number]['key'];

export default function InsightsCreate({ topics, articleType, researchConfigured, manualEnabled }: Props) {
    const [mode, setMode] = useState<ModeKey>('auto');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const [topic, setTopic] = useState('');
    const [sourceUrl, setSourceUrl] = useState('');
    const [brief, setBrief] = useState('');
    const [family, setFamily] = useState('Auto');
    const [selectedArticleType, setSelectedArticleType] = useState('Auto');
    const [access, setAccess] = useState('Public');
    const [geography, setGeography] = useState('Bangladesh');
    const [quantity, setQuantity] = useState(1);
    const [headline, setHeadline] = useState('');
    const [summary, setSummary] = useState('');
    const [body, setBody] = useState('');
    const [documents, setDocuments] = useState<FileList | null>(null);
    const [documentRights, setDocumentRights] = useState(false);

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

        if (mode === 'url' && !/^https?:\/\//.test(sourceUrl.trim())) {
            setError('Enter a valid HTTPS source URL.');
            return;
        }

        if (mode === 'instructions' && !brief.trim()) {
            setError('Enter editorial instructions.');
            return;
        }

        if (mode === 'topic' && !topic) {
            setError('Select a topic.');
            return;
        }

        if (mode === 'documents') {
            setError('Document upload is not yet available. Use "From URL" or "Manual writing" instead.');
            return;
        }

        const slotKey = generateSlotKey();
        let editorialBrief = brief;
        if (mode === 'topic' && topic) {
            editorialBrief = `Topic: ${topic}` + (brief ? `\n\n${brief}` : '');
        }
        if (mode === 'url' && sourceUrl.trim()) {
            editorialBrief = `Source URL: ${sourceUrl.trim()}` + (brief ? `\n\n${brief}` : '');
        }

        editorialBrief = [
            editorialBrief,
            `Family: ${family}`,
            `Article type: ${selectedArticleType}`,
            `Access: ${access}`,
            `Geography: ${geography}`,
            mode === 'auto' ? `Quantity: ${quantity}` : '',
        ].filter(Boolean).join('\n');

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
                    return;
                }
                const runsUrl = applicationUrl('/admin/ai/insights?section=operations&view=runs')
                    + (data.draft_id ? `&highlight=${encodeURIComponent(String(data.draft_id))}` : '');
                router.visit(runsUrl);
            })
            .catch(() => setError('Network error. Check your connection and try again.'))
            .finally(() => setBusy(false));
    }

    return (
        <AdminLayout title="Create insight" active="/admin/ai/insights" insightsMode>
            <InsightsShell active="create" title="Create insight" subtitle="Choose the assignment method. All generated content stays private until reviewed.">
                <InsightsCard title="Generation method" className="pm-insights-create-methods">
                    <div className="pm-insights-modegrid">
                        {modes.map(m => (
                            <button
                                key={m.key}
                                type="button"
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

                        <div className="pm-insights-field-grid">
                            <div className="pm-insights-config-field">
                                <label htmlFor="create-topic">Topic</label>
                                <select id="create-topic" value={topic} onChange={e => setTopic(e.target.value)}>
                                    <option value="">Auto</option>
                                    {topics.map(t => <option key={t}>{t}</option>)}
                                </select>
                            </div>
                            <div className="pm-insights-config-field">
                                <label htmlFor="create-family">Family</label>
                                <select id="create-family" value={family} onChange={e => setFamily(e.target.value)}><option>Auto</option><option>News &amp; trends</option><option>Career &amp; learning</option></select>
                            </div>
                            <div className="pm-insights-config-field">
                                <label htmlFor="create-type">Article type</label>
                                <select id="create-type" value={selectedArticleType} onChange={e => setSelectedArticleType(e.target.value)}><option>Auto</option><option>{articleType || 'Educational explainer'}</option></select>
                            </div>
                            <div className="pm-insights-config-field">
                                <label htmlFor="create-access">Access</label>
                                <select id="create-access" value={access} onChange={e => setAccess(e.target.value)}><option>Public</option><option>Premium</option></select>
                            </div>
                            <div className="pm-insights-config-field">
                                <label htmlFor="create-geography">Geography</label>
                                <select id="create-geography" value={geography} onChange={e => setGeography(e.target.value)}><option>Bangladesh</option><option>Global</option><option>South Asia</option></select>
                            </div>
                            {mode === 'auto' && <div className="pm-insights-config-field"><label htmlFor="create-quantity">Quantity</label><input id="create-quantity" type="number" min={1} max={10} value={quantity} onChange={e => setQuantity(Number(e.target.value) || 1)} /></div>}
                            {mode === 'topic' && (
                                <div className="pm-insights-config-field">
                                    <small>The AI will research and write about this specific topic.</small>
                                </div>
                            )}

                            {mode === 'url' && (
                                <div className="pm-insights-config-field pm-insights-field-full">
                                    <label htmlFor="create-url">Source URL</label>
                                    <input id="create-url" type="url" placeholder="https://example.com/article" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} />
                                    <small>The AI will read this source and write an article based on it.</small>
                                </div>
                            )}

                            {mode === 'documents' && (
                                <div className="pm-insights-config-field pm-insights-field-full">
                                    <label htmlFor="create-documents">Research documents (demo selection only)</label>
                                    <input id="create-documents" type="file" accept=".pdf,.docx,.txt" multiple onChange={e => setDocuments(e.target.files)} />
                                    <label className="pm-insights-choice"><input type="checkbox" checked={documentRights} onChange={e => setDocumentRights(e.target.checked)} /> I have permission to use this material</label>
                                    <small>Document ingestion is not yet available in the production backend.</small>
                                </div>
                            )}

                            {mode === 'manual' && <>
                                <div className="pm-insights-config-field pm-insights-field-full"><label htmlFor="create-headline">Headline</label><input id="create-headline" value={headline} onChange={e => setHeadline(e.target.value)} /></div>
                                <div className="pm-insights-config-field pm-insights-field-full"><label htmlFor="create-summary">Summary</label><textarea id="create-summary" value={summary} onChange={e => setSummary(e.target.value)} /></div>
                                <div className="pm-insights-config-field pm-insights-field-full"><label htmlFor="create-body">Body</label><textarea id="create-body" value={body} onChange={e => setBody(e.target.value)} /></div>
                            </>}

                            {(mode !== 'manual' && mode !== 'documents') && (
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

                        {mode === 'manual' && (
                            <div className="pm-insights-callout" style={{ marginTop: 'var(--s4)' }}>
                                You'll be taken to the article editor to write the article yourself. No AI generation cost.
                            </div>
                        )}

                        {error && <p role="alert" className="pm-admin-error" style={{ marginTop: 'var(--s3)' }}>{error}</p>}

                        <div className="pm-insights-editor-actions" style={{ marginTop: 'var(--s4)' }}>
                            <button
                                type="button"
                                className="pm-admin-button pm-admin-button-primary"
                                disabled={busy || (needsAi && !aiReady && mode !== 'documents')}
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
