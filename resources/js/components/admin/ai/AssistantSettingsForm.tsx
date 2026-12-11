import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Button, Panel, Status, Notice } from './WorkspaceShared';
import { ReviewConnectionTest } from './ReviewConnectionTest';

type Option = { value: string; label: string };
type Operation = { code: string; model: string | null; primary_credential_id: number | null; configured_enabled?: boolean; enabled: boolean; output_token_limit?: number | null; credit_tariff?: number | null; };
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
export function AssistantSettingsForm({ operations, modelChoices, keyChoices, keyName, busy, gatewayEnabled, onSave, onAdvanced, advancedChildren, extractionKeyAction }: {
    operations: Operation[]; modelChoices: (op: Operation) => Option[]; keyChoices: (op: Operation) => Option[];
    keyName: (op: Operation) => string | undefined; busy: boolean; gatewayEnabled?: boolean;
    onSave: (changes: AssistantChange[]) => void; onAdvanced: (code: string) => void; advancedChildren: ReactNode; extractionKeyAction?: ReactNode;
}) {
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
    const invalidChanged = operations.some(op => {
        const next = draft[op.code], original = baseline[op.code];
        if (!next || !original) return true;
        if (op.code === 'resume_extract' && next.outputLimit !== original.outputLimit && (!Number.isInteger(Number(next.outputLimit)) || Number(next.outputLimit) < 2000 || Number(next.outputLimit) > 10000)) return true;
        const connectionChanged = next.model !== original.model || next.credential !== original.credential;
        if (!connectionChanged && !(next.enabled && !original.enabled)) return false;
        return !modelChoices(op).some(option => option.value === next.model) || (next.credential !== null && !keyChoices(op).some(option => option.value === String(next.credential)));
    });
    function connection(group: Operation[], id: string) {
        if (!group.length) return null;
        const first = draft[group[0].code];
        const sameModel = group.every(op => draft[op.code].model === first.model);
        const sameCredential = group.every(op => draft[op.code].credential === first.credential);
        const modelOptions = modelChoices(group[0]).filter(option => group.every(op => modelChoices(op).some(choice => choice.value === option.value)));
        const credentials = keyChoices(group[0]).filter(option => group.every(op => keyChoices(op).some(choice => choice.value === option.value)));
        const savedNames = [...new Set(group.map(op => keyName(op)).filter(Boolean))];
        const noActiveKey = group.some(op => draft[op.code].credential === null && op.primary_credential_id === null && !keyName(op));
        const modelValue = sameModel ? first.model ?? '' : mixed;
        const credentialValue = sameCredential ? String(first.credential ?? defaultKey) : mixed;
        const modelUnavailable = sameModel && !!first.model && !modelOptions.some(option => option.value === first.model);
        const credentialUnavailable = sameCredential && first.credential !== null && !credentials.some(option => option.value === String(first.credential));
        return <>
            <div className="pm-admin-field-grid pm-ai-assistant-connection">
                <AdminChoice id={`${id}-model`} label="AI model" value={modelValue} disabled={busy} placeholder="Choose an approved model" options={[
                    ...(!sameModel ? [{value:mixed,label:'Different saved models (keep existing)'}] : []),
                    ...(modelUnavailable ? [{value:modelValue,label:`${first.model} (not available)`}] : []), ...modelOptions,
                ]} onChange={value => {if(value !== mixed && modelOptions.some(option => option.value === value)) setGroup(group,{model:value});}}/>
                <AdminChoice id={`${id}-key`} label="API connection" value={credentialValue} disabled={busy} options={[
                    ...(!sameCredential ? [{value:mixed,label:'Different saved connections (keep existing)'}] : []),
                    {value:defaultKey,label:savedNames.length === 1 && group.every(op => op.primary_credential_id === null) ? `Active service key (${savedNames[0]})` : 'Use active service key'},
                    ...(credentialUnavailable ? [{value:credentialValue,label:`${savedNames[0] ?? 'Saved key'} (not available)`}] : []), ...credentials,
                ]} onChange={value => {if(value !== mixed && (value === defaultKey || credentials.some(option => option.value === value))) setGroup(group,{credential:value === defaultKey ? null : Number(value)});}}/>
            </div>
            {(!sameModel || !sameCredential) && <p className="pm-admin-hint">Different settings are already saved for these features. Selecting a model or connection here applies that selection to both. Otherwise, existing assignments are kept.</p>}
            {noActiveKey && <p className="pm-admin-hint">No active service key is configured. <Link href={applicationUrl("/admin/ai/workspace/keys")}>Add and test a key</Link> before using this feature.</p>}
            {(modelUnavailable || credentialUnavailable || !modelOptions.length) && <p className="pm-admin-hint">An existing selection is unavailable or has no approved price. Choose an approved model and tested key before enabling or changing this connection. <Link href={applicationUrl("/admin/ai/workspace/models")}>Models &amp; prices</Link></p>}
        </>;
    }
    function submit(event: FormEvent) { event.preventDefault(); if (!busy && dirty && !invalidChanged) onSave(changes); }
    // Resume settings keep the private extraction connection explicit, with its test
    // alongside the saved settings. Interview settings retain the existing layout.
    if (extraction) return <>
        {gatewayEnabled === false && <Notice>AI is turned off on the server.</Notice>}
        <form onSubmit={submit} className="pm-ai-assistant-form pm-ai-resume-settings">
            <Panel title="Resume analysis & writing">
                {connection(shared,'assistant-shared')}
                {shared.map(op => <label className="pm-admin-check-row pm-ai-assistant-operation" key={op.code}><span>{labels[op.code]?.title ?? op.code}</span><input type="checkbox" checked={draft[op.code]?.enabled ?? false} disabled={busy} onChange={event => setGroup([op],{enabled:event.target.checked})}/></label>)}
                <div className="pm-ai-resume-test-row"><AdminChoice id="assistant-test-feature" label="Feature to test" value={testCode} options={shared.map(op => ({value:op.code,label:labels[op.code]?.title ?? op.code}))} disabled={busy || dirty} onChange={setTestCode}/>{selectedTest && <ReviewConnectionTest key={`${selectedTest.code}-${selectedTest.model}-${selectedTest.primary_credential_id}`} code={selectedTest.code} enabled={gatewayEnabled !== false && selectedTest.enabled && !busy && !dirty} compact/>}</div>
            </Panel>
            <Panel title="Resume extraction" description="Configure the connection used for AI-powered résumé imports.">
                <label className="pm-admin-check-row pm-ai-assistant-operation"><span>Enable AI extraction</span><input type="checkbox" checked={draft[extraction.code].enabled} disabled={busy} onChange={event=>setGroup([extraction],{enabled:event.target.checked})}/></label>
                {connection([extraction],'assistant-extraction')}
                <div className="pm-admin-field-grid"><label className="pm-admin-field"><span>Maximum output tokens</span><input type="number" min={2000} max={10000} required disabled={busy} value={draft[extraction.code].outputLimit} onChange={event=>setGroup([extraction],{outputLimit:event.target.value})}/></label><div className="pm-admin-field"><span>Shared AI credits</span><strong>{extraction.credit_tariff ?? 'Not configured'} credits / 1,000 tokens</strong><Link href={applicationUrl("/admin/ai/usage-management#feature-limits")}>Manage AI credits</Link></div></div>
                <div className="pm-ai-assistant-actions"><ReviewConnectionTest key={`${extraction.code}-${extraction.model}-${extraction.primary_credential_id}-${extraction.output_token_limit}`} code={extraction.code} enabled={gatewayEnabled !== false && extraction.enabled && !busy && !dirty} label="Test saved connection" compact/><div className="pm-admin-editor-actions">{!dirty&&extractionKeyAction}<Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/keys?slot=resume_extract_api_key")}>Manage API keys</Link><Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/models")}>Models &amp; prices</Link></div></div>
                {dirty && <p className="pm-admin-hint">Save changes before testing the connection.</p>}
            </Panel>
            {invalidChanged && <p role="alert" className="pm-admin-error">Choose an approved model and tested API key before saving.</p>}
            <div className="pm-ai-assistant-actions"><Link href={applicationUrl("/admin/ai/workspace/features")}>Feature instructions &amp; routing</Link><div className="pm-admin-editor-actions"><Button disabled={busy || !dirty} onClick={()=>setDraft(initialDraft(operations))}>Cancel</Button><Button primary type="submit" disabled={busy || !dirty || invalidChanged}>{busy?'Saving…':'Save settings'}</Button></div></div>
        </form>
    </>;
    return <>
        {gatewayEnabled === false && <Notice>AI is turned off on the server. You can save settings, but AI features will not run until the gateway is enabled.</Notice>}
        <form onSubmit={submit} className="pm-ai-assistant-form">
            <Panel title="Assistant configuration" description="Choose a connection and enable the features you need." action={<Status value={enabledCount === 0 ? 'Disabled' : enabledCount === operations.length ? 'Enabled' : 'Partially enabled'}/> }>
                {connection(shared,'assistant-shared')}
                <div className="pm-ai-workspace-between pm-ai-assistant-section-head"><strong>Available features</strong>{operations.length > 1 && <div className="pm-admin-editor-actions"><Button disabled={busy || enabledCount === operations.length} onClick={() => setGroup(operations,{enabled:true})}>Enable all</Button><Button disabled={busy || enabledCount === 0} onClick={() => setGroup(operations,{enabled:false})}>Disable all</Button></div>}</div>
                {operations.map(op => <label className="pm-admin-check-row pm-ai-assistant-operation" key={op.code}><span><strong>{labels[op.code]?.title ?? op.code}</strong><small className="pm-ai-admin-muted">{labels[op.code]?.description}</small></span><input type="checkbox" checked={draft[op.code]?.enabled ?? false} disabled={busy} onChange={event => setGroup([op],{enabled:event.target.checked})}/></label>)}

                {invalidChanged && <p role="alert" className="pm-admin-error">Choose an approved model and compatible tested connection for the changed features before saving. To turn a feature off, leave its connection unchanged.</p>}
                <div className="pm-ai-assistant-actions"><Link href={applicationUrl("/admin/ai/workspace/keys")}>Manage API keys</Link><div className="pm-admin-editor-actions"><Button disabled={busy || !dirty} onClick={() => setDraft(initialDraft(operations))}>Cancel</Button><Button primary type="submit" disabled={busy || !dirty || invalidChanged}>{busy ? 'Saving…' : 'Save changes'}</Button></div></div>
            </Panel>
        </form>
        <details className="pm-admin-panel pm-ai-management-details"><summary>Test saved connection</summary><div className="pm-ai-management-detail-body">
            <p className="pm-admin-hint">Tests use the saved settings and may consume a small amount of the AI budget. Save any changes first.</p>
            {selectedTest && <><AdminChoice id="assistant-test-feature" label="Feature to test" value={testCode} options={shared.map(op => ({value:op.code,label:labels[op.code]?.title ?? op.code}))} disabled={busy || dirty} onChange={setTestCode}/><ReviewConnectionTest key={`${selectedTest.code}-${selectedTest.model}-${selectedTest.primary_credential_id}-${selectedTest.output_token_limit}-${selectedTest.enabled}`} code={selectedTest.code} enabled={selectedTest.enabled && !busy && !dirty}/></>}

        </div></details>
        <details className="pm-admin-panel pm-ai-management-details"><summary>Advanced settings</summary><div className="pm-ai-management-detail-body">
            <p className="pm-admin-hint">Optional individual model and connection overrides, backup routing, usage limits and instructions. Save or cancel basic changes before editing advanced settings.</p>
            {operations.filter(op => op.code !== 'resume_extract').map(op => <div className="pm-ai-workspace-between pm-ai-assistant-advanced-row" key={op.code}><span><strong>{labels[op.code]?.title ?? op.code}</strong><small className="pm-ai-admin-muted">{op.model ?? 'No model configured'} · {keyName(op) ?? 'No connection configured'}</small></span><Button disabled={busy || dirty} onClick={() => onAdvanced(op.code)}>Configure</Button></div>)}
            <Link href={applicationUrl("/admin/ai/usage-management")}>Manage membership AI usage and credits</Link>
            <fieldset disabled={busy || dirty} className="pm-ai-assistant-prompts">{advancedChildren}</fieldset>
        </div></details>
    </>;
}
