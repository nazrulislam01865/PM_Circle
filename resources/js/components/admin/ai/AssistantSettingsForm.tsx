import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Button, Panel, Notice } from './WorkspaceShared';
import { ReviewConnectionTest, type Diagnostic } from './ReviewConnectionTest';
import { ConnectionNotice, ConnectionStatus, type ConnectionDisplay } from './ConnectionControls';
import type { AssistantCredentialOption } from './assistant-credential-options';

type Option = { value: string; label: string };
type Operation = { connection?: ConnectionDisplay; code: string; model: string | null; primary_credential_id: number | null; configured_enabled?: boolean; enabled: boolean; output_token_limit?: number | null; credit_tariff?: number | null; };
type Draft = { model: string | null; credential: number | null; enabled: boolean; outputLimit: string };
export type AssistantChange = { code: string; expected_model: string | null; expected_credential_id: number | null; expected_enabled: boolean; primary_model?: string; primary_credential_id?: number | null; enabled?: boolean; expected_output_token_limit?: number; output_token_limit?: number };
const labels: Record<string, { title: string; description: string }> = {
    resume_analyze: { title: 'Resume analysis', description: 'Review resume quality and suggest improvements.' },
    resume_rewrite: { title: 'Writing suggestions', description: 'Improve profile and resume content.' },
    resume_extract: { title: 'Resume extraction', description: 'Extract information from uploaded resumes with user consent.' },
    interview_answer_review: { title: 'Answer review', description: 'Evaluate answers with AI and provide context-specific scores and suggestions.' },
};
const initialDraft = (operations: Operation[]): Record<string, Draft> => Object.fromEntries(operations.map(op => [op.code, {model: op.model, credential: op.primary_credential_id, enabled: op.configured_enabled ?? op.enabled, outputLimit: String(op.output_token_limit ?? '')}]));
const defaultKey = '__default';
const mixed = '__mixed';

/** Basic module setup. Existing per-operation overrides are preserved until explicitly changed. */
export function AssistantSettingsForm({ operations, modelChoices, keyChoices, keyName, onVerifyKey, onRefreshKeys, busy, gatewayEnabled, onSave, onAdvanced, advancedChildren, extractionKeyAction, centralControls = false }: {
    operations: Operation[]; modelChoices: (op: Operation) => Option[]; keyChoices: (op: Operation, model?: string | null) => AssistantCredentialOption[];
    onVerifyKey: (code: string, id: number, model: string) => Promise<{code: string; message: string}>;
    onRefreshKeys: () => void;
    keyName: (op: Operation) => string | undefined; busy: boolean; gatewayEnabled?: boolean;
    onSave: (changes: AssistantChange[]) => void; onAdvanced: (code: string) => void; advancedChildren: ReactNode; extractionKeyAction?: ReactNode; centralControls?: boolean;
}) {
    const [verification, setVerification] = useState<Record<string, {key: string; ok: boolean; message: string}>>({});
    const [draft, setDraft] = useState(() => initialDraft(operations));
    const baseline = initialDraft(operations);
    const [testCode, setTestCode] = useState(operations.find(op => op.code !== 'resume_extract')?.code ?? '');
    const changes: AssistantChange[] = operations.flatMap(op => {
        const next = draft[op.code], original = baseline[op.code];
        if (!next || !original) return [];
        const values = { ...(op.code === 'resume_extract' && next.outputLimit !== original.outputLimit ? {expected_output_token_limit: Number(original.outputLimit), output_token_limit: Number(next.outputLimit)} : {}), ...(next.model !== original.model && next.model ? {primary_model: next.model} : {}), ...(next.credential !== original.credential ? {primary_credential_id: next.credential} : {}), ...(next.enabled !== original.enabled ? {enabled: next.enabled} : {}) };
        return Object.keys(values).length ? [{code: op.code, expected_model: original.model, expected_credential_id: original.credential, expected_enabled: original.enabled, ...values}] : [];
    });
    const dirty = changes.length > 0;
    const setGroup = (group: Operation[], values: Partial<Draft>) => setDraft(previous => ({...previous, ...Object.fromEntries(group.map(op => [op.code, {...previous[op.code], ...values}]))}));
    const shared = operations.filter(op => op.code !== 'resume_extract');
    const extraction = operations.find(op => op.code === 'resume_extract');
    const selectedTest = operations.find(op => op.code === testCode && op.code !== 'resume_extract');
    const enabledCount = operations.filter(op => draft[op.code]?.enabled).length;
    const [diagnostics, setDiagnostics] = useState<Record<string, (Diagnostic & { checked_at: string | null }) | null>>({});
    const recordDiagnostic = (code: string, result: Diagnostic | null) => setDiagnostics(previous => ({...previous,[code]:result ? {...result, checked_at:result.pending ? null : new Date().toISOString()} : null}));
    function savedStatus(op?: Operation): ConnectionDisplay {
        if (!op) return {connected:false, model:null, checked_at:null, code:'PROVIDER_NOT_CONFIGURED', message:'No saved AI operation is configured.'};
        const saved = op.connection ?? {connected:false, model:op.model, checked_at:null, code:'STATUS_UNAVAILABLE', message:'Saved connection status is unavailable.'};
        if (!op.enabled || gatewayEnabled === false) return {...saved, connected:false, pending:false, code:'FEATURE_DISABLED', message:'The saved AI operation is disabled.'};
        const diagnostic = diagnostics[op.code];
        return diagnostic ? {...saved, ...diagnostic, credential_health_code:null, credential_checked_at:null} : saved;
    }
    const sharedStatus = savedStatus(selectedTest ?? shared[0]);
    const extractionStatus = savedStatus(extraction);

    const invalidChanged = operations.some(op => {
        const next = draft[op.code], original = baseline[op.code];
        if (!next || !original) return true;
        if (op.code === 'resume_extract' && next.outputLimit !== original.outputLimit && (!Number.isInteger(Number(next.outputLimit)) || Number(next.outputLimit) < 2000 || Number(next.outputLimit) > 10000)) return true;
        const connectionChanged = next.model !== original.model || next.credential !== original.credential;
        if (!connectionChanged && !(next.enabled && !original.enabled)) return false;
        const result = verification[op.code === 'resume_extract' ? 'assistant-extraction' : 'assistant-shared'];
        const selectedTestFailed = result?.key === `${next.credential}:${next.model}` && !result.ok;
        return !modelChoices(op).some(option => option.value === next.model) || (next.credential !== null && (selectedTestFailed || !keyChoices(op, next.model).some(option => option.value === String(next.credential) && option.verified)));
    });
    function connection(group: Operation[], id: string) {
        if (!group.length) return null;
        const first = draft[group[0].code];
        const sameModel = group.every(op => draft[op.code].model === first.model);
        const sameCredential = group.every(op => draft[op.code].credential === first.credential);
        const modelOptions = modelChoices(group[0]).filter(option => group.every(op => modelChoices(op).some(choice => choice.value === option.value)));
        const choicesByOperation = group.map(op => keyChoices(op, sameModel ? first.model : undefined));
        const credentials = choicesByOperation[0].map(option => {
            const matches = choicesByOperation.map(choices => choices.find(choice => choice.value === option.value));
            if (matches.every(choice => choice && !choice.disabled)) return option;
            const issue = matches.find(choice => choice?.disabled)?.issue ?? 'Not compatible with every selected operation';
            return {...option, verified:false, disabled:true, issue, label:option.disabled ? option.label : `${option.label} · ${issue}`};
        }).sort((a,b) => Number(!!a.disabled) - Number(!!b.disabled));
        const savedNames = [...new Set(group.map(op => keyName(op)).filter(Boolean))];
        const noActiveKey = group.some(op => draft[op.code].credential === null && op.primary_credential_id === null && !keyName(op));
        const modelValue = sameModel ? first.model ?? '' : mixed;
        const credentialValue = sameCredential ? String(first.credential ?? defaultKey) : mixed;
        const modelUnavailable = sameModel && !!first.model && !modelOptions.some(option => option.value === first.model);
        const credentialUnavailable = sameCredential && first.credential !== null && !credentials.some(option => option.value === String(first.credential));
        const selectedKey = sameCredential && first.credential !== null ? credentials.find(option => option.value === String(first.credential) && !option.disabled) : undefined;
        const testIdentity = `${credentialValue}:${modelValue}`;
        const testResult = verification[id]?.key === testIdentity ? verification[id] : undefined;
        const verify = async () => {
            if (busy || !sameModel || !first.model || !selectedKey || first.credential === null || modelUnavailable) return;
            setVerification(previous => ({...previous,[id]:{key:testIdentity,ok:false,message:'Testing selected key and model…'}}));
            try {
                // The shared analysis/writing group uses the same text capability probe.
                const target = group.find(op => op.code === testCode) ?? group[0];
                const result = await onVerifyKey(target.code,first.credential,first.model);
                setVerification(previous => ({...previous,[id]:{key:testIdentity,ok:result.code === 'OPERATION_VERIFIED',message:result.message}}));
            } catch (error) {
                setVerification(previous => ({...previous,[id]:{key:testIdentity,ok:false,message:error instanceof Error ? error.message : 'Credential verification failed.'}}));
            }
        };

        return <>
            <div className="pm-admin-field-grid pm-ai-assistant-connection">
                <AdminChoice id={`${id}-model`} label="AI model" value={modelValue} disabled={busy} placeholder="Choose an approved model" options={[
                    ...(!sameModel ? [{value:mixed,label:'Different saved models (keep existing)'}] : []),
                    ...(modelUnavailable ? [{value:modelValue,label:`${first.model} (not available)`}] : []), ...modelOptions,
                ]} onChange={value => {if(value !== mixed && modelOptions.some(option => option.value === value)) setGroup(group,{model:value});}}/>
                <AdminChoice id={`${id}-key`} label="API connection" value={credentialValue} disabled={busy} options={[
                    ...(!sameCredential ? [{value:mixed,label:'Different saved connections (keep existing)'}] : []),
                    {value:defaultKey,label:savedNames.length === 1 && group.every(op => op.primary_credential_id === null && draft[op.code].model === op.model) ? `Active service key (${savedNames[0]})` : 'Use active service key'},
                    ...(credentialUnavailable ? [{value:credentialValue,label:`${savedNames[0] ?? 'Saved key'} (not compatible)`,disabled:true}] : []), ...credentials,
                ]} onChange={value => {if(value !== mixed && (value === defaultKey || credentials.some(option => option.value === value && !option.disabled))) setGroup(group,{credential:value === defaultKey ? null : Number(value)});}}/>
            </div>
            <div className="pm-ai-assistant-actions"><small className="pm-admin-hint">{credentials.filter(option => !option.disabled).length} compatible saved keys · {credentials.filter(option => option.disabled).length} unavailable. Previous failed tests do not hide saved keys.</small><Button disabled={busy} onClick={onRefreshKeys}>Refresh saved keys</Button></div>
            {selectedKey && <div className="pm-ai-assistant-actions">
                <span className="pm-admin-hint">{selectedKey.verified ? 'Saved key has a successful diagnostic. Test the selected model to confirm access.' : 'This key is saved but needs verification before assigning it.'}</span>
                <Button disabled={busy || !sameModel || modelUnavailable || !first.model || gatewayEnabled === false} onClick={()=>void verify()}>Test selected key &amp; model</Button>
            </div>}
            {testResult && <p role={testResult.ok || busy ? 'status' : 'alert'} className={testResult.ok || busy ? 'pm-admin-hint' : 'pm-admin-error'}>{testResult.message}</p>}
            {(!sameModel || !sameCredential) && <p className="pm-admin-hint">Different settings are already saved for these features. Selecting a model or connection here applies that selection to both. Otherwise, existing assignments are kept.</p>}
            {sameModel && first.model && !modelUnavailable && !credentials.some(option => !option.disabled) && <p className="pm-admin-hint">No enabled saved keys match this model and operation. <Link href={applicationUrl("/admin/ai/workspace/keys")}>Manage API keys</Link>.</p>}
            {noActiveKey && group.every(op => draft[op.code].model === op.model) && <p className="pm-admin-hint">No active service key is configured. <Link href={applicationUrl("/admin/ai/workspace/keys")}>Add and test a key</Link> before using this feature.</p>}
            {(modelUnavailable || credentialUnavailable || !modelOptions.length) && <p className="pm-admin-hint">An existing selection is unavailable or has no approved price. Choose an approved model and compatible key. Verify the selected key here before saving if a test is required. <Link href={applicationUrl("/admin/ai/workspace/models")}>Models &amp; prices</Link></p>}
        </>;
    }
    function submit(event: FormEvent) { event.preventDefault(); if (!busy && dirty && !invalidChanged) onSave(changes); }
    // Resume settings keep the private extraction connection explicit, with its test
    // alongside the saved settings. Interview uses one compact configuration card.
    if (extraction) return <>
        {gatewayEnabled === false && <Notice>AI is turned off on the server.</Notice>}
        <form onSubmit={submit} className="pm-ai-assistant-form pm-ai-resume-settings">
            <Panel title="Resume analysis & writing" action={<ConnectionStatus connection={sharedStatus}/>} >
                <ConnectionNotice connection={sharedStatus} label={selectedTest ? labels[selectedTest.code]?.title : undefined}/>
                {connection(shared,'assistant-shared')}
                {shared.map(op => <label className="pm-admin-check-row pm-ai-assistant-operation" key={op.code}><span>{labels[op.code]?.title ?? op.code}</span><input type="checkbox" checked={draft[op.code]?.enabled ?? false} disabled={busy} onChange={event => setGroup([op],{enabled:event.target.checked})}/></label>)}
                <div className="pm-ai-resume-test-row"><AdminChoice id="assistant-test-feature" label="Feature to test" value={testCode} options={shared.map(op => ({value:op.code,label:labels[op.code]?.title ?? op.code}))} disabled={busy || dirty} onChange={value=>{if(diagnostics[testCode]?.pending) recordDiagnostic(testCode,null);setTestCode(value);}}/>{selectedTest && <ReviewConnectionTest key={`${selectedTest.code}-${selectedTest.model}-${selectedTest.primary_credential_id}`} code={selectedTest.code} onDiagnostic={result=>recordDiagnostic(selectedTest.code,result)} enabled={gatewayEnabled !== false && selectedTest.enabled && !busy && !dirty} compact/>}</div>
            </Panel>
            <Panel title="Resume extraction" description="Configure the connection used for AI-powered résumé imports." action={<ConnectionStatus connection={extractionStatus}/>}>
                <ConnectionNotice connection={extractionStatus}/>
                <label className="pm-admin-check-row pm-ai-assistant-operation"><span>Enable AI extraction</span><input type="checkbox" checked={draft[extraction.code].enabled} disabled={busy} onChange={event=>setGroup([extraction],{enabled:event.target.checked})}/></label>
                {connection([extraction],'assistant-extraction')}
                <div className="pm-admin-field-grid"><label className="pm-admin-field"><span>Maximum output tokens</span><input type="number" min={2000} max={10000} required disabled={busy} value={draft[extraction.code].outputLimit} onChange={event=>setGroup([extraction],{outputLimit:event.target.value})}/></label><div className="pm-admin-field"><span>Shared AI credits</span><strong>{extraction.credit_tariff ?? 'Not configured'} credits / 1,000 tokens</strong><Link href={applicationUrl("/admin/ai/usage-management#feature-limits")}>Manage AI credits</Link></div></div>
                <div className="pm-ai-assistant-actions"><ReviewConnectionTest key={`${extraction.code}-${extraction.model}-${extraction.primary_credential_id}-${extraction.output_token_limit}`} code={extraction.code} onDiagnostic={result=>recordDiagnostic(extraction.code,result)} enabled={gatewayEnabled !== false && extraction.enabled && !busy && !dirty} label="Test saved connection" compact/><div className="pm-admin-editor-actions">{!dirty&&extractionKeyAction}<Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/keys?slot=resume_extract_api_key")}>Manage API keys</Link><Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/models")}>Models &amp; prices</Link></div></div>
                {dirty && <p className="pm-admin-hint">Save changes before testing the connection.</p>}
            </Panel>
            {invalidChanged && <p role="alert" className="pm-admin-error">Choose an approved model and compatible API key. Verify any key marked Test required before saving.</p>}
            <div className="pm-ai-assistant-actions"><Link href={applicationUrl("/admin/ai/workspace/features")}>Feature instructions &amp; routing</Link><div className="pm-admin-editor-actions"><Button disabled={busy || !dirty} onClick={()=>setDraft(initialDraft(operations))}>Cancel</Button><Button primary type="submit" disabled={busy || !dirty || invalidChanged}>{busy?'Saving…':'Save settings'}</Button></div></div>
        </form>
    </>;
    const interviewActions = <div className={`pm-ai-assistant-actions${centralControls ? ' pm-interview-sticky-actions' : ''}`}><Link href={applicationUrl("/admin/ai/workspace/keys")}>Manage API keys</Link><div className="pm-admin-editor-actions"><Button disabled={busy || !dirty} onClick={() => setDraft(initialDraft(operations))}>Cancel</Button><Button primary type="submit" disabled={busy || !dirty || invalidChanged}>{busy ? 'Saving…' : 'Save settings'}</Button></div></div>;
    return <div className="pm-ai-interview-settings">
        {gatewayEnabled === false && <Notice>AI is turned off on the server. Settings can still be saved.</Notice>}
        {!operations.length && <Notice>Interview AI configuration is missing. Initialize the existing AI feature catalog before editing.</Notice>}
        <form onSubmit={submit} className="pm-ai-assistant-form">
            <Panel title="AI connection & settings" action={<ConnectionStatus connection={sharedStatus}/>} >
                <ConnectionNotice connection={sharedStatus}/>
                {connection(shared,'assistant-shared')}
                {operations.length > 1 && <div className="pm-ai-workspace-between pm-ai-assistant-section-head"><strong>Available features</strong><div className="pm-admin-editor-actions"><Button disabled={busy || enabledCount === operations.length} onClick={() => setGroup(operations,{enabled:true})}>Enable all</Button><Button disabled={busy || enabledCount === 0} onClick={() => setGroup(operations,{enabled:false})}>Disable all</Button></div></div>}
                {operations.map(op => <label className="pm-admin-check-row pm-ai-assistant-operation pm-ai-interview-enable" key={op.code}><input type="checkbox" checked={draft[op.code]?.enabled ?? false} disabled={busy} onChange={event => setGroup([op],{enabled:event.target.checked})}/><span><strong>{op.code === 'interview_answer_review' ? 'Enable AI answer review' : labels[op.code]?.title ?? op.code}</strong><small className="pm-ai-admin-muted">{labels[op.code]?.description}</small></span></label>)}
                {selectedTest && <div className="pm-ai-interview-test">
                    {shared.length > 1 && <AdminChoice id="assistant-test-feature" label="Feature to test" value={testCode} options={shared.map(op => ({value:op.code,label:labels[op.code]?.title ?? op.code}))} disabled={busy || dirty} onChange={value=>{if(diagnostics[testCode]?.pending) recordDiagnostic(testCode,null);setTestCode(value);}}/>}
                    <ReviewConnectionTest key={`${selectedTest.code}-${selectedTest.model}-${selectedTest.primary_credential_id}-${selectedTest.output_token_limit}-${selectedTest.enabled}`} code={selectedTest.code} onDiagnostic={result=>recordDiagnostic(selectedTest.code,result)} enabled={gatewayEnabled !== false && selectedTest.enabled && !busy && !dirty} label="Test connection" compact/>
                    <p className="pm-admin-hint">{dirty ? 'Save changes before testing the connection.' : gatewayEnabled === false ? 'Enable the AI gateway to test.' : !selectedTest.enabled ? 'Enable answer review and save to test.' : 'Tests the saved connection using a small amount of the AI budget.'}</p>
                </div>}
                {invalidChanged && <p role="alert" className="pm-admin-error">Choose an approved model and compatible connection. Verify any key marked Test required before saving. To turn a feature off, leave its connection unchanged.</p>}
                {!centralControls && interviewActions}
            </Panel>
            {centralControls && interviewActions}
        </form>
        {centralControls ? <Panel title="Central AI controls"><div className="pm-ai-assistant-actions"><Link href={applicationUrl('/admin/ai/usage-management')}>Usage limits &amp; credits</Link><Link href={applicationUrl('/admin/ai/workspace/interview-assistant')}>Routing &amp; review instructions</Link></div><p className="pm-admin-hint">Advanced settings are managed centrally.</p></Panel> : <><details className="pm-admin-panel pm-ai-management-details"><summary>Advanced settings</summary><div className="pm-ai-management-detail-body">
            {dirty && <p className="pm-admin-hint">Save or cancel changes before editing advanced settings.</p>}
            {operations.map(op => <div className="pm-ai-workspace-between pm-ai-assistant-advanced-row" key={op.code}><span><strong>Model &amp; routing options</strong><small className="pm-ai-admin-muted">Output limits and backup connection</small></span><Button disabled={busy || dirty} onClick={() => onAdvanced(op.code)}>Configure</Button></div>)}
            <Link href={applicationUrl("/admin/ai/usage-management")}>Manage AI usage and credits</Link>
        </div></details>
        <fieldset disabled={busy || dirty} className="pm-ai-assistant-prompts">{advancedChildren}</fieldset></>}
    </div>;
}
