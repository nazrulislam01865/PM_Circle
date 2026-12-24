import { Link, router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { InsightsShell } from '@/components/admin/insights/InsightsShell';
import { InsightsReviewQueue } from '@/components/admin/insights/InsightsReviewQueue';
import { TrendDraftWorkspace, queueInsightDraft } from '@/components/admin/career-trends/TrendDraftWorkspace';
import { insightReviewListPath } from '@/components/admin/career-trends/reviewState';
import { applicationUrl } from '@/lib/application-url';

type Mode = 'Automatic discovery now' | 'Manual topic' | 'From URL' | 'From documents' | 'From instructions' | 'Manual writing';
const modes: Mode[] = ['Automatic discovery now', 'Manual topic', 'From URL', 'From documents', 'From instructions', 'Manual writing'];
type Props = { automaticResearch: boolean; researchConfigured: boolean; minimum: number; coverEnabled: boolean; timezone: string; list?: 'drafts' | 'failed'; reviewId?: number | null; reviewing: boolean; configuredTopics: string[]; configuredArticleType: string };

function Creation({ researchConfigured, configuredTopics, configuredArticleType }: { researchConfigured: boolean; configuredTopics: string[]; configuredArticleType: string }) {
    const [mode, setMode] = useState<Mode>('Automatic discovery now');
    const [topic, setTopic] = useState('Auto');
    const [family, setFamily] = useState('Auto');
    const [articleType, setArticleType] = useState('Auto');
    const [access, setAccess] = useState('Public');
    const [geography, setGeography] = useState('Bangladesh');
    const [quantity, setQuantity] = useState(1);
    const [sourceUrls, setSourceUrls] = useState('');
    const [rights, setRights] = useState(false);
    const [headline, setHeadline] = useState('');
    const [summary, setSummary] = useState('');
    const [body, setBody] = useState('');
    const [brief, setBrief] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const slot = useRef<string | null>(null);
    const supported = mode === 'Automatic discovery now' && topic === 'Auto' && family === 'Auto' && articleType === 'Auto' && access === 'Public' && geography === 'Bangladesh' && quantity === 1 && !brief.trim();
    const reason = mode === 'Automatic discovery now' ? 'The current generation endpoint accepts automatic discovery only. Assignment fields and quantity are shown for prototype coverage but are not yet accepted by the server.' : 'This creation method has no approved backend contract. Your entries are not submitted or stored.';
    async function start() {
        if (!supported || busy) return;
        setBusy(true); setError('');
        try {
            await queueInsightDraft(slot);
            router.visit(applicationUrl(insightReviewListPath), { onFinish: () => setBusy(false) });
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Could not queue the draft.');
            setBusy(false);
        }
    }
    return <>
        <section className="pm-insights-card"><h2>Generation method</h2><div className="pm-insights-modegrid" role="group" aria-label="Creation method">{modes.map(value => <button key={value} type="button" className={mode === value ? 'is-active' : ''} aria-pressed={mode === value} onClick={() => { setMode(value); setError(''); }}>{value}</button>)}</div></section>
        <section className="pm-insights-card"><h2>{mode}</h2><div className="pm-insights-field-grid">
            <label className="pm-insights-config-field">Topic<select value={topic} onChange={event => setTopic(event.target.value)}><option>Auto</option>{configuredTopics.map(value => <option key={value}>{value}</option>)}</select><small>Topic assignment is not accepted by the current generation endpoint.</small></label>
            <label className="pm-insights-config-field">Family<select value={family} onChange={event => setFamily(event.target.value)}><option>Auto</option><option>News &amp; trends</option><option>Career &amp; learning</option></select></label>
            <label className="pm-insights-config-field">Article type<select value={articleType} onChange={event => setArticleType(event.target.value)}><option>Auto</option>{configuredArticleType && <option>{configuredArticleType}</option>}</select><small>Article type assignment is not accepted by this endpoint.</small></label>
            <label className="pm-insights-config-field">Access<select value={access} onChange={event => setAccess(event.target.value)}><option>Public</option><option>Premium</option></select></label>
            <label className="pm-insights-config-field">Geography<select value={geography} onChange={event => setGeography(event.target.value)}><option>Bangladesh</option><option>Global</option><option>South Asia</option></select></label>
            {mode === 'Automatic discovery now' && <label className="pm-insights-config-field">Quantity<input type="number" min={1} max={10} value={quantity} onChange={event => setQuantity(Number(event.target.value))}/></label>}
            {mode === 'From URL' && <label className="pm-insights-config-field pm-insights-field-full">Original HTTPS source URL(s)<textarea value={sourceUrls} onChange={event => setSourceUrls(event.target.value)} placeholder="https://..."/></label>}
            {mode === 'From documents' && <div className="pm-insights-config-field pm-insights-field-full"><label htmlFor="insights-documents">Research documents</label><input id="insights-documents" type="file" accept=".pdf,.docx,.txt" multiple/><small>PDF, DOCX or TXT · Up to 10 MB each</small><label className="pm-insights-choice"><input type="checkbox" checked={rights} onChange={event => setRights(event.target.checked)}/>I have permission to use this material</label></div>}
            {mode === 'Manual writing' && <><label className="pm-insights-config-field pm-insights-field-full">Headline<input value={headline} onChange={event => setHeadline(event.target.value)}/></label><label className="pm-insights-config-field pm-insights-field-full">Summary<textarea value={summary} onChange={event => setSummary(event.target.value)}/></label><label className="pm-insights-config-field pm-insights-field-full">Body<textarea value={body} onChange={event => setBody(event.target.value)}/></label></>}
            <label className="pm-insights-config-field pm-insights-field-full">{mode === 'From instructions' ? 'Editorial instructions' : 'Editorial brief / angle (optional)'}<textarea value={brief} onChange={event => setBrief(event.target.value)}/></label>
        </div><div className="pm-insights-callout" role="status">{mode === 'Manual writing' ? 'Manual articles can be created in the existing article editor. Entries in this prototype form are not transferred to that workflow.' : supported ? researchConfigured ? 'Automatic discovery uses the saved server configuration and creates a private editorial draft.' : 'Research is not configured; the server will report whether generation is available.' : reason}</div>
            {mode === 'Manual writing' ? <Link className="pm-admin-button pm-admin-button-primary" href={applicationUrl('/admin/insight-reports/create')}>Open manual article editor</Link> : <button type="button" className="pm-admin-button pm-admin-button-primary" onClick={() => void start()} disabled={!supported || busy}>{busy ? 'Queuing…' : 'Start generation'}</button>}
            {error && <p className="pm-admin-error" role="alert">{error}</p>}
        </section>
    </>;
}

export default function CareerTrendReports(props: Props) {
    const reviewing = props.reviewing;
    return <AdminLayout title="Insights" active="/admin/ai/insights" selectedTrendSection={reviewing ? 'review' : 'create'} insightsMode>
        <InsightsShell active={reviewing ? 'review' : 'create'} title={reviewing ? 'Review queue' : 'Create insight'} subtitle={reviewing ? 'Review generated drafts and approved publication work.' : 'Choose the assignment method. All generated content stays private until reviewed.'}>
            {reviewing ? props.reviewId ? <TrendDraftWorkspace key={`${props.list ?? 'drafts'}:${props.reviewId}`} {...props} initialView={props.list}/> : <InsightsReviewQueue/> : <Creation researchConfigured={props.researchConfigured} configuredTopics={props.configuredTopics} configuredArticleType={props.configuredArticleType}/>}
        </InsightsShell>
    </AdminLayout>;
}
