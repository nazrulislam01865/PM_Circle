import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { WorkspaceConnectionPicker } from './WorkspaceConnectionPicker';
import { X, CheckCircle2, Circle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ConnectionDialogContent, ConnectionNotice, ConnectionStatus, IntegrationCard, type ConnectionDisplay } from './ConnectionControls';
import { useDiagnosticTest } from './useDiagnosticTest';
import { AdminChoice } from '@/components/admin/AdminChoice';
import '../../../../css/pm-feature-settings.css';

export type Connection = ConnectionDisplay & { configured: boolean; request_id?: string; code?: string | null; };
export const choices = (values: (string | number)[], label: (v: string | number) => string = String) => values.map(v => ({ value: String(v), label: label(v) }));
export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
    return <section className="pm-admin-panel pm-career-settings-panel"><div className="pm-feature-panel-heading"><h2>{title}</h2>{action}</div>{children}</section>;
}
/** Optional settings stay in the original form and open automatically on validation errors. */
export function SettingsDisclosure({ title, children, hasError = false }: { title: string; children: ReactNode; hasError?: boolean }) {
    const ref = useRef<HTMLDetailsElement>(null);
    useEffect(() => { if (hasError && ref.current) ref.current.open = true; }, [hasError]);
    return <details ref={ref} className="pm-admin-panel pm-feature-disclosure" onInvalidCapture={() => { if (ref.current) ref.current.open = true; }}><summary>{title}</summary><div className="pm-feature-disclosure-body">{children}</div></details>;
}
export function CheckField({ checked, onChange, children }: { checked: boolean; onChange?: (v: boolean) => void; children: ReactNode }) {
    return <label className="pm-admin-check-row pm-career-settings-check"><input type="checkbox" checked={checked} disabled={!onChange} onChange={e => onChange?.(e.target.checked)}/><span>{children}</span></label>;
}
export function FixedChoice({ label, value, id }: { label: string; value: string; id: string }) {
    return <AdminChoice id={id} label={label} value={value} options={choices([value])} onChange={() => {}} disabled/>;
}
export function Field({ label, id, children, error }: { label: string; id: string; children: ReactNode; error?: string }) {
    return <div className="pm-admin-field"><label htmlFor={id}>{label}</label>{children}{error && <small className="pm-admin-error" role="alert">{error}</small>}</div>;
}
export function Preview({ children }: { children: ReactNode }) { return <div className="pm-career-settings-preview">{children}</div>; }
export function PreviewRow({ icon, label, value }: { icon: ReactNode; label: string; value?: ReactNode }) { return <div>{icon}<span>{label}</span>{value !== undefined && <span>{value}</span>}</div>; }
export function Readiness({ ready, label }: { ready: boolean; label: string }) { return <PreviewRow icon={ready ? <CheckCircle2/> : <Circle/>} label={label} value={<span className={ready ? 'pm-feature-ready' : undefined}>{ready ? 'Ready' : 'Not configured'}</span>}/>; }
export function Actions({ children, form, processing, disabled }: { children?: ReactNode; form: string; processing: boolean; disabled?: boolean }) {
    return <div className="pm-career-settings-actions">{children}<button type="submit" form={form} className="pm-admin-button pm-admin-button-primary" disabled={processing || disabled}>{processing ? 'Saving…' : 'Save settings'}</button></div>;
}
export function Notices({ saved, errors }: { saved: boolean; errors: object }) {
    return <>{saved && <p role="status" className="pm-admin-notice pm-admin-notice-success">Settings saved successfully.</p>}{Object.keys(errors).length > 0 && <div role="alert" className="pm-admin-notice pm-admin-notice-error">{Object.values(errors).join(' · ')}</div>}</>;
}
export function ConnectionPanel({ feature, connection, detail, dialogRef: externalRef, onRouteSaved, compact = false, compactLabel = 'Test connection', inline = false, dailyOperation, trendProvider = 'openai', children, allowTest = true, refreshHealth = true, panelTitle }: { panelTitle?: string; allowTest?: boolean; refreshHealth?: boolean; trendProvider?: string; dailyOperation?: 'scenario_generate' | 'daily_challenge_review'; feature: 'daily-challenge' | 'pmp' | 'lesson_ai_assistant' | 'career-trends'; connection: Connection; detail?: string; dialogRef?: RefObject<HTMLDialogElement | null>; onRouteSaved?: (feature: string, model: string) => void; compact?: boolean; compactLabel?: string; inline?: boolean; children?: ReactNode }) {
    const [open, setOpen] = useState(false);
    const [routingBusy, setRoutingBusy] = useState(false);
    const operations = feature === 'daily-challenge' ? [{ value: 'scenario_generate', label: 'Daily Challenge generation' }, { value: 'daily_challenge_review', label: 'Daily Challenge review' }].filter(item => !dailyOperation || item.value === dailyOperation) : feature === 'career-trends' ? [{ value: 'trend_draft', label: 'Career Trends generation' }] : feature === 'lesson_ai_assistant' ? [{ value: 'lesson_ai_assistant', label: 'Course AI Assistant' }] : [{ value: 'pmp_explain', label: 'Question explanation' }, { value: 'pmp_followup', label: 'Follow-up tutoring' }];
    const [tested, setTested] = useState<Connection | null>(null);
    const [activeOperation, setActiveOperation] = useState(operations[0].value);
    const [operationConnection, setOperationConnection] = useState<Connection | null>(null);
    const [operationReady, setOperationReady] = useState(false);
    const [reviewTested, setReviewTested] = useState<Connection | null>(null);
    const isDaily = feature === 'daily-challenge';
    const review = isDaily && activeOperation === 'daily_challenge_review';
    const followup = feature === 'pmp' && activeOperation === 'pmp_followup';
    const secondary = review || followup;
    const isTrend = feature === 'career-trends';
    const diagnostic = review ? 'daily-challenge-review' : followup ? 'pmp-followup' : feature;
    const diagnosticUrl = isTrend ? '/admin/ai/insights/connection-test' : `/admin/ai/feature-connection/${diagnostic}`;
    const lastOperation = useRef(operations[0].value);
    const onOperationState = useCallback((code: string, saved: Connection | null | undefined, canTest: boolean) => {
        setActiveOperation(code); setOperationConnection(saved ?? null); setOperationReady(canTest);
        if (lastOperation.current !== code) {
            lastOperation.current = code;
            setReviewTested(null); setTested(null);
            return;
        }
        // Busy and polling refreshes must not clear the most recent local result.
        const retain = (previous: Connection | null) => {
            if (!previous || !saved || previous.model !== saved.model || previous.provider !== saved.provider || previous.credential_name !== saved.credential_name) return null;
            if (previous.pending) return previous;
            if (saved.checked_at && previous.checked_at && Date.parse(saved.checked_at) > Date.parse(previous.checked_at)) return null;
            if (saved.checked_at && !previous.checked_at && saved.connected) return null;
            return previous;
        };
        setTested(retain); setReviewTested(retain);
    }, []);
    const { busy, retrySeconds, begin, finish, rateLimited } = useDiagnosticTest();
    const [error, setError] = useState('');
    const localRef = useRef<HTMLDialogElement>(null);
    const abortTest = useRef<AbortController | null>(null);
    useEffect(() => () => abortTest.current?.abort(), []);
    const dialog = externalRef ?? localRef;
    // A new Inertia settings response supersedes local diagnostics for the old saved configuration.
    useEffect(() => { if (!inline) { setTested(null); setError(''); } }, [connection, inline]);
    const status = tested && tested.model === connection.model ? tested : connection;
    const dialogStatus = inline ? (secondary ? reviewTested : tested) ?? operationConnection ?? { ...connection, connected:false, configured:false, credential_name:null, code:'STATUS_LOADING', message:'Loading saved operation connection…' } : secondary ? (reviewTested ?? operationConnection ?? { ...connection, connected:false, configured:false, credential_name:null, code:'STATUS_LOADING', message:'Loading saved operation connection…' }) : (tested ?? operationConnection ?? status);
    async function test() {
        if (!allowTest || routingBusy || !operationReady || !dialogStatus.configured) return;
        if (!begin()) return;
        setError('');
        const controller = new AbortController(); abortTest.current = controller;
        const update = secondary ? setReviewTested : setTested;
        let latest: Connection = dialogStatus;
        let timedOut = false;
        const timer = window.setTimeout(() => { timedOut = true; controller.abort(); }, 180_000);
        const incomplete = (code: string, message: string) => {
            update({ ...latest, connected: false, pending: false, code, message });
        };
        try {
            const response = await fetch(applicationUrl(diagnosticUrl), { method: 'POST', credentials: 'same-origin', signal: controller.signal, ...(isTrend ? { body: JSON.stringify({ provider: dialogStatus.provider ?? trendProvider }) } : {}), headers: { Accept: 'application/json', ...(isTrend ? { 'Content-Type': 'application/json' } : {}), 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '', 'X-Requested-With': 'XMLHttpRequest' } });
            if (rateLimited(response)) { incomplete('TEST_STATUS_UNAVAILABLE', 'Connection test limit reached. Retry after the cooldown.'); return; }
            if (!response.ok) throw new Error(`Unable to check connection (${response.status}).`);
            let result: Connection = await response.json();
            if (isTrend) result = { ...result, configured: !!operationConnection?.configured };
            latest = { ...dialogStatus, ...result }; update(latest);
            while (result.pending && result.request_id && !controller.signal.aborted) {
                await new Promise(resolve => setTimeout(resolve, 3000));
                if (controller.signal.aborted) break;
                const poll = await fetch(applicationUrl(`${diagnosticUrl}/${encodeURIComponent(result.request_id)}`), { credentials: 'same-origin', cache: 'no-store', signal: controller.signal, headers: { Accept: 'application/json' } });
                if (rateLimited(poll)) { incomplete('TEST_STATUS_UNAVAILABLE', 'Status check is rate limited. The existing test may still be running.'); return; }
                if (!poll.ok) throw new Error(`Unable to read test status (${poll.status}).`);
                result = await poll.json();
                if (isTrend) result = { ...result, configured: !!operationConnection?.configured };
                latest = { ...dialogStatus, ...result }; update(latest);
            }
            if (timedOut) incomplete('TEST_WAIT_EXPIRED', 'The browser stopped waiting. Check the AI queue or test again to resume the existing request.');
            else if (!controller.signal.aborted && result.pending) incomplete('TEST_BUSY', 'A diagnostic is already running. Check again when it finishes.');
        } catch (e) {
            if (timedOut) incomplete('TEST_WAIT_EXPIRED', 'The browser stopped waiting. Check the AI queue or test again to resume the existing request.');
            else if (!controller.signal.aborted) {
                const message = e instanceof Error ? e.message : 'Unable to check connection.';
                setError(message); incomplete('TEST_STATUS_UNAVAILABLE', message);
            }
        } finally {
            window.clearTimeout(timer);
            if (timedOut || !controller.signal.aborted) finish();
        }
    }
    const headerStatus: Connection = busy ? { ...dialogStatus, pending: true } : dialogStatus;
    const hint = 'Test runs a small, budgeted generation request using the saved primary model and its existing moderation policy. It does not create a challenge, exam attempt or member credit charge.';
    const manage = () => { setActiveOperation(operations[0].value); setOperationReady(false); setOperationConnection(null); setReviewTested(null); setOpen(true); dialog.current?.showModal(); };
    if (inline) return <Panel title={panelTitle ?? (dailyOperation==='daily_challenge_review'?'Daily Challenge answer review AI':dailyOperation==='scenario_generate'?'Challenge generation AI':isTrend?'Career Trends generation AI':'Provider connection')} action={<ConnectionStatus connection={headerStatus}/>}>
        <div className="pm-dc-form"><ConnectionNotice connection={headerStatus} label={feature === 'pmp' ? operations.find(op => op.value === activeOperation)?.label : undefined}/>
        <WorkspaceConnectionPicker inline refreshHealth={refreshHealth} idPrefix={dailyOperation??(isTrend?"trend-draft":"connection")} operations={operations} onOperationState={onOperationState} portalContainer={null} disabled={busy} onBusy={setRoutingBusy} onHealthChanged={() => { setTested(null); setReviewTested(null); }} onSaved={(code, model) => { setTested(null); setReviewTested(null); setError(''); onRouteSaved?.(code, model); if (isTrend) router.reload({only:['settings','connections','researchConfigured']}); }} operationTestAction={<button type="button" className="pm-admin-button" disabled={!allowTest || busy || routingBusy || retrySeconds > 0 || !operationReady || !dialogStatus.configured} onClick={test}>{busy ? 'Testing…' : retrySeconds > 0 ? `Retry in ${retrySeconds}s` : review ? 'Test answer review' : feature === 'lesson_ai_assistant' ? 'Test saved connection' : 'Test connection'}</button>}/>
        {error && <p className="pm-admin-error" role="alert">{error}</p>}
        {retrySeconds > 0 && <p className="pm-admin-hint" role="status">Connection test limit reached. Retry in {retrySeconds}s.</p>}
        </div>{children}
    </Panel>;
    const contents = <>{compact ? <button type="button" className="pm-admin-button" onClick={manage}>{compactLabel}</button> : <IntegrationCard connection={status} provider={status.provider ?? trendProvider} detail={detail} onManage={manage}/>}
        <dialog ref={dialog} onClose={() => setOpen(false)} className="pm-career-settings-dialog pm-ai-connection-dialog" aria-labelledby={`${feature}-connection-title`}><div className="pm-career-settings-dialog-head"><h2 id={`${feature}-connection-title`}>Manage connection</h2><button type="button" className="pm-admin-button" aria-label="Close dialog" onClick={() => dialog.current?.close()}><X size={18}/></button></div>
            <ConnectionDialogContent id={`${feature}-provider`} provider={dialogStatus.provider ?? trendProvider} options={[]} onChange={() => {}} fixed connection={headerStatus} testDisabled={!allowTest || !operationReady} testLabel={isDaily ? (review ? 'Test answer review' : 'Test generation') : followup ? 'Test follow-up' : 'Test connection'} operationLabel={isDaily ? (review ? 'Answer review' : 'Daily Challenge generation') : feature === 'pmp' ? (followup ? 'Follow-up tutoring' : 'Question explanation') : 'Course AI Assistant'} portalContainer={dialog.current} testing={busy} retrySeconds={retrySeconds} error={error} onTest={test} onClose={() => dialog.current?.close()} routingBusy={routingBusy} hint={`${hint} ${isDaily ? 'Tests the selected saved operation.' : 'Tests the saved primary route.'}`}>{open && <WorkspaceConnectionPicker operations={operations} onOperationState={onOperationState} portalContainer={dialog.current} disabled={busy} onBusy={setRoutingBusy} onHealthChanged={() => { setTested(null); router.reload({only:['connection']}); }} onSaved={(code, model) => { setTested(null); setReviewTested(null); setError(''); onRouteSaved?.(code, model); router.reload({ only: feature === 'daily-challenge' ? ['connection', 'readiness'] : feature === 'pmp' ? ['connection', 'features', 'models'] : ['connection'] }); }}/>}</ConnectionDialogContent>
        </dialog>
    </>;
    return compact ? contents : <Panel title="AI integration">{contents}</Panel>;
}
