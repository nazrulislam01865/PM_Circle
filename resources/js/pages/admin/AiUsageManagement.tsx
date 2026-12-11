import { applicationUrl } from '@/lib/application-url';
import { aiFailureMessage, aiStatusMessage } from '@/lib/ai-failure-message';
import { RegistryTable, WorkspacePagination, WorkspaceTabs, type Page } from '@/components/admin/ai/WorkspaceNavigation';
import { Table, Status } from '@/components/admin/ai/WorkspaceShared';
import { Head, Link, router } from '@inertiajs/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock3, Coins, Gauge, Plus, RefreshCw, Search, ShieldCheck, UsersRound } from 'lucide-react';
import { AiProviderUsageOverview, type ProviderUsage } from '@/components/admin/ai/AiProviderUsageOverview';
import { AiFeatureLimitEditor, type FeatureLimit } from '@/components/admin/ai/AiFeatureLimitEditor';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { AiFeatureSelect, AiMonthlyCreditEditor, AiPlanPolicyEditor, type AiPolicy, type AiAllowance, type AiHardLimits, type FeatureScope, type PlanCode } from '@/components/admin/ai/AiAllocationEditors';

type Permission = { quotas: boolean; credits: boolean };
type Policy = AiPolicy;
type Override = {
    id: number; user_id: number; member_name: string; member_email: string; feature_scope: string;
    status: string; starts_at_utc: string; ends_at_utc: string | null;
    max_daily: number | null; max_cycle: number | null; max_per_conversation: number | null;
    max_concurrent: number | null; max_cycle_tokens: number | null; reason: string;
};
type Allowance = AiAllowance;
type Audit = { id: number; action: string; subject_type: string; subject_id: number; reason: string; actor_name: string | null; created_at: string };
type FeatureUsage = { feature_code: string; status: string; total: number; tokens: number; cost_usd: string | number };
type UsageWindow = { used: number; pending: number; limit: number; reset_at?: string };
type TokenWindow = { allocated: number; used: number; pending: number; remaining: number; reset_at: string };
type MemberLimits = { enabled: boolean; code?: string; daily?: UsageWindow; cycle?: UsageWindow; tokens?: TokenWindow; concurrent?: UsageWindow };
type Member = { id: number; name: string; email: string };
type MemberDetail = {
    member: Member; plan: string; limits: { pmp: MemberLimits; ask_ai: MemberLimits };
    wallet: { available: number; reserved: number; spent_lifetime: number };
    grants: { id: number; source: string; source_ref: string; total: number; available: number; reserved: number; consumed: number; expires_at: string | null }[];
    requests: { request_uuid: string; feature_code: string; status: string; error_code: string | null; provider_request_id: string | null; input_tokens: number;
        output_tokens: number; final_charge: number; cost_usd: string | number | null; created_at: string }[];
};
type Props = {
    capabilities: Permission;
    configuration: { enabled: boolean; shared_assistant_allowance?: boolean; execution: { reference_cache: boolean; max_additional_attempts: number; initial_retry_seconds: number; provider_concurrency: number }; hard_limits: AiHardLimits; subscription_grants_enabled: boolean; complimentary_grants_enabled: boolean; purchases_enabled: boolean };
    totals: { total_requests: number; execution_retries: number; unknown_requests: number | null; input_tokens: number; output_tokens: number; member_credits: number; cost_usd: number | string };
    providerUsage: ProviderUsage;
    featureLimits: FeatureLimit[];
    initialFeature?: string | null;
    byFeature: FeatureUsage[]; policies: Policy[]; overrides: Override[]; allowances: Allowance[]; audit: Page<Audit> | null; initialTab?: Tab | null; initialReport?: string;
};
type Tab = 'overview' | 'plans' | 'members' | 'reports';
type ApiError = { message?: string; errors?: Record<string, string[]>; code?: string };
type Reconciliation = { wallet_mismatches: { user_id: number }[]; ledger_mismatches: { user_id: number }[]; chat_bucket_mismatches: { id: number; user_id: number }[]; auto_repaired: boolean };
const newGrantReference = () => 'admin-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
const fmt = (value: number | string | null | undefined) => Number(value ?? 0).toLocaleString();
const utcMillis = (value: string) => new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(' ', 'T')}Z`).getTime();
const dateLabel = (value: string | null | undefined) => value ? new Date(utcMillis(value)).toLocaleString() : 'No expiry';
const fromLocal = (value: string) => value ? new Date(value).toISOString() : '';
const localDateTime = (offsetMinutes = 5) => {
    const date = new Date(Date.now() + offsetMinutes * 60_000);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

async function api<T>(path: string, options: { method?: string; data?: unknown } = {}): Promise<T> {
    const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(path), {
        method: options.method ?? 'GET', credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest',
            'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        ...(options.data === undefined ? {} : { body: JSON.stringify(options.data) }),
    });
    const payload = await response.json().catch(() => ({})) as ApiError;
    if (!response.ok) {
        const validation = payload.errors ? Object.entries(payload.errors).map(([field, messages]) => `${field}: ${messages.join(', ')}`).join(' · ') : '';
        throw new Error(validation || payload.message || (payload.code ? aiFailureMessage(payload.code) : undefined) || `Request failed (${response.status}).`);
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

export default function AiUsageManagement({ capabilities, configuration, totals, providerUsage, byFeature, policies, overrides, allowances, audit, featureLimits = [], initialFeature, initialTab, initialReport = 'usage' }: Props) {
    const [tab, setTab] = useState<Tab>(initialFeature ? 'plans' : initialTab ?? (capabilities.credits || capabilities.quotas ? 'plans' : 'overview'));
    const reportView = initialReport;
    const [busy, setBusy] = useState<string | null>(null);
    const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [search, setSearch] = useState('');
    const [candidates, setCandidates] = useState<Member[]>([]);
    const [selected, setSelected] = useState<MemberDetail | null>(null);
    const [override, setOverride] = useState({ feature_scope: 'feature:ask_ai', max_daily: '', max_cycle: '', max_per_conversation: '',
        max_concurrent: '', max_cycle_tokens: '', starts_at_utc: localDateTime(0), ends_at_utc: '', reason: '' });
    const [grant, setGrant] = useState({ credits: '', external_reference: '', expires_at: '', reason: '' });
    const [reconciliation, setReconciliation] = useState<Reconciliation | null>(null);
    const [resolution, setResolution] = useState({ uuid: '', reason: '', confirmed: false });
    const [revokeReasons, setRevokeReasons] = useState<Record<number, string>>({});

    const refresh = () => router.reload({ only: ['totals', 'byFeature', 'policies', 'overrides', 'allowances', 'audit', 'featureLimits', 'providerUsage'] });
    async function act<T>(key: string, action: () => Promise<T>, success: string, after?: () => Promise<void> | void) {
        if (busy) return;
        setBusy(key);
        setNotice(null);
        try {
            await action();
            setNotice({ kind: 'success', text: success });
            if (after) await after();
            if (!['member', 'reconcile'].includes(key)) refresh();
        } catch (error) {
            setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Request failed.' });
        } finally {
            setBusy(null);
        }
    }
    async function loadMember(id: number): Promise<void> {
        const result = await api<MemberDetail>(`/admin/ai/usage-management/members/${id}`);
        if (selected?.member.id !== id) {
            setGrant({ credits: '', external_reference: '', expires_at: '', reason: '' });
            setOverride({ feature_scope: 'feature:ask_ai', max_daily: '', max_cycle: '', max_per_conversation: '', max_concurrent: '', max_cycle_tokens: '', starts_at_utc: localDateTime(0), ends_at_utc: '', reason: '' });
        }
        setSelected(result);
        setResolution({ uuid: '', reason: '', confirmed: false });
    }
    async function findMember(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (search.trim().length < 2 || busy) return;
        setBusy('search'); setNotice(null);
        try {
            const result = await api<{ members: Member[] }>(`/admin/ai/usage-management/members?q=${encodeURIComponent(search.trim())}`);
            setCandidates(result.members);
        } catch (error) { setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Member lookup failed.' }); }
        finally { setBusy(null); }
    }
    const latestPolicies = (['free', 'plus', 'pro'] as const).flatMap(plan => ['feature:pmp', 'feature:ask_ai'].map(scope => {
        const rows = policies.filter(item => item.plan_code === plan && item.feature_scope === scope);
        const active = rows.filter(item => item.enabled && utcMillis(item.active_from_utc) <= Date.now())
            .sort((a, b) => utcMillis(b.active_from_utc) - utcMillis(a.active_from_utc) || b.version - a.version)[0];
        const upcoming = rows.filter(item => utcMillis(item.active_from_utc) > Date.now())
            .sort((a, b) => utcMillis(a.active_from_utc) - utcMillis(b.active_from_utc))[0];
        return { plan, scope, active, upcoming };
    }));
    const latestAllowances = (['plus', 'pro'] as const).map(plan => ({
        plan,
        record: allowances.filter(item => item.plan_code === plan && utcMillis(item.active_from_utc) <= Date.now())
            .sort((a, b) => utcMillis(b.active_from_utc) - utcMillis(a.active_from_utc) || b.version - a.version)[0],
        upcoming: allowances.filter(item => item.plan_code === plan && utcMillis(item.active_from_utc) > Date.now())
            .sort((a, b) => utcMillis(a.active_from_utc) - utcMillis(b.active_from_utc))[0],
    }));
    const allDisabled = !configuration.enabled;

    return <AdminLayout active="/admin/ai/usage-management" title="AI usage management" subtitle="Manage plan credits, member balances and AI usage in one place.">
        <Head title="AI usage management | PMwaypoint" />
        <div className="pm-ai-admin-topline"><div className={`pm-ai-admin-status ${allDisabled ? 'is-warning' : ''}`}>
            {allDisabled ? <AlertTriangle size={17}/> : <ShieldCheck size={17}/>}
            {allDisabled ? 'AI gateway is disabled by server configuration.' : 'AI gateway is enabled. Backend limits are enforced.'}
        </div><button type="button" className="pm-admin-button" onClick={refresh}><RefreshCw size={16}/> Refresh data</button></div>
        {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`pm-admin-notice pm-admin-notice-${notice.kind}`}>
            {notice.kind === 'success' ? <CheckCircle2 size={17}/> : <AlertTriangle size={17}/>} {notice.text}
        </div>}
        <WorkspaceTabs label="AI usage management sections" active={tab} onChange={key=>setTab(key as Tab)} tabs={[
            {key:'overview',label:'Overview'}, {key:'plans',label:'Plan credits & limits'}, {key:'members',label:'Member usage & overrides'}, {key:'reports',label:'Reports & audit'}
        ]}/>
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
            <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Current usage policies</h2><p>Effective versions are enforced server-side. Changes create audited versions; historical usage is preserved.</p></div>
                <div className="pm-ai-admin-table-wrap"><table><thead><tr><th>Plan</th><th>Feature</th><th>Daily / cycle</th><th>Per chat</th><th>Concurrent</th><th>Tokens / cycle</th><th>Next change</th></tr></thead>
                    <tbody>{latestPolicies.map(item => <tr key={`${item.plan}-${item.scope}`}>
                        <td><strong className="pm-ai-admin-capitalize">{item.plan}</strong></td><td>{item.scope === 'feature:pmp' ? 'PMP tutor' : 'Ask AI / Course Assistant'}</td>
                        <td>{item.active ? `${fmt(item.active.max_daily)} / ${fmt(item.active.max_cycle)}` : 'Not configured'}</td>
                        <td>{item.active ? fmt(item.active.max_per_conversation) : '—'}</td><td>{item.active ? fmt(item.active.max_concurrent) : '—'}</td>
                        <td>{item.scope === 'feature:pmp' ? (item.active ? fmt(item.active.max_cycle_tokens) : '—') : 'Not applicable'}</td>
                        <td>{item.upcoming ? dateLabel(item.upcoming.active_from_utc) : '—'}</td>
                    </tr>)}</tbody></table></div>
            </section>
            <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Operating safeguards</h2><p>Limits below are system-wide ceilings, even if an administrator allocates more.</p></div>
                <div className="pm-ai-admin-ceilings">{Object.entries(configuration.hard_limits).map(([key, value]) => <div key={key}><span>{key.replaceAll('_', ' ')}</span><strong>{fmt(value)}</strong></div>)}</div>
                <h3>Central execution policy</h3>
                <div className="pm-ai-admin-ceilings">{[
                    ['Reference caching', configuration.execution.reference_cache ? 'Enabled' : 'Direct reads'],
                    ['Automatic retry', `${configuration.execution.max_additional_attempts} additional attempts at most`],
                    ['Initial local backoff', `${configuration.execution.initial_retry_seconds}s + jitter`],
                    ['Provider concurrency', fmt(configuration.execution.provider_concurrency)],
                    ['Shared assistant wallet', configuration.shared_assistant_allowance ? 'Enabled' : 'Legacy policy'],
                    ['Cooldown and deduplication', 'Always enforced'],
                ].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
                <p className="pm-admin-hint">Retry limits shown apply to centralized request execution, not editorial correction stages. Provider retry delays take precedence.</p>
                <p className="pm-admin-hint">An OpenAI API project spending limit is separate from PMwaypoint member tokens, replies, and credits. No API key or private chat content is displayed here.</p>
            </section>
        </>}
        {tab === 'plans' && <>
            <section className="pm-admin-panel pm-ai-admin-section">
                <div className="pm-ai-admin-section-heading"><h2>Membership AI allocations</h2><p>Set monthly credits for each plan. In shared assistant mode, paid PMP and Course AI use this wallet; hard safety ceilings, concurrency and explicit member overrides still apply.</p></div>
                <p className="pm-admin-hint">Increases top up eligible cycles; decreases affect future allocations only. Existing credits are not removed. Credit purchases: {configuration.purchases_enabled ? 'enabled' : 'disabled by server'}.</p>
                {!capabilities.credits && <p className="pm-admin-hint">Credit-management permission is required to change monthly credits or grant extra credits.</p>}
            </section>
            <div className="pm-ai-admin-plan-grid" aria-label="Separate Plus and Pro AI allocations">
                {latestAllowances.map(({ plan, record, upcoming }) => <section key={plan} className="pm-admin-panel pm-ai-admin-section pm-ai-admin-membership-card">
                    <div className="pm-ai-admin-plan-header"><div><h2 className="pm-ai-admin-plan-name">{plan.toUpperCase()} plan</h2><p>Monthly member allocation</p></div><strong className="pm-ai-admin-credit-total">{record ? fmt(record.monthly_credits) : '—'} <small>credits / month</small></strong></div>
                    {capabilities.credits ? <details className="pm-ai-admin-free-section pm-ai-plan-edit" open={!record}><summary>Edit monthly credits</summary><AiMonthlyCreditEditor plan={plan} complimentaryDefault={configuration.complimentary_grants_enabled} record={record} upcoming={upcoming} busy={busy !== null}
                        onSave={(code, data) => act(`credits-${code}`, () => api('/admin/ai/allowances', { method: 'POST', data }), `${code.toUpperCase()} monthly allowance saved.`)}/></details>
                        : <p className="pm-admin-hint">Monthly credit allocation is read-only or not visible with your permissions.</p>}
                    <div className="pm-ai-admin-section-heading"><h2>Stored reply limits</h2><p>{configuration.shared_assistant_allowance ? 'Shared wallet mode: safety ceilings and explicit overrides apply.' : 'Legacy mode: stored limits apply within safety ceilings.'}</p></div>
                    <div className="pm-ai-admin-table-wrap pm-ai-admin-plan-summary"><table><thead><tr><th>Feature</th><th>Daily</th><th>Cycle</th><th>At once</th></tr></thead>
                        <tbody>{latestPolicies.filter(item => item.plan === plan).map(({ scope, active }) => <tr key={scope}><td>{scope === 'feature:pmp' ? 'PMP tutor' : 'Course / Ask AI'}</td>
                            <td>{active ? fmt(Math.min(active.max_daily, configuration.hard_limits.daily)) : '—'}</td><td>{active ? fmt(Math.min(active.max_cycle, configuration.hard_limits.cycle)) : '—'}</td><td>{active ? fmt(Math.min(active.max_concurrent, configuration.hard_limits.concurrent)) : '—'}</td></tr>)}</tbody></table></div>
                    {capabilities.quotas && <details className="pm-ai-admin-free-section"><summary>Edit reply and token limits</summary>
                        <AiPlanPolicyEditor plan={plan} policies={policies} limits={configuration.hard_limits} busy={busy !== null}
                            onSave={(code: PlanCode, data: Record<string, unknown>) => act(`policy-${code}`, () => api('/admin/ai/chat-limits/policies', { method: 'POST', data }), `${code.toUpperCase()} reply limits saved.`)}/>
                    </details>}
                </section>)}
            </div>
            {capabilities.quotas && <details className="pm-admin-panel pm-ai-admin-section pm-ai-admin-free-section"><summary>Free plan AI limits (optional)</summary>
                <p className="pm-admin-hint">A policy does not grant membership or paid AI access.</p>
                <AiPlanPolicyEditor plan="free" policies={policies} limits={configuration.hard_limits} busy={busy !== null}
                    onSave={(code: PlanCode, data: Record<string, unknown>) => act(`policy-${code}`, () => api('/admin/ai/chat-limits/policies', { method: 'POST', data }), 'Free plan reply limits saved.')}/>
            </details>}
            {capabilities.quotas && <AiFeatureLimitEditor key={initialFeature ?? "all"} initialFeature={initialFeature} rows={featureLimits} busy={busy !== null} onSave={(code, data) => act(`feature-limits-${code}`, () => api(`/admin/ai/usage-management/feature-limits/${code}`, { method: 'PUT', data }), 'AI usage limits saved.')}/>}
            <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Related AI controls</h2><p>Manage refill packages and global provider spending limits.</p></div>
                <div className="pm-ai-admin-related"><Link className="pm-admin-button" href={applicationUrl("/admin/ai/refill-packages")}>Refill packages</Link><Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/budget")}>Provider budgets</Link></div>
            </section>
        </>}
        {tab === 'members' && <>
            {!capabilities.quotas && !capabilities.credits ? <p className="pm-admin-notice pm-admin-notice-error">Member lookup requires AI quota or credit management permission.</p> : <>
                <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>User-based AI usage and allocation</h2><p>Search by name or email to check a member’s balance, grant extra credits or investigate blocked AI requests.</p></div>
                    <form className="pm-ai-admin-search" onSubmit={findMember}><input aria-label="Member name or email" placeholder="Enter at least two characters" minLength={2} maxLength={80} value={search} onChange={e => setSearch(e.target.value)}/>
                        <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy !== null || search.trim().length < 2}><Search size={17}/>{busy === 'search' ? 'Searching…' : 'Find member'}</button></form>
                    {candidates.length > 0 && <div className="pm-ai-admin-results">{candidates.map(member => <button key={member.id} className={selected?.member.id === member.id ? 'is-active' : ''} type="button" disabled={busy !== null || !!grant.external_reference} onClick={() => void act('member', () => loadMember(member.id), `Loaded member #${member.id}.`)}>
                        <UsersRound size={17}/><span><strong>{member.name}</strong><small>{member.email} · ID {member.id}</small></span></button>)}</div>}
                    {search.trim().length >= 2 && candidates.length === 0 && busy !== 'search' && <p className="pm-admin-hint">Select Find member to search, or refine your query if no results appear.</p>}
                </section>
                {selected && <>
                    <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>{selected.member.name} · {selected.plan.toUpperCase()} plan</h2><p>{selected.member.email} · Member #{selected.member.id}</p></div>
                        <div className="pm-ai-admin-ceilings"><div><span>Available credits</span><strong>{fmt(selected.wallet.available)}</strong></div><div><span>Reserved credits</span><strong>{fmt(selected.wallet.reserved)}</strong></div><div><span>Lifetime spent</span><strong>{fmt(selected.wallet.spent_lifetime)}</strong></div></div>
                        {capabilities.credits && <button className="pm-admin-button" type="button" disabled={busy !== null} onClick={()=>void act('sync-allowance',()=>api(`/admin/ai/usage-management/members/${selected.member.id}/sync-allowance`,{method:'POST',data:{}}),'Current approved allowance checked.',()=>loadMember(selected.member.id))}>Apply current plan allowance</button>}
                        <div className="pm-ai-admin-member-usage">
                            {(['pmp', 'ask_ai'] as const).map(feature => { const values = selected.limits[feature]; return <div className="pm-ai-admin-member-feature" key={feature}><h3>{feature === 'pmp' ? 'PMP question tutor' : 'Ask AI / Course Assistant'}</h3>
                                {values.enabled ? <>{values.daily && <UsageMeter title="Daily replies" used={values.daily.used} pending={values.daily.pending} limit={values.daily.limit}/>}
                                    {values.cycle && <UsageMeter title="Cycle replies" used={values.cycle.used} pending={values.cycle.pending} limit={values.cycle.limit}/>}
                                    {values.concurrent && <><UsageMeter title="Simultaneous requests" used={values.concurrent.used} pending={values.concurrent.pending} limit={values.concurrent.limit}/>{Number(values.concurrent.limit) === 0 && <p role="status" className="pm-admin-hint">This feature is blocked by a zero concurrent limit.</p>}</>}
                                    {values.tokens && <><div className="pm-ai-admin-token-summary"><div><span>Allocated</span><strong>{fmt(values.tokens.allocated)}</strong></div><div><span>Used</span><strong>{fmt(values.tokens.used)}</strong></div><div><span>Reserved</span><strong>{fmt(values.tokens.pending)}</strong></div><div><span>Remaining</span><strong>{fmt(values.tokens.remaining)}</strong></div></div><UsageMeter title="Billing-cycle tokens" used={values.tokens.used} pending={values.tokens.pending} limit={values.tokens.allocated}/></>}</>
                                    : <p className="pm-admin-hint">{values.code === 'NOT_ENTITLED' ? 'This member is not currently entitled to use this AI feature. An allocation does not grant membership.' : 'No effective plan policy. Configure an active policy first.'}</p>}</div>; })}
                        </div>
                        <button type="button" className="pm-admin-button" disabled={busy !== null} onClick={() => void act('member', () => loadMember(selected.member.id), 'Member usage refreshed.')}><RefreshCw size={16}/> Refresh member usage</button>
                    </section>
                    {capabilities.quotas && <details className="pm-admin-panel pm-ai-admin-section pm-ai-admin-free-section"><summary>Individual reply and token limits (advanced)</summary><div className="pm-ai-admin-section-heading"><h2>Allocate usage to this member</h2><p>Change this member's own reply or token limits without changing the Plus / Pro plan. An entered number <strong>replaces</strong> the plan limit for that dimension; blank fields keep the plan value. Overlapping active overrides are rejected.</p></div>
                        <form className="pm-ai-admin-form" onSubmit={event => { event.preventDefault(); const limits = Object.fromEntries((['max_daily', 'max_cycle', 'max_per_conversation', 'max_concurrent', 'max_cycle_tokens'] as const)
                            .filter(key => (override.feature_scope === 'feature:pmp' || key !== 'max_cycle_tokens') && override[key].trim() !== '').map(key => [key, Number(override[key])]));
                            void act('override', () => api('/admin/ai/chat-limits/overrides', { method: 'POST', data: {
                                user_id: selected.member.id, feature_scope: override.feature_scope, ...limits,
                                starts_at_utc: fromLocal(override.starts_at_utc), ends_at_utc: override.ends_at_utc ? fromLocal(override.ends_at_utc) : null, reason: override.reason.trim(),
                            } }), 'Member override created and audited.', () => loadMember(selected.member.id));
                        }}>
                            <div className="pm-admin-field-grid">
                                <Field label="AI feature"><AiFeatureSelect value={override.feature_scope as FeatureScope} onChange={next => setOverride(old => ({ ...old, feature_scope: next, ...(next !== 'feature:pmp' ? { max_cycle_tokens: '' } : {}) }))}/></Field>
                                <Field label="Effective from"><input type="datetime-local" required value={override.starts_at_utc} onChange={e => setOverride({ ...override, starts_at_utc: e.target.value })}/></Field>
                                <Field label="Expires at (optional)"><input type="datetime-local" value={override.ends_at_utc} onChange={e => setOverride({ ...override, ends_at_utc: e.target.value })}/></Field>
                                {([['max_daily', 'Daily replies', configuration.hard_limits.daily], ['max_cycle', 'Cycle replies', configuration.hard_limits.cycle],
                                    ['max_per_conversation', 'Replies / chat', configuration.hard_limits.conversation], ['max_concurrent', 'Concurrent requests', configuration.hard_limits.concurrent],
                                    ...(override.feature_scope === 'feature:pmp' ? [['max_cycle_tokens', 'Member tokens per billing cycle (replaces plan value)', configuration.hard_limits.pmp_tokens] as const] : [])] as const)
                                    .map(([key, label, max]) => <Field label={label} key={key}><input type="number" min="0" max={max} step="1" placeholder="Inherit from plan" value={override[key]} onChange={e => setOverride({ ...override, [key]: e.target.value })}/></Field>)}
                            </div>
                            <Field label="Override reason"><textarea required maxLength={500} value={override.reason} onChange={e => setOverride({ ...override, reason: e.target.value })}/></Field>
                            <button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={busy !== null || ![override.max_daily, override.max_cycle, override.max_per_conversation, override.max_concurrent, override.max_cycle_tokens].some(Boolean)}>
                                <Plus size={16}/> {busy === 'override' ? 'Saving…' : 'Create member override'}</button>
                        </form>
                    </details>}
                    {capabilities.credits && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Grant extra AI credits</h2><p>Add up to 100,000 credits to this member’s wallet. This does not change their membership or reply limits.</p></div>
                        <form className="pm-ai-admin-form" onSubmit={event => { event.preventDefault(); const reference = grant.external_reference || newGrantReference(); setGrant(old => ({ ...old, external_reference: reference })); void act('grant', () => api('/admin/ai/credits/grants', { method: 'POST', data: {
                            user_id: selected.member.id, credits: Number(grant.credits), external_reference: reference,
                            expires_at: grant.expires_at ? fromLocal(grant.expires_at) : null, reason: grant.reason.trim(),
                        } }), 'Credit grant recorded; duplicate submissions with the same reference do not issue extra credits.', async () => { setGrant({ credits: '', external_reference: '', expires_at: '', reason: '' }); await loadMember(selected.member.id); }); }}>
                            <div className="pm-admin-field-grid">
                                <Field label="Credits to grant"><input required type="number" min="1" max="100000" readOnly={!!grant.external_reference || busy !== null} value={grant.credits} onChange={e => setGrant({ ...grant, credits: e.target.value })}/></Field>
                                <Field label="Expiry (optional)"><input type="datetime-local" readOnly={!!grant.external_reference || busy !== null} value={grant.expires_at} onChange={e => setGrant({ ...grant, expires_at: e.target.value })}/></Field>
                            </div><Field label="Grant reason"><textarea required maxLength={500} readOnly={!!grant.external_reference || busy !== null} value={grant.reason} onChange={e => setGrant({ ...grant, reason: e.target.value })}/></Field>
                            {grant.external_reference && <p className="pm-admin-hint">Retry reference: {grant.external_reference}. Retry the same grant if the previous request failed. <button type="button" className="pm-admin-button" disabled={busy !== null} onClick={() => { if (window.confirm('Check the recent credit grants first. Discard this reference only if you have verified the previous grant was not applied.')) setGrant(old => ({ ...old, external_reference: ''})); }}>Discard retry reference</button></p>}
                            <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy !== null}><Coins size={17}/> {busy === 'grant' ? 'Granting…' : 'Grant credits'}</button>
                        </form>
                    </section>}
                    {capabilities.credits && <details className="pm-admin-panel pm-ai-admin-section pm-ai-admin-free-section"><summary>Recent credit grants</summary>
                        <div className="pm-ai-admin-table-wrap"><table><thead><tr><th>Source</th><th>Granted</th><th>Available</th><th>Reserved</th><th>Used</th><th>Expiry</th></tr></thead><tbody>
                            {selected.grants.map(g => <tr key={g.id}><td>{g.source.replaceAll('_', ' ')}{g.source === 'admin_adjustment' && <small className="pm-ai-admin-muted">{g.source_ref}</small>}</td><td>{fmt(g.total)}</td><td>{fmt(g.available)}</td><td>{fmt(g.reserved)}</td><td>{fmt(g.consumed)}</td><td>{dateLabel(g.expires_at)}</td></tr>)}
                            {selected.grants.length === 0 && <tr><td colSpan={6}>No grants recorded.</td></tr>}
                        </tbody></table></div></details>}
                    <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Recent AI requests</h2><p>Only request metadata, never private chat messages or prompts.</p></div>
                        <div className="pm-ai-admin-table-wrap"><table><thead><tr><th>Time</th><th>Feature</th><th>Status</th><th>Provider tokens</th><th>Member credits</th><th>Provider cost</th><th>Action</th></tr></thead><tbody>
                            {selected.requests.map(r => <tr key={r.request_uuid}><td>{dateLabel(r.created_at)}</td><td>{r.feature_code}</td><td>{aiStatusMessage(r.status)}{r.error_code && <small className="pm-ai-admin-muted">{aiFailureMessage(r.error_code)}</small>}</td><td>{fmt(Number(r.input_tokens) + Number(r.output_tokens))}</td><td>{fmt(r.final_charge)}</td><td>${Number(r.cost_usd ?? 0).toFixed(5)}</td><td>{capabilities.credits && r.status === 'provider_status_unknown' && <button type="button" className="pm-admin-button" disabled={busy !== null} onClick={() => setResolution({ uuid: r.request_uuid, reason: '', confirmed: false })}>Review hold</button>}</td></tr>)}
                            {selected.requests.length === 0 && <tr><td colSpan={7}>No recent requests.</td></tr>}
                        </tbody></table></div>
                        {resolution.uuid && capabilities.credits && <form className="pm-ai-admin-form" onSubmit={event => { event.preventDefault(); if (!resolution.confirmed) return; void act('resolve', () => api(`/admin/ai/requests/${resolution.uuid}/refund-unknown`, { method: 'POST', data: { reason: resolution.reason.trim(), upstream_reconciled: true } }), 'Request reconciliation recorded.', () => loadMember(selected.member.id)); }}>
                            <h3>Review unresolved provider request</h3>
                            <p className="pm-admin-hint">Request: {resolution.uuid}. Provider reference: {selected.requests.find(r => r.request_uuid === resolution.uuid)?.provider_request_id ?? 'Not available'}. Only release this hold after checking the upstream request and confirming no deliverable is owed. Running or queued requests cannot be refunded here.</p>
                            <Field label="Reconciliation reason"><textarea required minLength={15} maxLength={500} value={resolution.reason} onChange={e => setResolution(old => ({ ...old, reason: e.target.value }))}/></Field>
                            <label className="pm-ai-admin-confirm"><input type="checkbox" required checked={resolution.confirmed} onChange={e => setResolution(old => ({ ...old, confirmed: e.target.checked }))}/> I verified the provider outcome and authorize release of this hold.</label>
                            <div className="pm-ai-admin-related"><button type="button" className="pm-admin-button" onClick={() => setResolution({ uuid: '', reason: '', confirmed: false })}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy !== null || !resolution.confirmed || resolution.reason.trim().length < 15}>Release reconciled hold</button></div>
                        </form>}
                    </section>
                </>}
                {capabilities.quotas && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Recent member overrides</h2><p>Most recent 40; revoke active overrides with an audited reason.</p></div>
                    <div className="pm-ai-admin-table-wrap"><table><thead><tr><th>Member</th><th>Feature</th><th>Status</th><th>Starts</th><th>Expires</th><th>Action</th></tr></thead><tbody>
                        {overrides.map(item => <tr key={item.id}><td>{item.member_name}<small className="pm-ai-admin-muted">{item.member_email}</small></td><td>{item.feature_scope.replace('feature:', '')}</td><td>{item.status}</td><td>{dateLabel(item.starts_at_utc)}</td><td>{dateLabel(item.ends_at_utc)}</td>
                            <td>{item.status === 'active' && <div className="pm-ai-admin-revoke"><input aria-label={`Reason to revoke override ${item.id}`} placeholder="Reason for revocation" maxLength={500} value={revokeReasons[item.id] ?? ''} onChange={e => setRevokeReasons(old => ({ ...old, [item.id]: e.target.value }))}/>
                                <button className="pm-admin-button" type="button" disabled={busy !== null || (revokeReasons[item.id] ?? '').trim().length === 0} onClick={() => void act(`revoke:${item.id}`,
                                    () => api(`/admin/ai/chat-limits/overrides/${item.id}/revoke`, { method: 'POST', data: { reason: revokeReasons[item.id].trim() } }),
                                    'Override revoked.', selected?.member.id === item.user_id ? () => loadMember(item.user_id) : undefined)}>{busy === `revoke:${item.id}` ? 'Revoking…' : 'Revoke'}</button></div>}</td></tr>)}
                        {overrides.length === 0 && <tr><td colSpan={6}>No member overrides.</td></tr>}
                    </tbody></table></div>
                </section>}
            </>}
        </>}
        {tab === 'reports' && <>
            <WorkspaceTabs label="Report sections" active={reportView} tabs={[{key:'usage',label:'Feature usage',icon:'activity',href:'/admin/ai/usage-management?tab=reports&report=usage'},{key:'audit',label:'Audit history',icon:'history',href:'/admin/ai/usage-management?tab=reports&report=audit'},{key:'consistency',label:'Consistency check',icon:'security',href:'/admin/ai/usage-management?tab=reports&report=consistency'}]}/>
            {reportView === 'consistency' && <section className="pm-admin-panel pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h2>Credit and quota consistency</h2><p>Run a read-only check of wallet, credit ledger and reply counters. No balances or requests are modified.</p></div>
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
