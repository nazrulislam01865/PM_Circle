import { AiMemberDirectory, AiPeriodAllowances } from '@/components/admin/ai/AiPeriodAllowances';
import { applicationUrl } from '@/lib/application-url';
import { useAdminAccess } from '@/lib/admin-access';
import { aiFailureMessage, aiStatusMessage } from '@/lib/ai-failure-message';
import { RegistryTable, WorkspacePagination, WorkspaceTabs, type Page } from '@/components/admin/ai/WorkspaceNavigation';
import { Table, Status } from '@/components/admin/ai/WorkspaceShared';
import { Head, Link, router } from '@inertiajs/react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock3, Coins, Gauge, Plus, RefreshCw, Search, ShieldCheck, UsersRound } from 'lucide-react';
import { AiProviderUsageOverview, type ProviderUsage } from '@/components/admin/ai/AiProviderUsageOverview';
import { AiFeatureLimitEditor, type FeatureLimit } from '@/components/admin/ai/AiFeatureLimitEditor';
import { AiPlanConfiguration, type PlanAllowanceSettings } from '@/components/admin/ai/AiPlanConfiguration';
import { type ConcurrencySettings } from '@/components/admin/ai/AiConcurrencyEditor';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { type AiAllowance } from '@/components/admin/ai/AiAllocationEditors';

type Permission = { quotas: boolean; credits: boolean; plan_periods?: boolean; member_periods?: boolean; member_credits?: boolean };

type Override = {
    id: number; user_id: number; member_name: string; member_email: string; feature_scope: string;
    status: string; starts_at_utc: string; ends_at_utc: string | null;
    max_concurrent: number | null; reason: string;
};
type Allowance = AiAllowance;
type Audit = { id: number; action: string; subject_type: string; subject_id: number; reason: string; actor_name: string | null; created_at: string };
type FeatureUsage = { feature_code: string; status: string; total: number; tokens: number; cost_usd: string | number };
type UsageWindow = { used: number; pending: number; limit: number; reset_at?: string };
type Member = { id: number; name: string; email: string; is_admin: boolean; status: string };
type MemberOverride = Pick<Override, 'id' | 'user_id' | 'feature_scope' | 'status' | 'starts_at_utc' | 'ends_at_utc' | 'max_concurrent' | 'reason'>;
type MemberDetail = {
    member: Member; plan: string; concurrent: UsageWindow; plan_concurrency: number;
    membership: { source: string; status: string; starts_at: string | null; ends_at: string | null }; can_sync_allowance: boolean; overrides: MemberOverride[];
    wallet: { available: number; reserved: number; spent_lifetime: number } | null;
    grants: { id: number; source: string; source_ref: string; total: number; available: number; reserved: number; consumed: number; expires_at: string | null }[];
    requests: { request_uuid: string; feature_code: string; status: string; error_code: string | null; provider_request_id?: string | null; input_tokens: number;
        output_tokens: number; final_charge?: number; cost_usd?: string | number | null; created_at: string }[];
};
type Props = {
    capabilities: Permission;
    configuration: { enabled: boolean; shared_assistant_allowance?: boolean; execution: { reference_cache: boolean; max_additional_attempts: number; initial_retry_seconds: number; provider_concurrency: number }; hard_limits: { concurrent: number }; subscription_grants_enabled: boolean; complimentary_grants_enabled: boolean; purchases_enabled: boolean };
    totals: { total_requests: number; execution_retries: number; unknown_requests: number | null; input_tokens: number; output_tokens: number; member_credits: number; cost_usd: number | string };
    providerUsage: ProviderUsage;
    featureLimits: FeatureLimit[];
    initialFeature?: string | null;
    allowanceSettings: PlanAllowanceSettings | null;
    byFeature: FeatureUsage[]; concurrencySettings: ConcurrencySettings | null; overrides: Override[]; allowances: Allowance[]; audit: Page<Audit> | null; initialTab?: Tab | null; initialReport?: string;
};
type Tab = 'overview' | 'plans' | 'requests' | 'members' | 'reports' | 'pricing';
type ApiError = { message?: string; errors?: Record<string, string[]>; code?: string };
type Reconciliation = { wallet_mismatches: { user_id: number }[]; ledger_mismatches: { user_id: number }[]; chat_bucket_mismatches: { id: number; user_id: number }[]; auto_repaired: boolean };
const newGrantReference = () => 'admin-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
const fmt = (value: number | string | null | undefined) => Number(value ?? 0).toLocaleString();
const utcMillis = (value: string) => new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(' ', 'T')}Z`).getTime();
const dateLabel = (value: string | null | undefined) => value ? new Date(utcMillis(value)).toLocaleString() : 'No expiry';
const fromLocal = (value: string) => value ? new Date(value).toISOString() : '';
const toLocal = (value: string | null | undefined) => {
    if (!value) return '';
    const date = new Date(utcMillis(value));
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

async function api<T>(path: string, options: { method?: string; data?: unknown } = {}): Promise<T> {
    const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(path), {
        method: options.method ?? 'GET', credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest',
            'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        ...(options.data === undefined ? {} : { body: JSON.stringify(options.data) }),
    });
    if (response.redirected || !response.headers.get('content-type')?.includes('application/json')) {
        throw new Error(response.status === 419 || response.redirected ? 'Your session may have expired. Refresh the page and sign in again.' : `Unexpected server response (${response.status}). Refresh and try again.`);
    }
    const payload = await response.json() as ApiError;
    if (!response.ok) {
        const validation = payload.errors ? Object.entries(payload.errors).map(([field, messages]) => `${field}: ${messages.join(', ')}`).join(' · ') : '';
        throw new Error(response.status === 429 ? 'Too many requests. Please try again shortly.' : response.status === 419 ? 'Your session expired. Refresh and try again.' : validation || (response.status >= 500 ? 'The server could not complete this request. Check the application log and try again.' : payload.message) || (payload.code ? aiFailureMessage(payload.code) : undefined) || `Request failed (${response.status}).`);
    }
    return payload as T;
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
    return <label className="pm-admin-field"><span>{label}</span>{children}{hint && <small className="pm-admin-hint">{hint}</small>}</label>;
}
function UsageMeter({ title, used, pending, limit }: { title: string; used: number; pending: number; limit: number }) {
    const percentage = limit > 0 ? Math.min(100, ((used + pending) / limit) * 100) : 0;
    return <div className="pm-ai-usage-meter">
        <div><strong>{title}</strong><span>{fmt(used)} used · {fmt(pending)} pending · {fmt(Math.max(0, limit - used - pending))} remaining / {fmt(limit)}</span></div>
        <div className="pm-ai-usage-track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={Math.max(limit, 1)} aria-valuenow={Math.min(used + pending, Math.max(limit, 1))}><span style={{ width: `${percentage}%` }}/></div>
    </div>;
}

export default function AiUsageManagement({ capabilities, configuration, totals, providerUsage, byFeature, concurrencySettings, overrides, allowances, allowanceSettings, audit, featureLimits = [], initialFeature, initialTab, initialReport = 'usage' }: Props) {
    const { can } = useAdminAccess();
    const [tab, setTab] = useState<Tab>(initialFeature || (typeof window !== 'undefined' && window.location.hash === '#feature-limits') ? 'pricing' : initialTab ?? (capabilities.credits || capabilities.quotas ? 'plans' : 'overview'));
    const reportView = initialReport;
    const actionLock = useRef(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [search, setSearch] = useState('');
    const [candidates, setCandidates] = useState<Member[]>([]);
    const [searched, setSearched] = useState(false);
    const [searchError, setSearchError] = useState('');
    const [restriction, setRestriction] = useState({ max_concurrent: '', ends_at: '', reason: '' });
    const [selected, setSelected] = useState<MemberDetail | null>(null);
    const [grant, setGrant] = useState({ credits: '', external_reference: '', expires_at: '', reason: '' });
    const [reconciliation, setReconciliation] = useState<Reconciliation | null>(null);
    const [resolution, setResolution] = useState({ uuid: '', reason: '', confirmed: false });
    const [revokeReasons, setRevokeReasons] = useState<Record<number, string>>({});

    const refresh = () => router.reload({ only: ['totals', 'byFeature', 'concurrencySettings', 'overrides', 'allowances', 'allowanceSettings', 'audit', 'featureLimits', 'providerUsage'] });
    async function act<T>(key: string, action: () => Promise<T>, success: string, after?: () => Promise<void> | void) {
        if (actionLock.current) return 'Another change is being saved.';
        actionLock.current = true;
        setBusy(key);
        setNotice(null);
        try {
            await action();
            setNotice({ kind: 'success', text: success });
            if (after) await after();
            if (key === 'plan-configuration') router.reload({ only: ['allowances', 'allowanceSettings', 'concurrencySettings'] });
            else if (['member-cap'].includes(key) || key.startsWith('revoke:')) router.reload({ only: ['overrides'] });
            else if (!['member', 'reconcile', 'grant', 'sync-allowance', 'resolve'].includes(key)) refresh();
            return null;
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Request failed.';
            setNotice({ kind: 'error', text: message });
            return message;
        } finally {
            actionLock.current = false;
            setBusy(null);
        }
    }
    async function loadMember(id: number): Promise<void> {
        if (selected?.member.id !== id) setSelected(null);
        const result = await api<MemberDetail>(`/admin/ai/usage-management/members/${id}`);
        if (selected?.member.id !== id) {
            setGrant({ credits: '', external_reference: '', expires_at: '', reason: '' });
        }
        setSelected(result);
        const currentRestriction = result.overrides.find(row => row.feature_scope === 'all-member-ai');
        setRestriction({ max_concurrent: String(Math.min(currentRestriction?.max_concurrent ?? result.plan_concurrency, result.plan_concurrency)), ends_at: toLocal(currentRestriction?.ends_at_utc), reason: '' });
        setResolution({ uuid: '', reason: '', confirmed: false });
    }
    async function findMember(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (search.trim().length < 2 || actionLock.current || grant.external_reference) return;
        actionLock.current = true;
        setBusy('search'); setNotice(null); setSearchError(''); setSearched(false);
        setCandidates([]); setSelected(null);
        try {
            const result = await api<{ members: Member[] }>(`/admin/ai/usage-management/members?q=${encodeURIComponent(search.trim())}`);
            if (!Array.isArray(result.members)) throw new Error('Invalid member search response. Refresh and try again.');
            setCandidates(result.members); setSearched(true);
            if (result.members.length === 1) await loadMember(result.members[0].id);
        } catch (error) { setSearchError(error instanceof Error ? error.message : 'Member lookup failed.'); }
        finally { actionLock.current = false; setBusy(null); }
    }
    const allDisabled = !configuration.enabled;
    const canUseDirectory = Boolean(capabilities.member_periods || capabilities.member_credits);

    return <AdminLayout active="/admin/ai/usage-management" title="AI usage management" subtitle="Manage plan credits, member balances and AI usage in one place.">
        <Head title="AI usage management | PMwaypoint" />
        <div className="pm-ai-admin-topline"><div className={`pm-ai-admin-status ${allDisabled ? 'is-warning' : ''}`}>
            {allDisabled ? <AlertTriangle size={17}/> : <ShieldCheck size={17}/>}
            {allDisabled ? 'AI gateway is disabled by server configuration.' : 'AI gateway is enabled. Backend limits are enforced.'}
        </div><button type="button" className="pm-admin-button" disabled={busy !== null} onClick={refresh}><RefreshCw size={16}/> Refresh data</button></div>
        {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`pm-admin-notice pm-admin-notice-${notice.kind}`}>
            {notice.kind === 'success' ? <CheckCircle2 size={17}/> : <AlertTriangle size={17}/>} {notice.text}
        </div>}
        <WorkspaceTabs label="AI usage management sections" active={tab} onChange={key=>setTab(key as Tab)} tabs={[
            {key:'overview',label:'Overview'}, {key:'requests',label:'Request allowances',icon:'sliders'}, {key:'plans',label:'Plan credits & limits'}, {key:'members',label:'Member usage & overrides'}, {key:'reports',label:'Reports & audit'}, ...(tab === 'pricing' ? [{key:'pricing',label:'Credit pricing',icon:'wallet'}] : [])
        ]}/>
        {tab === 'requests' && <>
            <section className="pm-admin-panel pm-ai-admin-section">
                <div className="pm-ai-admin-section-heading"><h2>AI request allowances</h2><p>Set a default for any plan, or select a member below to change only their AI limits or grant wallet credits.</p></div>
                <p className="pm-admin-hint">Responses count successful requests; output tokens cap the amount generated. Wallet credits are a separate balance. An allowance or credit grant does not enable a disabled feature or paid checkout. Module access policy must be published separately.</p>
                <p className="pm-admin-hint">Newsroom and Insights content is generated by staff in the editorial workspace. Reading published articles does not consume a member AI allowance. Configure Newsroom editorial providers and spending limits separately. If legacy Insights is enabled, its AI setup remains in its own editorial workspace.</p>
                <div className="flex flex-wrap gap-2">
                    {can('member_access.view') && <Link className="pm-admin-button" href={applicationUrl('/admin/module-access')}>Manage module access policy</Link>}
                    {can('newsletter.view') && <Link className="pm-admin-button" href={applicationUrl('/admin/newsletter/ai-setup')}>Newsroom AI setup</Link>}
                </div>
            </section>
            {capabilities.plan_periods ? <AiPeriodAllowances api={api}/> : <p className="pm-admin-hint">You do not have permission to manage plan request allowances.</p>}
        </>}
        {tab === 'overview' && <>
            <div className="pm-admin-stats">
                {[
                    { label: 'Logical operations · last 30 days', value: fmt(totals.total_requests), Icon: Activity },
                    { label: 'Provider tokens · last 30 days', value: fmt(Number(totals.input_tokens) + Number(totals.output_tokens)), Icon: Gauge },
                    { label: 'Member credits used', value: fmt(totals.member_credits), Icon: Coins },
                    { label: 'Estimated provider cost (USD)', value: `$${Number(totals.cost_usd).toFixed(4)}`, Icon: Clock3 },
                ].map(({ label, value, Icon }) => <article className="pm-admin-panel pm-admin-stat" key={label}>
                    <div className="pm-admin-stat-head">{label}<Icon size={19} aria-hidden="true"/></div><strong className="pm-admin-stat-number">{value}</strong>
                </article>)}
            </div>
            <AiProviderUsageOverview usage={providerUsage} retries={Number(totals.execution_retries)} unknownRequests={Number(totals.unknown_requests ?? 0)}/>
            {concurrencySettings && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Shared concurrency</h2><p>Maximum simultaneous requests across all member AI tools.</p></div>
                <div className="pm-ai-admin-ceilings">{Object.entries(concurrencySettings.limits).map(([plan, limit]) => <div key={plan}><span className="pm-ai-admin-capitalize">{plan}</span><strong>{fmt(limit)}</strong></div>)}</div>
            </section>}
            <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Operating safeguards</h2><p>Limits below are system-wide ceilings, even if an administrator allocates more.</p></div>
                <div className="pm-ai-admin-ceilings">{Object.entries(configuration.hard_limits).map(([key, value]) => <div key={key}><span>{key.replaceAll('_', ' ')}</span><strong>{fmt(value)}</strong></div>)}</div>
                <h3>Central execution policy</h3>
                <div className="pm-ai-admin-ceilings">{[
                    ['Reference caching', configuration.execution.reference_cache ? 'Enabled' : 'Direct reads'],
                    ['Automatic retry', `${configuration.execution.max_additional_attempts} additional attempts at most`],
                    ['Initial local backoff', `${configuration.execution.initial_retry_seconds}s + jitter`],
                    ['Provider concurrency', fmt(configuration.execution.provider_concurrency)],
                    ['Shared member wallet', 'Enabled'],
                    ['Cooldown and deduplication', 'Always enforced'],
                ].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
                <p className="pm-admin-hint">Retry limits shown apply to centralized request execution, not editorial correction stages. Provider retry delays take precedence.</p>
                <p className="pm-admin-hint">An OpenAI API project spending limit is separate from PMwaypoint member credits. No API key or private chat content is displayed here.</p>
            </section>
        </>}
        {tab === 'plans' && <AiPlanConfiguration key={`${allowanceSettings?.revision ?? ''}:${concurrencySettings?.revision ?? ''}`}
            allowance={capabilities.credits ? allowanceSettings : null} concurrency={capabilities.quotas ? concurrencySettings : null}
            scheduled={allowances} busy={busy !== null}
            onSave={async data => { await act('plan-configuration', () => api('/admin/ai/plan-configuration', { method: 'PUT', data }), 'Membership AI configuration saved.'); }}
            controls={<>{can('member_access.view') && <Link className="pm-admin-button" href={applicationUrl('/admin/module-access')}>Membership access</Link>}
                <Link className="pm-admin-button" href={applicationUrl('/admin/ai/refill-packages')}>Refill packages</Link></>}/>}
        {tab === 'plans' && capabilities.plan_periods && <p className="pm-admin-hint">Daily, weekly and monthly Free-member limits are managed under <button type="button" className="pm-admin-button" onClick={()=>setTab('requests')}>Request allowances</button>.</p>}
        {tab === 'pricing' && (capabilities.quotas ? <AiFeatureLimitEditor key={initialFeature ?? 'all'} initialFeature={initialFeature} rows={featureLimits} busy={busy !== null}
            onSave={(code, data) => act(`feature-limits-${code}`, () => api(`/admin/ai/usage-management/feature-limits/${code}`, { method: 'PUT', data }), 'Credit pricing and safety settings saved.')}/> : <p role="alert" className="pm-admin-notice pm-admin-notice-error">Credit pricing requires AI quota management permission.</p>)}
        {(tab === 'members' || tab === 'requests') && <>
            {!canUseDirectory ? <p className="pm-admin-notice pm-admin-notice-error">Member controls require permission to assign AI allowances or credits.</p> : <>
                {tab === 'requests' && canUseDirectory && <AiMemberDirectory api={api} selectedId={selected?.member.id} locked={busy !== null || !!grant.external_reference} onSelect={id=>void act('member',()=>loadMember(id),'Member details loaded.')}/>}
                {tab === 'members' && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Find a member</h2><p>Search by name or email to manage AI credits and access.</p></div>
                    <form className="pm-ai-admin-search" onSubmit={findMember}><Input type="search" aria-label="Member name or email" placeholder="Search name or email" minLength={2} maxLength={80} disabled={busy !== null || !!grant.external_reference} value={search} onChange={e => {setSearch(e.target.value); setSearched(false); setSearchError(''); setCandidates([]); setSelected(null); setGrant({credits:'', external_reference:'', expires_at:'', reason:''});}}/>
                        <Button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy !== null || !!grant.external_reference || search.trim().length < 2}><Search size={17}/>{busy === 'search' ? 'Searching…' : 'Find member'}</Button></form>
                    {searchError && <p className="pm-admin-error" role="alert">{searchError}</p>}
                    {searched && !searchError && <p className="pm-admin-hint" role="status">{candidates.length ? `${candidates.length}${candidates.length === 12 ? '+' : ''} matching accounts. Select an account to view details.` : 'No matching accounts. Try another name or email.'}</p>}
                    {candidates.length > 0 && <div className="pm-ai-admin-results">{candidates.map(member => <button key={member.id} className={selected?.member.id === member.id ? 'is-active' : ''} type="button" disabled={busy !== null || !!grant.external_reference} onClick={() => void act('member', () => loadMember(member.id), 'Member details loaded.')}>
                        <UsersRound size={17}/><span><strong>{member.name}{member.is_admin ? ' · Administrator' : ''}</strong><small>{member.email} · {member.status}</small></span></button>)}</div>}
                    {grant.external_reference && <p className="pm-admin-hint">Complete or discard the pending grant reference before selecting another account.</p>}
                </section>}
                {tab === 'requests' && grant.external_reference && <p className="pm-admin-hint">Complete or discard the pending credit grant reference before selecting a different member.</p>}
                {selected && (tab !== 'requests' || !selected.member.is_admin) && <>
                    <section className="pm-admin-panel pm-ai-admin-section">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="pm-ai-admin-section-heading"><h2>Selected member: {selected.member.name}</h2><p>Member #{selected.member.id} · {selected.member.email} · {selected.member.is_admin ? 'Administrator' : selected.member.status}</p></div>
                            <Button type="button" variant="outline" className="pm-admin-button" disabled={busy !== null} onClick={() => void act('member', () => loadMember(selected.member.id), 'Member usage refreshed.')}><RefreshCw size={16}/> Refresh</Button>
                        </div>
                        <div className="pm-ai-admin-ceilings">
                            <div><span>Current membership</span><strong>{selected.plan.toUpperCase()}</strong><small className="pm-admin-hint">{selected.membership.source === 'subscription' ? 'Paid subscription' : selected.membership.source === 'complimentary' ? 'Complimentary access' : 'Free access'}</small></div>
                            <div><span>Activated</span><strong>{selected.membership.starts_at ? dateLabel(selected.membership.starts_at) : '—'}</strong></div>
                            <div><span>Valid until</span><strong>{selected.membership.ends_at ? dateLabel(selected.membership.ends_at) : '—'}</strong><small className="pm-admin-hint">{selected.membership.status === 'cancel_at_term_end' ? 'Ends after current term' : selected.plan === 'free' ? 'No paid term active' : 'Automatically expires'}</small></div>
                        </div>
                        {capabilities.member_credits && selected.wallet && <div className="pm-ai-admin-ceilings"><div><span>Available credits</span><strong>{fmt(selected.wallet.available)}</strong></div><div><span>Reserved credits</span><strong>{fmt(selected.wallet.reserved)}</strong></div><div><span>Lifetime spent</span><strong>{fmt(selected.wallet.spent_lifetime)}</strong></div></div>}
                        <div className="flex flex-wrap items-center gap-2">
                        {tab === 'members' && capabilities.member_credits && selected.can_sync_allowance && <Button variant="outline" className="pm-admin-button" type="button" disabled={busy !== null} onClick={()=>void act('sync-allowance',()=>api(`/admin/ai/usage-management/members/${selected.member.id}/sync-allowance`,{method:'POST',data:{}}),'Current approved allowance checked.',()=>loadMember(selected.member.id))}><Coins size={16}/> Sync plan credits</Button>}
                        {tab === 'members' && selected.membership.source === 'complimentary' && !selected.member.is_admin && <Link className="pm-admin-button" href={applicationUrl(`/admin/membership-validity?member_id=${selected.member.id}`)}>Manage validity</Link>}
                        </div>
                        {selected.member.is_admin && <p className="pm-admin-hint">Administrator accounts do not receive automatic plan credits. Manual grants remain available.</p>}
                        {tab === 'members' && <UsageMeter title="Shared simultaneous requests" used={selected.concurrent.used} pending={selected.concurrent.pending} limit={selected.concurrent.limit}/>}

                    </section>
                    {capabilities.member_periods && !selected.member.is_admin && <AiPeriodAllowances key={selected.member.id} api={api} memberId={selected.member.id} memberName={selected.member.name}/>}
                    {tab === 'members' && capabilities.member_periods && <details className="pm-admin-panel pm-ai-admin-section pm-ai-admin-free-section" key={`restriction-${selected.member.id}`}><summary>Manage concurrency restriction</summary><p className="pm-admin-hint">Plan limit: {fmt(selected.plan_concurrency)} · Effective limit: {fmt(selected.concurrent.limit)}. Set a lower cap or zero to pause new requests.</p>
                        <form className="pm-ai-admin-form" onSubmit={event => {event.preventDefault(); void act('member-cap', () => api(`/admin/ai/usage-management/members/${selected.member.id}/concurrency`, {method:'PUT', data:{max_concurrent:Number(restriction.max_concurrent), ends_at:restriction.ends_at ? fromLocal(restriction.ends_at) : null, reason:restriction.reason.trim()}}), 'Member restriction saved.', () => loadMember(selected.member.id));}}>
                            <div className="pm-admin-field-grid">
                                <Field label="Concurrent requests"><Input type="number" required min={0} max={selected.plan_concurrency} step={1} disabled={busy !== null} value={restriction.max_concurrent} onChange={e => setRestriction(old=>({...old,max_concurrent:e.target.value}))}/></Field>
                                <Field label="Expiry (optional)"><Input type="datetime-local" disabled={busy !== null} value={restriction.ends_at} onChange={e => setRestriction(old=>({...old,ends_at:e.target.value}))}/></Field>
                            </div>
                            <Field label="Reason"><Input required maxLength={500} disabled={busy !== null} value={restriction.reason} onChange={e => setRestriction(old=>({...old,reason:e.target.value}))}/></Field>
                            <div className="pm-ai-admin-form-footer"><Button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy !== null || !restriction.reason.trim() || restriction.max_concurrent === ''}>{busy === 'member-cap' ? 'Saving…' : 'Save restriction'}</Button></div>
                        </form>
                        {selected.overrides.length > 0 && <p className="pm-admin-hint">Existing restrictions are shown below. Older restrictions remain effective until revoked.</p>}
                    </details>}
                    {tab === 'requests' && !capabilities.member_credits && <p className="pm-admin-hint">Granting wallet credits requires credit assignment permission.</p>}
                    {tab === 'requests' && !capabilities.member_periods && <p className="pm-admin-hint">Setting personal response and token limits requires allowance assignment permission.</p>}
                    {capabilities.member_credits && <details className="pm-admin-panel pm-ai-admin-section pm-ai-admin-free-section" key={`grant-${selected.member.id}`}><summary>Grant extra AI credits</summary><p className="pm-admin-hint">Extra credits do not change membership access or validity.</p>
                        <form className="pm-ai-admin-form" onSubmit={event => { event.preventDefault(); const reference = grant.external_reference || newGrantReference(); setGrant(old => ({ ...old, external_reference: reference })); void act('grant', () => api('/admin/ai/credits/grants', { method: 'POST', data: {
                            user_id: selected.member.id, credits: Number(grant.credits), external_reference: reference,
                            expires_at: grant.expires_at ? fromLocal(grant.expires_at) : null, reason: grant.reason.trim(),
                        } }), 'Credit grant recorded; duplicate submissions with the same reference do not issue extra credits.', async () => { setGrant({ credits: '', external_reference: '', expires_at: '', reason: '' }); await loadMember(selected.member.id); }); }}>
                            <div className="pm-admin-field-grid">
                                <Field label="Credits to grant"><Input required type="number" min="1" max="100000" readOnly={!!grant.external_reference || busy !== null} value={grant.credits} onChange={e => setGrant({ ...grant, credits: e.target.value })}/></Field>
                                <Field label="Expiry (optional)"><Input type="datetime-local" readOnly={!!grant.external_reference || busy !== null} value={grant.expires_at} onChange={e => setGrant({ ...grant, expires_at: e.target.value })}/></Field>
                            </div><Field label="Grant reason"><textarea rows={2} required maxLength={500} readOnly={!!grant.external_reference || busy !== null} value={grant.reason} onChange={e => setGrant({ ...grant, reason: e.target.value })}/></Field>
                            {grant.external_reference && <p className="pm-admin-hint">Retry reference: {grant.external_reference}. Retry the same grant if the previous request failed. <button type="button" className="pm-admin-button" disabled={busy !== null} onClick={() => { if (window.confirm('Check the recent credit grants first. Discard this reference only if you have verified the previous grant was not applied.')) setGrant(old => ({ ...old, external_reference: ''})); }}>Discard retry reference</button></p>}
                            <div className="flex flex-wrap justify-end gap-2"><Button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy !== null || !grant.reason.trim() || !Number.isInteger(Number(grant.credits)) || Number(grant.credits) < 1 || Number(grant.credits) > 100000}><Coins size={17}/> {busy === 'grant' ? 'Granting…' : 'Grant credits'}</Button></div>
                        </form>
                    </details>}
                    {capabilities.member_credits && <details className="pm-admin-panel pm-ai-admin-section pm-ai-admin-free-section"><summary>Recent credit grants</summary>
                        <div className="pm-ai-admin-table-wrap"><table><thead><tr><th>Source</th><th>Granted</th><th>Available</th><th>Reserved</th><th>Used</th><th>Expiry</th></tr></thead><tbody>
                            {selected.grants.map(g => <tr key={g.id}><td>{g.source.replaceAll('_', ' ')}{g.source === 'admin_adjustment' && <small className="pm-ai-admin-muted">{g.source_ref}</small>}</td><td>{fmt(g.total)}</td><td>{fmt(g.available)}</td><td>{fmt(g.reserved)}</td><td>{fmt(g.consumed)}</td><td>{dateLabel(g.expires_at)}</td></tr>)}
                            {selected.grants.length === 0 && <tr><td colSpan={6}>No grants recorded.</td></tr>}
                        </tbody></table></div></details>}
                    {tab === 'members' && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Recent AI requests</h2><p>Only request metadata, never private chat messages or prompts.</p></div>
                        <div className="pm-ai-admin-table-wrap"><table><thead><tr><th>Time</th><th>Feature</th><th>Status</th><th>Provider tokens</th><th>Member credits</th><th>Provider cost</th><th>Action</th></tr></thead><tbody>
                            {selected.requests.map(r => <tr key={r.request_uuid}><td>{dateLabel(r.created_at)}</td><td>{r.feature_code}</td><td>{aiStatusMessage(r.status)}{r.error_code && <small className="pm-ai-admin-muted">{aiFailureMessage(r.error_code)}</small>}</td><td>{fmt(Number(r.input_tokens) + Number(r.output_tokens))}</td><td>{r.final_charge == null ? '—' : fmt(r.final_charge)}</td><td>{r.cost_usd == null ? '—' : `$${Number(r.cost_usd).toFixed(5)}`}</td><td>{capabilities.member_credits && r.status === 'provider_status_unknown' && <button type="button" className="pm-admin-button" disabled={busy !== null} onClick={() => setResolution({ uuid: r.request_uuid, reason: '', confirmed: false })}>Review hold</button>}</td></tr>)}
                            {selected.requests.length === 0 && <tr><td colSpan={7}>No recent requests.</td></tr>}
                        </tbody></table></div>
                        {resolution.uuid && capabilities.member_credits && <form className="pm-ai-admin-form" onSubmit={event => { event.preventDefault(); if (!resolution.confirmed) return; void act('resolve', () => api(`/admin/ai/requests/${resolution.uuid}/refund-unknown`, { method: 'POST', data: { reason: resolution.reason.trim(), upstream_reconciled: true } }), 'Request reconciliation recorded.', () => loadMember(selected.member.id)); }}>
                            <h3>Review unresolved provider request</h3>
                            <p className="pm-admin-hint">Request: {resolution.uuid}. Provider reference: {selected.requests.find(r => r.request_uuid === resolution.uuid)?.provider_request_id ?? 'Not available'}. Only release this hold after checking the upstream request and confirming no deliverable is owed. Running or queued requests cannot be refunded here.</p>
                            <Field label="Reconciliation reason"><textarea required minLength={15} maxLength={500} value={resolution.reason} onChange={e => setResolution(old => ({ ...old, reason: e.target.value }))}/></Field>
                            <label className="pm-ai-admin-confirm"><input type="checkbox" required checked={resolution.confirmed} onChange={e => setResolution(old => ({ ...old, confirmed: e.target.checked }))}/> I verified the provider outcome and authorize release of this hold.</label>
                            <div className="pm-ai-admin-related"><button type="button" className="pm-admin-button" onClick={() => setResolution({ uuid: '', reason: '', confirmed: false })}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy !== null || !resolution.confirmed || resolution.reason.trim().length < 15}>Release reconciled hold</button></div>
                        </form>}
                    </section>}
                </>}
                {tab === 'members' && capabilities.member_periods && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>{selected ? 'Active restrictions for this member' : 'Active member restrictions'}</h2><p>Revoke a restriction to restore the applicable plan limit.</p></div>
                    <div className="pm-ai-admin-table-wrap"><table><thead><tr><th>Member</th><th>Concurrent cap</th><th>Status</th><th>Starts</th><th>Expires</th><th>Action</th></tr></thead><tbody>
                        {(selected ? selected.overrides.map(item => ({...item,member_name:selected.member.name,member_email:selected.member.email})) : overrides).map(item => <tr key={item.id}><td>{item.member_name}<small className="pm-ai-admin-muted">{item.member_email}</small></td><td>{item.max_concurrent}<small className="pm-ai-admin-muted">{item.feature_scope === 'all-member-ai' ? 'Shared AI' : 'Legacy restriction'}</small></td><td>{item.status}</td><td>{dateLabel(item.starts_at_utc)}</td><td>{dateLabel(item.ends_at_utc)}</td>
                            <td>{item.status === 'active' && <div className="pm-ai-admin-revoke"><input aria-label={`Reason to revoke override ${item.id}`} placeholder="Reason for revocation" maxLength={500} value={revokeReasons[item.id] ?? ''} onChange={e => setRevokeReasons(old => ({ ...old, [item.id]: e.target.value }))}/>
                                <button className="pm-admin-button" type="button" disabled={busy !== null || (revokeReasons[item.id] ?? '').trim().length === 0} onClick={() => void act(`revoke:${item.id}`,
                                    () => api(`/admin/ai/chat-limits/overrides/${item.id}/revoke`, { method: 'POST', data: { reason: revokeReasons[item.id].trim() } }),
                                    'Override revoked.', selected?.member.id === item.user_id ? () => loadMember(item.user_id) : undefined)}>{busy === `revoke:${item.id}` ? 'Revoking…' : 'Revoke'}</button></div>}</td></tr>)}
                        {(selected ? selected.overrides : overrides).length === 0 && <tr><td colSpan={6}>No existing concurrency restrictions.</td></tr>}
                    </tbody></table></div>
                </section>}
            </>}
        </>}
        {tab === 'reports' && <>
            <WorkspaceTabs label="Report sections" active={reportView} tabs={[{key:'usage',label:'Feature usage',icon:'activity',href:'/admin/ai/usage-management?tab=reports&report=usage'},{key:'audit',label:'Audit history',icon:'history',href:'/admin/ai/usage-management?tab=reports&report=audit'},{key:'consistency',label:'Consistency check',icon:'security',href:'/admin/ai/usage-management?tab=reports&report=consistency'}]}/>
            {reportView === 'consistency' && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Credit and quota consistency</h2><p>Run a read-only check of wallet, credit ledger and historical quota counters. No balances or requests are modified.</p></div>
                <div className="pm-ai-admin-related"><button type="button" className="pm-admin-button" disabled={busy !== null} onClick={() => void act('reconcile', async () => setReconciliation(await api<Reconciliation>('/admin/ai/credits/reconciliation')), 'Consistency check completed.')}>{busy === 'reconcile' ? 'Checking…' : 'Check consistency'}</button></div>
                {reconciliation && <><div className="pm-ai-admin-ceilings">{([['Wallet mismatches', reconciliation.wallet_mismatches], ['Ledger mismatches', reconciliation.ledger_mismatches], ['Quota counter mismatches', reconciliation.chat_bucket_mismatches]] as const).map(([label, rows]) => <div key={label}><span>{label}</span><strong>{rows.length}{rows.length === 100 ? '+' : ''}</strong>{rows.length > 0 && <small className="pm-admin-hint">Member IDs: {Array.from(new Set(rows.map(row => row.user_id))).join(', ')}</small>}</div>)}</div><p className="pm-admin-hint">Mismatches require reconciliation; do not reset wallets or quota counters.</p></>}
            </section>}
            {reportView === 'usage' && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Feature usage · last 30 days</h2><p>Aggregated provider usage and costs. No member message content is included.</p></div>
                <RegistryTable columns={['Feature','Status','Requests','Tokens','Provider cost (USD)']} rows={byFeature.map(row=>[row.feature_code.replaceAll('_',' '),<Status value={row.status}/>,fmt(row.total),fmt(row.tokens),`$${Number(row.cost_usd).toFixed(5)}`])}/></section>}
            {reportView === 'audit' && audit && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Administrator audit history</h2><p>Read-only change history. Request payloads are never displayed.</p></div>
                <Table className="pm-ai-log-table pm-ai-log-table--usage-audit" columns={['Time','Actor','Action','Reason']} rows={audit.data.map(row=>[dateLabel(row.created_at),row.actor_name??'System / deleted user',<><strong>{row.action.replace(/[._]/g,' ')}</strong><small className="pm-ai-admin-muted">{row.action}</small></>,row.reason])}/>
                <WorkspacePagination page={audit} preserveState/>
            </section>}
        </>}
    </AdminLayout>;
}
