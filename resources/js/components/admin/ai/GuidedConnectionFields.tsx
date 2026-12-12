import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Notice } from './WorkspaceShared';

export type GuidedOptions = {modules: Record<string, string>; compatible_operations: Record<string, Record<string, string[]>>};
export type GuidedPlan = {token: string; tests: {label: string; model: string}[]};

type Profile = {id: number; name: string; adapter: string; status: string; supported: boolean};
type Model = {code: string; name: string; provider: string; capability: string; enabled: boolean; price: unknown; daily_challenge_compatible?: boolean; course_compatible?: boolean; compatible_features?: string[]};

export function compatibleModules(options: GuidedOptions | undefined, adapter?: string): string[] {
    if (!options) return [];
    return Object.keys(options.compatible_operations[adapter ?? ''] ?? {});
}

export function GuidedConnectionFields({options, profiles, models, providerId, name, secret, selected, fallbackModel, plan, progress, busy, portalContainer, onImageSetup, onProvider, onName, onSecret, onSelected, onModel}: {
    options?: GuidedOptions; profiles: Profile[]; models: Model[]; providerId: string; name: string; secret: string;
    selected: string[]; fallbackModel: string; plan: GuidedPlan | null; progress: string; busy: boolean; portalContainer: HTMLElement | null;
    onImageSetup?: () => void; onProvider: (value: string) => void; onName: (value: string) => void; onSecret: (value: string) => void;
    onSelected: (value: string[]) => void; onModel: (value: string) => void;
}) {
    const providers = profiles.filter(p => p.supported);
    const usable = (p: Profile) => p.status === 'Active' && compatibleModules(options, p.adapter).length > 0;
    const adapter = providers.find(p => String(p.id) === providerId)?.adapter;
    const available = compatibleModules(options, adapter);
    const disabled = busy || !!plan;
    const fits = (m: Model, modules: string[]) => modules.every(code => (options?.compatible_operations[adapter ?? '']?.[code] ?? []).every(feature => m.compatible_features?.includes(feature)));
    const modelOptions = models.filter(m => m.provider === adapter && m.enabled && fits(m, selected) && !!m.compatible_features?.length).filter((m,i,all)=>all.findIndex(other=>other.code===m.code)===i);
    return <>
        <label className="pm-admin-field"><span>Connection name</span><input required maxLength={100} placeholder="e.g. Main AI connection" value={name} disabled={disabled} onChange={event => onName(event.target.value)}/></label>
        <AdminChoice id="guided-ai-provider" label="AI provider" required options={providers.map(p => ({value: String(p.id), label: p.name+(p.status!=='Active'?` · ${p.status}`:''), disabled:!usable(p)}))} value={providerId} disabled={disabled} portalContainer={portalContainer} onChange={onProvider}/>
        {!plan && <label className="pm-admin-field"><span>API key</span><input required type="password" autoComplete="new-password" minLength={12} maxLength={512} disabled={busy} value={secret} onChange={event => onSecret(event.target.value)}/><small className="pm-admin-hint">Your key is encrypted and never displayed after saving.</small></label>}
        {onImageSetup&&<Notice>Connecting an image-only API key? <button type="button" className="pm-admin-button" disabled={busy} onClick={onImageSetup}>Connect image service</button> Use the separate image setup for Daily Challenge and Career Trends covers.</Notice>}
        <fieldset className="pm-ai-management-detail-body pm-ai-guided-modules" disabled={disabled}>
            <legend>Use this connection for</legend>
            {available.map(code => <label className="pm-admin-check-row pm-ai-assistant-operation" key={code}><span>{options?.modules[code]}{code==='daily'?' (text & review)':''}{code==='trends'?' (text)':''}{code==='resume' && !options?.compatible_operations[adapter ?? '']?.[code]?.includes('resume_extract')?' (analysis & writing only)':''}</span><input type="checkbox" checked={selected.includes(code)} onChange={event => { const next = event.target.checked ? [...selected, code] : selected.filter(item => item !== code); onSelected(next); if (fallbackModel && !models.some(m => m.code === fallbackModel && fits(m, next))) onModel(''); }}/></label>)}
            {available.length === 0 && <small className="pm-admin-hint">Select an active provider with compatible features.</small>}
            {selected.includes('trends') && <small className="pm-admin-hint">Automatic web research and cover images require their separately supported connections.</small>}
            {(selected.includes('resume') || selected.includes('interview')) && <small className="pm-admin-hint">Verify the provider's privacy terms before assigning any private member-data operation.</small>}
        </fieldset>
        <AdminChoice id="guided-ai-model" label="Model for selected features (optional)" value={fallbackModel} clearable options={modelOptions.map(m => ({value: m.code, label: m.price ? m.name : `${m.name} · Price required`, disabled: !m.price}))} disabled={disabled} portalContainer={portalContainer} onChange={onModel}/>
        <small className="pm-admin-hint">Leave empty to keep current models. Selecting a model updates the selected features after successful verification. <Link href={applicationUrl("/admin/ai/workspace/models")}>Manage models &amp; prices</Link>.</small>
        {!plan && <Notice>Test &amp; connect runs paid model-access checks and updates only selected features. <Link href={applicationUrl("/admin/ai/workspace/budget")}>Spending limits</Link> and feature enablement stay unchanged.</Notice>}
        {plan && <Notice>The key is saved securely. Existing feature connections stay unchanged until every test passes and setup finishes. If you cancel, the new keys remain on standby.</Notice>}
        {progress && <p role="status" className="pm-admin-hint" aria-live="polite">{progress}</p>}
    </>;
}
