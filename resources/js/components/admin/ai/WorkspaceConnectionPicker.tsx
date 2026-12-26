import { applicationUrl } from '@/lib/application-url';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { retryAfterSeconds } from './diagnostic-retry';
import { useDiagnosticTest } from './useDiagnosticTest';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Link } from '@inertiajs/react';
import { type ConnectionDisplay, ConnectionStatus } from './ConnectionControls';

type Operation = { value: string; label: string };
type Credential = { id: string; name: string; provider: string; provider_id: string; suffix: string | null; health_code: string | null; eligible: boolean; routing_target: string; shared: boolean; selection_issue?: string | null; verified_model?: string | null; verified_models?: string[] };
type ProviderOption = Operation & {adapter: string; disabled?: boolean; models: string[]; unpriced_models: string[]; default_name: string | null};
type Options = { feature: string; model: string | null; models: string[]; unpriced_models?: string[]; slot: string; selected: string; default_name: string | null; default_provider_id?: string | null; credential_name: string | null; credentials: Credential[]; providers: ProviderOption[]; current_adapter: string; paired?: { selected: string; model: string | null; divergent: boolean }; connection?: (ConnectionDisplay & { configured: boolean; request_id?: string }) | null };
const base = '/admin/ai/workspace';
const headers = () => ({ Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '', 'X-Requested-With': 'XMLHttpRequest' });

async function json(response: Response) {
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
        if (response.status === 429) throw new Error(`Too many requests. Retry in ${retryAfterSeconds(response.headers.get('Retry-After'))} seconds.`);
        const details = Object.values(result.errors ?? {}).flat().join(' · ');
        throw new Error(response.status >= 500 ? 'Request failed. Check the application logs.' : details || result.message || `Request failed (${response.status}).`);
    }
    return result;
}

/** A shortcut to the workspace's existing route writer; no secret inputs or separate settings. */
export function WorkspaceConnectionPicker({ operations, portalContainer, disabled, onSaved, onBusy, onHealthChanged, onOperationState, inline = false, operationTestAction, idPrefix = "connection", refreshHealth = true }: {
    idPrefix?: string; inline?: boolean; refreshHealth?: boolean; operationTestAction?: ReactNode; operations: Operation[]; portalContainer: HTMLElement | null; disabled: boolean;
    onSaved: (feature: string, model: string) => void; onHealthChanged?: () => void; onBusy: (busy: boolean) => void;
    onOperationState?: (operation: string, connection: Options['connection'], canTest: boolean) => void;
}) {
    const [operation, setOperation] = useState(operations[0].value);
    const [data, setData] = useState<Options | null>(null);
    const [selection, setSelection] = useState('default');
    const [model, setModel] = useState('');
    const [provider, setProvider] = useState('');
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const { begin, finish, retrySeconds, rateLimited } = useDiagnosticTest();
    const [loading, setLoading] = useState(true);
    const [refresh, setRefresh] = useState(0);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const refreshAfter = useRef(0);
    useEffect(() => {
        const controller = new AbortController();
        setData(null); setLoading(true); setError('');
        fetch(applicationUrl(`${base}/connection/${operation}`), { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
            .then(json).then((value: Options) => { if (!controller.signal.aborted) { setData(value); setSelection(value.selected); setProvider(value.selected === 'default' ? value.default_provider_id ?? value.providers.find(p => p.adapter === value.current_adapter && !p.disabled)?.value ?? value.providers.find(p => !p.disabled)?.value ?? '' : value.credentials.find(k => k.id === value.selected)?.provider_id ?? value.providers.find(p => p.adapter === value.current_adapter && !p.disabled)?.value ?? value.providers.find(p => !p.disabled)?.value ?? ''); setModel(value.model ?? ''); } })
            .catch(e => { if (!controller.signal.aborted) setError(e.message); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [operation, refresh]);
    const isCourseGeneration = operation === 'course_outline';
    const isCourseInline = inline && (operation === 'lesson_ai_assistant' || isCourseGeneration);
    const selected = data?.credentials.find(k => k.id === selection && !k.selection_issue);
    const changed = !!data && (selection !== data.selected || model !== data.model || (isCourseGeneration && !!data.paired?.divergent));
    const providerOption = data?.providers.find(p => p.value === provider);
    const availableModels = providerOption?.models ?? [];
    const unpricedModels = providerOption?.unpriced_models ?? [];
    // Course text keys are compatible across active profiles using the same adapter.
    // Selecting a key still binds its exact provider profile, never a different key.
    const visibleCredentials = data?.credentials.filter(k => !k.selection_issue && (k.provider_id === provider || (isCourseInline && !!providerOption && data.providers.some(p => p.value === k.provider_id && !p.disabled && p.adapter === providerOption.adapter)))) ?? [];
    const unavailableCredentials = isCourseInline ? (data?.credentials.filter(k => !visibleCredentials.some(visible => visible.id === k.id)) ?? []) : [];
    const showDefault = !!providerOption?.default_name;
    const changeProvider = (value: string) => {
        setProvider(value); setNotice('');
        const next = data?.providers.find(p => p.value === value && !p.disabled);
        setSelection(next?.default_name ? 'default' : data?.credentials.find(k => k.provider_id === value && k.eligible)?.id ?? data?.credentials.find(k => k.provider_id === value && !k.selection_issue)?.id ?? '');
        setModel(previous => next?.models.includes(previous) ? previous : '');
    };
    const locked = disabled || busy || loading;
    const verifiedSelection = (key: Credential | undefined) => !!key && (isCourseGeneration
        ? (key.eligible && (key.verified_model === model || key.verified_models?.includes(model) === true))
        : key.eligible);
    const validSelection = selection === 'default' ? !!providerOption?.default_name : verifiedSelection(selected) && selected?.provider_id === provider;
    const canSave = !!data && changed && validSelection && availableModels.includes(model);
    const canTest = !!data?.connection?.configured && !changed && !loading && !busy;
    useEffect(() => {
        const saved = data?.feature === operation ? data.connection : null;
        onOperationState?.(operation, saved ?? (!loading && error ? {connected:false, configured:false, model:null, checked_at:null, code:'STATUS_UNAVAILABLE', message:error} : null), !!saved && canTest);
    }, [operation, data, canTest, loading, error, onOperationState]);
    // Refresh saved health (read only) while this inline workspace is visible and idle.
    // Never overwrite unsaved selections or interfere with an in-flight diagnostic.
    useEffect(() => {
        if (!refreshHealth || !inline || !data || changed || locked) return;
        const controller = new AbortController();
        let reading = false;
        const update = async () => {
            if (document.visibilityState !== 'visible' || reading || Date.now() < refreshAfter.current) return;
            reading = true;
            try {
                const response = await fetch(applicationUrl(`${base}/connection/${operation}`), { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal });
                if (response.status === 429) refreshAfter.current = Date.now() + retryAfterSeconds(response.headers.get('Retry-After')) * 1000;
                const next: Options = await json(response);
                if (controller.signal.aborted) return;
                if (next.selected !== data.selected || next.model !== data.model || next.default_provider_id !== data.default_provider_id) {
                    setRefresh(v => v + 1);
                    return;
                }
                if (JSON.stringify(next) !== JSON.stringify(data)) setData(next);
            } catch (e) {
                if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Unable to refresh connection status.');
            } finally { reading = false; }
        };
        const timer = window.setInterval(update, 30_000);
        return () => { window.clearInterval(timer); controller.abort(); };
    }, [refreshHealth, inline, data, changed, locked, operation]);
    async function save() {
        if (!data || locked || lock.current || !canSave) return;
        lock.current = true; setBusy(true); onBusy(true); setError(''); setNotice('');
        try {
            const result = await json(await fetch(applicationUrl(`${base}/connection/${operation}`), { method: 'PUT', credentials: 'same-origin', headers: headers(), body: JSON.stringify({ credential_id: selection === 'default' ? null : Number(selection), expected: data.selected, primary_model: model, expected_model: data.model, ...(isCourseGeneration && data.paired ? { expected_pair: { selected: data.paired.selected, model: data.paired.model } } : {}) }) }));
            setNotice(result.message); setData(null); setLoading(true); setRefresh(v => v + 1); onSaved(operation, model);
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save connection.'); }
        finally { lock.current = false; setBusy(false); onBusy(false); }
    }
    async function testCredential() {
        if (!data || !selected || !availableModels.includes(model) || locked || lock.current || !begin()) return;
        lock.current = true; setBusy(true); onBusy(true); setError(''); setNotice('');
        try {
            const response = await fetch(applicationUrl(`${base}/credentials/${selected.id}/test`), { method: 'POST', credentials: 'same-origin', headers: headers(), body: JSON.stringify({feature: operation, model}) });
            if (rateLimited(response)) return;
            const result = await json(response);
            if (result.code === 'OPERATION_VERIFIED') setNotice(operation === 'daily_challenge_review' ? 'Credential verified. The full answer-review test is separate.' : result.message); else setError(result.message ?? 'Credential test did not verify the operation.');
            const updated: Options = await json(await fetch(applicationUrl(`${base}/connection/${operation}`), { credentials: 'same-origin', headers: { Accept: 'application/json' } }));
            if (updated.selected !== data.selected || updated.model !== data.model || JSON.stringify(updated.paired) !== JSON.stringify(data.paired)) { setRefresh(v => v + 1); setNotice('The saved route changed. Review the refreshed selection before saving.'); }
            else setData(updated);
            onHealthChanged?.();
        } catch (e) { setError(e instanceof Error ? e.message : 'Credential test failed.'); }
        finally {
            lock.current = false; finish(); setBusy(false); onBusy(false);
        }
    }
    return <section className="pm-ai-connection-picker" aria-label="Operation assignment">
        {operations.length > 1 && <AdminChoice id={`${idPrefix}-operation`} label="AI operation" value={operation} options={operations} portalContainer={portalContainer} disabled={locked} onChange={v => { setNotice(''); setData(null); setLoading(true); setOperation(v); }}/>}
        {loading && <p role="status" className="pm-admin-hint">Loading workspace connections…</p>}
        {data && <>
            <div className={inline ? "pm-admin-field-grid" : "contents"}>{<AdminChoice id={`${idPrefix}-provider`} label="Provider" value={provider} options={data.providers} portalContainer={portalContainer} disabled={locked} onChange={changeProvider}/>}
            <AdminChoice id={`${idPrefix}-model`} label={inline ? "Model" : "AI model"} value={model} options={Array.from(new Set([...availableModels, ...unpricedModels, ...(model ? [model] : [])])).map(value => ({ value, label: availableModels.includes(value) ? value : `${value} · ${unpricedModels.includes(value) ? "Price required" : "Unavailable"}`, disabled: !availableModels.includes(value) }))} portalContainer={portalContainer} disabled={locked} onChange={setModel}/>
            <AdminChoice id={`${idPrefix}-credential`} label={inline ? "API credential" : "Primary API credential"} value={selection} options={[
                ...(showDefault ? [{value: 'default', label: providerOption?.default_name ? `Workspace default — ${providerOption.default_name}` : 'Workspace default — not configured'}] : []),
                ...visibleCredentials.map(k => ({value:k.id,label:`${k.name} · ${k.provider}${k.shared ? ' (shared)' : ''}${isCourseInline && !changed && k.id === data.selected ? ' · Saved' : verifiedSelection(k) ? '' : ' · Test required'}`})),
                ...unavailableCredentials.map(k => ({value:k.id,label:`${k.name} · ${k.provider} · ${k.selection_issue ?? 'Choose matching provider'}`,disabled:true})),
                ...(data.selected !== 'default' && !data.credentials.some(k => k.id === data.selected) ? [{value:data.selected,label:'Saved credential — unavailable'}] : [])
            ]} portalContainer={portalContainer} disabled={locked} onChange={v => {if(v !== 'default' && !visibleCredentials.some(k => k.id === v)) return; setSelection(v); if(isCourseInline && v !== 'default') {const key=data.credentials.find(k=>k.id===v); if(key) setProvider(key.provider_id);} setNotice('');}}/></div>
            {isCourseInline && <div className="pm-ai-assistant-actions"><small className="pm-admin-hint">{visibleCredentials.length} compatible saved keys · {unavailableCredentials.length} unavailable. Previous failed tests do not hide saved keys.</small><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={locked || changed} onClick={() => setRefresh(v => v + 1)}>Refresh saved keys</button></div>}
            {selected && (!inline || changed) && <div className="pm-ai-connection-selection"><strong>{selected.name}{selected.suffix ? ` · ••••${selected.suffix}` : ''}</strong><small className="pm-admin-hint">{selected.routing_target}{selected.shared ? ' · Explicitly shared with this operation' : ''}</small><ConnectionStatus connection={{connected:verifiedSelection(selected), configured:true, model, checked_at:null, code:verifiedSelection(selected)?'OPERATION_VERIFIED':(isCourseGeneration?'NOT_TESTED':selected.health_code??'NOT_TESTED'), message:'Latest credential check', verification:'model'}}/></div>}
            {selected && !verifiedSelection(selected) && (!inline || changed) && !isCourseInline && <p className="pm-admin-hint">Test the selected key with this model before saving.</p>}
            {selection === 'default' && !providerOption?.default_name && <p className="pm-admin-hint">No default credential is configured. Select a saved API key above.</p>}
            {!visibleCredentials.length && <p className="pm-admin-hint">No compatible saved credentials. <Link href={applicationUrl(`${base}/keys?provider=${encodeURIComponent(provider)}`)}>Add an API key in AI Workspace</Link>.</p>}
            {['scenario_generate', 'daily_challenge_review'].includes(operation) && <p className="pm-admin-hint">Select a model, save and test. <Link href={applicationUrl(`${base}/models`)}>Manage models &amp; prices</Link>.</p>}
            {!!unpricedModels.length && <p className="pm-admin-hint">Models marked Price required need a published price in <Link href={applicationUrl(`${base}/models`)}>Models &amp; prices</Link>.</p>}
            {!availableModels.includes(model) && <p className="pm-admin-error">The model needs approved pricing and configuration in AI Workspace. <Link href={applicationUrl(`${base}/models`)}>Manage models &amp; prices</Link>.</p>}
            {isCourseGeneration && data.paired?.divergent && <p className="pm-admin-warning" role="status">Outline and lesson generation currently use different saved connections. Verify your selection and save to synchronize both.</p>}
            {isCourseInline && <p className="pm-admin-hint pm-course-ai-connection-help">{changed ? selected && !verifiedSelection(selected) ? 'Verify the selected API key before saving your connection.' : 'Save connection changes before running a connection test.' : selected && !verifiedSelection(selected) ? 'Saved connection. A fresh key check is required only to change its assignment; it does not expire the saved route.' : 'Test the saved connection when needed.'}</p>}
            <div className="pm-career-settings-dialog-actions pm-ai-connection-actions">
                {selected && (!verifiedSelection(selected) || (isCourseInline && changed)) && <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={locked || retrySeconds > 0 || !availableModels.includes(model)} onClick={testCredential}>{retrySeconds > 0 ? `Retry in ${retrySeconds}s` : isCourseInline ? 'Verify API key' : 'Test credential'}</button>}
                {inline && operationTestAction}
                <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={locked || !canSave} onClick={save}>{busy ? 'Working…' : 'Save connection'}</button>
            </div>
            {changed && !isCourseInline && <small className="pm-admin-hint">Save your selection before testing the operation.</small>}
        </>}
        {error && <div className="pm-ai-connection-error"><p role="alert" className="pm-admin-error">{error}</p><button type="button" className="pm-admin-button" disabled={busy || disabled} onClick={() => setRefresh(v => v + 1)}>Refresh options</button></div>}
        {notice && <p role="status" className="pm-admin-hint">{notice}</p>}
    </section>;
}
