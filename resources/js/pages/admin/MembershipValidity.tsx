import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Pencil, Plus, Save, Search } from 'lucide-react';
import { useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { formatAmount } from '@/components/onboarding/SignupPlanCard';

import { CreatePlan, PublishPlan } from '@/components/admin/membership/CatalogControls';
import { MembershipTabs } from '@/components/admin/membership/MembershipTabs';
import { dateLabel, sourceLabel, previewTerm } from '@/components/admin/membership/presentation';
import { durationLabel, planName, type Duration, type SignupPlan, type PaidPlan, type PlanCode } from '@/components/admin/membership/catalog';

type MembershipEvent = { id: number; source: string; action: string; reason: string; actor_id: number | null; created_at: string };
type Member = { id: number; name: string; email: string; plan_code: string | null; revision: number | null; months: number | null; starts_at: string | null; ends_at: string | null; history: MembershipEvent[]; effective_plan: PlanCode; effective_source: string; effective_start: string | null; effective_end: string | null };
type MemberMatch = Pick<Member, 'id' | 'name' | 'email' | 'plan_code' | 'ends_at' | 'effective_plan' | 'effective_source' | 'effective_end'>;
const url = '/admin/membership-validity';
type Filters = { plan_filter: string; source_filter: string; status_filter: string };
const emptyFilters: Filters = {plan_filter:'',source_filter:'',status_filter:''};


function MemberTerm({ member, busy, prices, plans }: { member: Member; busy: boolean; prices: Duration[]; plans: SignupPlan[] }) {
    const hasGrant = !!member.plan_code && member.plan_code !== 'free';
    const assignable = plans.filter(p => p.code !== 'free' && p.active);
    const defaultPlan = assignable.find(p => p.code === member.plan_code)?.code ?? assignable[0]?.code ?? '';
    const [starts, setStarts] = useState('');
    const form = useForm({ action: hasGrant ? 'adjust' : 'grant', plan: defaultPlan, starts_at: '', months: member.months ?? prices.find(p=>p.code===defaultPlan && p.active)?.months ?? 1, restart: !member.starts_at, extend: false, expected_revision: member.revision ?? -1, reason: '' });
    const durations = prices.filter(price => price.code === form.data.plan && price.active && plans.some(p=>p.code===price.code && p.active));
    const mode = form.data.action === 'adjust' ? (form.data.extend ? 'extend' : form.data.restart ? 'restart' : 'keep') : form.data.action;
    const preview = previewTerm(mode, form.data.months, member.starts_at, member.ends_at, mode === 'grant' && starts ? new Date(starts + ':00+06:00') : undefined);
    return <form onSubmit={event => {
        event.preventDefault();
        if (busy || form.processing || !window.confirm(form.data.action === 'revoke' ? 'Revoke this complimentary membership? Paid subscriptions will not change.' : 'Apply this complimentary membership change? Paid subscriptions will not change.')) return;
        form.transform(data => ({...data, ...(data.action !== 'grant' ? {plan: undefined} : {}), starts_at: data.action === 'grant' && starts ? starts + ':00+06:00' : null}));
        form.put(applicationUrl(`${url}/members/${member.id}`), { preserveScroll: true });
    }} className="pm-admin-field-grid pm-validity-edit-form">
        <div className="pm-course-admin-wide pm-validity-member-summary">
            <div><strong>{member.name}</strong><small>{member.email}</small></div>
            <span className="pm-course-admin-status">{planName(member.effective_plan, plans)} · {sourceLabel(member.effective_source)}</span>
            <dl className="pm-validity-term-details"><div><dt>Effective start</dt><dd>{dateLabel(member.effective_start)}</dd></div><div><dt>Effective end</dt><dd>{dateLabel(member.effective_end)}</dd></div></dl>
            <span className="pm-course-admin-status">{hasGrant ? `${planName(member.plan_code ?? 'free', plans)} · Complimentary record` : 'No complimentary term'}</span>
            <dl className="pm-validity-term-details"><div><dt>Activated</dt><dd>{dateLabel(member.starts_at)}</dd></div><div><dt>Expires</dt><dd>{dateLabel(member.ends_at)}</dd></div><div><dt>Validity</dt><dd>{member.months ? durationLabel(member.months) : 'Not recorded'}</dd></div></dl>
            <small>Dates shown in Bangladesh time. Paid subscriptions take priority and are not modified here.</small>
        </div>
        <div className="pm-admin-field"><label htmlFor="member-term-start">Membership action</label><PMDropdown id="member-term-start" disabled={busy || form.processing} required value={mode} placeholder="Choose action" options={[{value:'grant', label:hasGrant ? 'Grant / change plan' : 'Grant complimentary plan'}, {value:'extend', label:'Renew / extend membership', disabled:!hasGrant}, {value:'keep', label:'Adjust original term', disabled:!hasGrant || !member.starts_at}, {value:'restart', label:'Start a new term today', disabled:!hasGrant}, {value:'revoke', label:'Revoke complimentary access', disabled:!hasGrant}]} onValueChange={value => form.setData({...form.data, action: value === 'grant' || value === 'revoke' ? value : 'adjust', restart: value === 'restart', extend: value === 'extend', months: value === 'extend' ? 1 : value === 'grant' ? durations[0]?.months ?? 1 : member.months ?? 1})}/></div>
        {form.data.action === 'grant' && <div className="pm-admin-field"><label htmlFor="grant-plan">Complimentary plan</label><PMDropdown id="grant-plan" disabled={busy || form.processing} placeholder="Choose plan" value={form.data.plan} options={plans.filter(p=>p.code!=='free' && p.active).map(p=>({value:p.code,label:p.name}))} onValueChange={value => form.setData({...form.data, plan:value, months:prices.find(p=>p.code===value && p.active)?.months ?? 1})}/>{form.errors.plan && <small className="pm-admin-error">{form.errors.plan}</small>}</div>}
        {form.data.action === 'grant' ? <div className="pm-admin-field"><label htmlFor="grant-duration">Duration</label><PMDropdown id="grant-duration" disabled={busy || form.processing} placeholder="Choose duration" value={String(form.data.months)} options={durations.map(p=>({value:String(p.months),label:durationLabel(p.months)}))} onValueChange={value=>form.setData('months',Number(value))}/></div> : form.data.action !== 'revoke' && <label className="pm-admin-field"><span>{form.data.extend ? 'Additional months' : 'Validity (months)'}</span><input type="number" min={1} max={60} disabled={busy || form.processing} required value={form.data.months || ''} onChange={event => form.setData('months', Number(event.target.value))}/></label>}
        {mode === 'grant' && !hasGrant && <label className="pm-admin-field"><span>Start (Bangladesh time, optional)</span><input type="datetime-local" disabled={busy || form.processing} value={starts} onChange={e => setStarts(e.target.value)}/><small>Leave blank to start now.</small></label>}
        {preview && <p className="pm-course-admin-wide pm-admin-hint">Estimated complimentary term: {dateLabel(preview.start)} – {dateLabel(preview.end)}. Server validates the final dates.</p>}
        {busy && <p className="pm-course-admin-wide pm-admin-hint">Editing is unavailable for your permissions or current grant settings.</p>}
        <label className="pm-admin-field pm-course-admin-wide"><span>Reason for change (required)</span><textarea disabled={busy || form.processing} required maxLength={500} rows={2} value={form.data.reason} onChange={event=>form.setData('reason',event.target.value)}/>{!busy && !form.data.reason.trim() && <small className="pm-admin-error" role="alert">⚠ Fill in the reason for change to save this membership.</small>}</label>
        {Object.entries(form.errors).map(([key,error])=><small key={key} className="pm-admin-error pm-course-admin-wide" role="alert">{error}</small>)}
        <div className="pm-course-admin-wide"><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={busy || form.processing || !form.data.reason.trim() || (form.data.action === 'grant' && !durations.some(p=>p.months===form.data.months))}><Save size={16}/>{form.processing ? 'Saving…' : form.data.action === 'revoke' ? 'Revoke access' : 'Save membership'}</button></div>
        {member.history.length > 0 && <details className="pm-course-admin-wide"><summary>Recent membership history (up to 20 changes)</summary><div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>Date</th><th>Source</th><th>Action</th><th>Reason</th></tr></thead><tbody>{member.history.map(entry=><tr key={entry.id}><td>{dateLabel(entry.created_at)}</td><td>{entry.source}</td><td>{entry.action}</td><td>{entry.reason}</td></tr>)}</tbody></table></div></details>}
    </form>;
}

function SignupPlanEditor({ plan, disabled }: { plan: SignupPlan; disabled: boolean }) {
    const form = useForm({ name: plan.name, benefits: plan.benefits ?? [], signup_badge: plan.signup_badge ?? '', signup_visible: plan.code === 'free' || plan.signup_visible, expected_revision: plan.catalog_revision ?? 0 });
    return <form className="pm-admin-field-grid" onSubmit={event => { event.preventDefault(); if (disabled) return; form.put(applicationUrl(`${url}/signup-plans/${plan.code}`), { preserveScroll: true }); }}>
        <label className="pm-admin-field"><span>Display name</span><input required maxLength={40} value={form.data.name} onChange={event => form.setData('name', event.target.value)}/>{form.errors.name && <small className="pm-admin-error">{form.errors.name}</small>}</label>
        <label className="pm-admin-field"><span>Card badge (optional)</span><input maxLength={40} value={form.data.signup_badge} onChange={event => form.setData('signup_badge', event.target.value)}/>{form.errors.signup_badge && <small className="pm-admin-error">{form.errors.signup_badge}</small>}</label>
        <label className="pm-admin-field pm-course-admin-wide"><span>Benefits (one per line, up to 12)</span><textarea rows={5} value={form.data.benefits.join('\n')} onChange={event => form.setData('benefits', event.target.value.split('\n'))}/>{Object.entries(form.errors).filter(([key]) => key === 'benefits' || key.startsWith('benefits.')).map(([key, error]) => <small key={key} className="pm-admin-error">{error}</small>)}</label>
        <label className="pm-course-admin-publish"><input type="checkbox" checked={form.data.signup_visible} disabled={plan.code === 'free'} onChange={event => form.setData('signup_visible', event.target.checked)}/> Show on Choose Plan signup screen</label>
        {form.errors.signup_visible && <small className="pm-admin-error">{form.errors.signup_visible}</small>}
        {form.errors.expected_revision && <small role="alert" className="pm-admin-error">{form.errors.expected_revision}</small>}
        {!plan.active && <p className="pm-course-admin-wide" role="status">This plan is globally inactive and will not appear until active.</p>}
        <div className="pm-course-admin-wide"><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={disabled || form.processing}><Save size={16}/>{form.processing ? 'Saving…' : 'Save signup plan'}</button></div>
    </form>;
}

export default function MembershipValidity({ prices, signupPlans, member, memberId, memberMatches, search, complimentaryEnabled, complimentaryHonoured, adminGrantsEnabled, view = 'combined', filters = emptyFilters, nextMemberId = null, nextMemberName = null, afterId = 0, afterName = '', allowances = null }: { prices: Duration[]; signupPlans: SignupPlan[]; member: Member | null; memberId: number | null; memberMatches: MemberMatch[]; search: string; complimentaryEnabled: boolean; complimentaryHonoured: boolean; adminGrantsEnabled: boolean; view?: 'plans' | 'members' | 'combined'; filters?: Filters; nextMemberId?: number | null; nextMemberName?: string | null; afterId?: number; afterName?: string; allowances?: Record<string,number> | null }) {
    const { can } = useAdminAccess();
    const canManage = can('membership.manage');
    const canAssign = can('membership.assign');
    const { flash, errors } = usePage<{ flash?: {status?: string}; errors: Record<string, string> }>().props;
    const [lookup, setLookup] = useState(search);
    const [filterValues, setFilterValues] = useState(filters);
    const hasSearch = search !== '' || Object.values(filters).some(Boolean);
    const canSearch = lookup.trim().length >= 2 || /^\d+$/.test(lookup.trim()) || Object.values(filterValues).some(Boolean);
    const title = view === 'plans' ? 'Plans & pricing' : view === 'members' ? 'Member memberships' : 'Signup plans & validity';
    const [looking, setLooking] = useState(false);
    const [selectedPlan, setSelectedPlan] = useState<string>(signupPlans[0]?.code ?? 'free');
    const selected = signupPlans.find(plan => plan.code === selectedPlan);
    const termPlans = signupPlans.filter(p=>p.code !== 'free');
    const [durationPlan, setDurationPlan] = useState<PaidPlan>(termPlans[0]?.code ?? '');
    const [editor, setEditor] = useState<'add' | 'edit' | null>(null);
    const [priceInput, setPriceInput] = useState('');
    const rows = prices.filter((row): row is Duration & { code: PaidPlan } => row.code === durationPlan);
    const form = useForm<{plan: PaidPlan; months: number; amount_minor: number; active: boolean; expected_revision: number}>({ expected_revision: 0, plan: durationPlan, months: 1, amount_minor: 0, active: true });
    const openEditor = (row?: Duration & { code: PaidPlan }) => {
        form.clearErrors();
        setPriceInput(row ? (row.amount_minor / 100).toFixed(2) : '');
        const expected_revision = signupPlans.find(p=>p.code === durationPlan)?.catalog_revision ?? 0;
        form.setData(row ? { expected_revision, plan: row.code, months: row.months, amount_minor: row.amount_minor, active: Boolean(row.active) } : { expected_revision, plan: durationPlan, months: 0, amount_minor: 0, active: true });
        setEditor(row ? 'edit' : 'add');
    };
    const alreadyExists = editor === 'add' && rows.some(row => row.months === form.data.months);
    const visitMember = (id?: number, after?: number, name?: string) => {
        const query = id || after !== undefined ? { q: search, ...filters } : { q: lookup.trim(), ...filterValues };
        router.get(applicationUrl(url), { ...query, view: view === 'combined' ? undefined : view, ...(id ? {member_id:id, after_id: afterId || undefined, after_name: afterId ? afterName : undefined} : after ? {after_id:after, after_name:name} : {}) }, {
            only: id ? ['member', 'memberId', 'errors'] : ['member', 'memberId', 'memberMatches', 'search', 'errors', 'filters', 'afterId', 'afterName', 'nextMemberId', 'nextMemberName'],
            preserveScroll: true, preserveState: true, replace: true,
            onStart: () => setLooking(true), onFinish: () => setLooking(false),
        });
    };
    return <AdminLayout active={view === 'combined' ? url : `${url}?view=${view}`} title={title} subtitle="Manage membership catalog and valid complimentary terms." breadcrumb={['Membership & billing', title]}>
        <Head title={`${title} | PMwaypoint Admin`}/>
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status">{flash.status}</p>}
        <div className="pm-course-admin-editor pm-validity-admin">
            {view !== 'members' && <>
            <section className="pm-admin-panel pm-course-admin-section">
                {canManage && <CreatePlan plans={signupPlans} onCreated={code=>{setSelectedPlan(code); setDurationPlan(code); setEditor(null);}}/>}
                <h2>Choose Plan screen</h2><p>Edit the signup plan cards. Names and benefits use the shared membership catalog; badges and visibility apply only to signup. Free remains available as the fallback.</p>
                <div className="pm-admin-field"><label htmlFor="signup-plan-editor">Plan card</label><PMDropdown id="signup-plan-editor" value={selectedPlan} required placeholder="Choose plan card" options={signupPlans.map(plan => ({value: plan.code, label: `${plan.name} (${plan.code.toUpperCase()})`}))} onValueChange={code=>{setSelectedPlan(code); if(code!=='free') setDurationPlan(code); setEditor(null);}}/></div>
                {selected && <SignupPlanEditor key={`${selected.code}-${selected.catalog_revision}-${selected.active}-${selected.signup_visible}-${selected.name}-${selected.signup_badge}-${JSON.stringify(selected.benefits)}`} plan={selected} disabled={!canManage}/>}
                {selected && <PublishPlan key={`${selected.code}-${selected.catalog_revision}`} plan={selected}/>}
                {selected && allowances && <p>AI credit allowance: <strong>{(allowances[selected.code] ?? 0).toLocaleString()} {selected.code === 'free' ? 'once' : 'per month'}</strong>{can('ai_usage.view') && <> · <Link href={applicationUrl('/admin/ai/usage-management?tab=plans')}>Manage AI allowances</Link></>}</p>}
                {!complimentaryEnabled && <p role="status">When complimentary signup and checkout are disabled, paid plans are previews only.</p>}
            </section>
            <section className="pm-admin-panel pm-course-admin-section">
                <div className="pm-course-admin-heading"><div><h2>Signup durations</h2><p>Manage available terms and prices for new signups. Existing membership terms are unchanged.</p></div><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={!canManage || !durationPlan || form.processing || editor !== null} onClick={() => openEditor()}><Plus size={16}/> Add duration</button></div>
                <MembershipTabs<PaidPlan> options={termPlans.map(p => ({ value: p.code, label: p.name, icon: 'plans' }))} value={durationPlan} onChange={setDurationPlan} label="Membership plan" disabled={editor !== null || form.processing}/>
                {editor && <form className="pm-admin-field-grid pm-validity-edit-form" onSubmit={event => { event.preventDefault(); if (canManage && !alreadyExists) form.put(applicationUrl(`${url}/durations`), { preserveScroll: true, onSuccess: () => setEditor(null) }); }}>
                    <div className="pm-course-admin-wide pm-course-admin-heading"><div><h3>{editor === 'edit' ? `Edit ${durationLabel(form.data.months)}` : 'Add duration'} · {planName(durationPlan, signupPlans)}</h3><p>{editor === 'edit' ? 'Update the price or availability of this duration.' : 'Choose a new duration for this plan.'}</p></div></div>
                    <label className="pm-admin-field"><span>Duration (months)</span><input type="number" min={1} max={60} required readOnly={editor === 'edit'} value={form.data.months || ''} onChange={event => form.setData('months', Number(event.target.value))}/>{alreadyExists && <small className="pm-admin-error" role="alert">This duration already exists. Cancel and edit its row instead.</small>}{form.errors.months && <small className="pm-admin-error">{form.errors.months}</small>}</label>
                    <label className="pm-admin-field"><span>Total price (BDT; 0 = grant-only)</span><input type="number" min="0" max="1000000" step="0.01" required value={priceInput} onChange={event => { setPriceInput(event.target.value); form.setData('amount_minor', Math.round(Number(event.target.value) * 100)); }}/>{form.errors.amount_minor && <small className="pm-admin-error">{form.errors.amount_minor}</small>}</label>
                    <label className="pm-course-admin-publish pm-course-admin-wide"><input type="checkbox" checked={form.data.active} onChange={event => form.setData('active', event.target.checked)}/> Available for new terms</label>
                    {form.errors.expected_revision && <small className="pm-admin-error" role="alert">{form.errors.expected_revision}</small>}{form.errors.active && <small className="pm-admin-error">{form.errors.active}</small>}{form.errors.plan && <small className="pm-admin-error">{form.errors.plan}</small>}
                    <div className="pm-course-admin-wide pm-admin-editor-actions"><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={form.processing || alreadyExists}><Save size={16}/>{form.processing ? 'Saving…' : editor === 'edit' ? 'Save changes' : 'Add duration'}</button><button type="button" className="pm-admin-button" disabled={form.processing} onClick={() => { form.clearErrors(); setEditor(null); }}>Cancel</button></div>
                </form>}
                <div className="pm-course-admin-table-scroll" role="region" aria-label="Membership durations" tabIndex={0}><table className="pm-course-admin-table"><thead><tr><th scope="col">Validity</th><th scope="col">Total price</th><th scope="col">Signup availability</th><th scope="col">Action</th></tr></thead><tbody>{rows.map(row => <tr key={`${row.code}-${row.months}`}><td><strong>{durationLabel(row.months)}</strong></td><td>{formatAmount(row.amount_minor, row.currency)}</td><td><span className={`pm-course-admin-status ${row.active ? 'is-published' : ''}`}>{row.active ? (row.amount_minor === 0 ? 'Admin grant only' : 'Available') : 'Disabled'}</span></td><td><button type="button" className="pm-admin-button" disabled={!canManage || editor !== null || form.processing} onClick={() => openEditor(row)} aria-label={`Edit ${durationLabel(row.months)}`}><Pencil size={14}/> Edit</button></td></tr>)}{rows.length === 0 && <tr><td colSpan={4}>No durations configured. Select Add duration to create one.</td></tr>}</tbody></table></div>
            </section>
            </>}
            {view !== 'plans' && <section className="pm-admin-panel pm-course-admin-section">
                <div className="pm-course-admin-heading"><div><h2>Existing member validity</h2><p>Find any member and grant, extend or revoke complimentary access. Paid subscriptions are not changed.</p></div></div>
                {!complimentaryHonoured && <p role="status">Complimentary access is suspended. Existing terms are temporarily unavailable.</p>}
                {!adminGrantsEnabled && <p role="status">Complimentary membership validity editing is disabled.</p>}
                <form className="pm-validity-search" onSubmit={event => { event.preventDefault(); if (canSearch && !looking) visitMember(); }}>
                    <label className="pm-admin-field"><span>Member name or email / ID</span><input type="search" maxLength={80} value={lookup} placeholder="Search by name, email or ID" onChange={event => setLookup(event.target.value)}/>{errors.q && <small className="pm-admin-error" role="alert">{errors.q}</small>}</label><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={looking || !canSearch}><Search size={16}/>{looking ? 'Loading…' : 'Search members'}</button>
                </form>
                <div className="pm-admin-field-grid">
                    {([
                        {key:'plan_filter',label:'Effective plan',options:[{value:'',label:'All plans'}, ...signupPlans.map(p=>({value:p.code,label:p.name}))]},
                        {key:'source_filter',label:'Source',options:[{value:'',label:'All sources'},{value:'subscription',label:'Paid'},{value:'complimentary',label:'Complimentary'},{value:'none',label:'Default'}]},
                        {key:'status_filter',label:'Term status',options:[{value:'',label:'All terms'},{value:'current',label:'Active term'},{value:'expiring',label:'Expiring within 7 days'},{value:'none',label:'No current paid or complimentary term'}]},
                    ] as const).map(filter=><div className="pm-admin-field" key={filter.key}><label htmlFor={filter.key}>{filter.label}</label><PMDropdown id={filter.key} value={filterValues[filter.key]} placeholder={filter.options[0].label} options={[...filter.options]} onValueChange={value=>setFilterValues(old=>({...old,[filter.key]:value}))}/></div>)}
                    <div><button className="pm-admin-button" disabled={!canSearch || looking} onClick={()=>visitMember()}>Apply filters</button></div>
                </div>
                {hasSearch && <div aria-live="polite" className="pm-admin-hint">{`${memberMatches.length} matching member${memberMatches.length === 1 ? '' : 's'} on this page.`}</div>}
                {memberMatches.length > 0 && <div className="pm-course-admin-table-scroll" role="region" aria-label="Matching members" tabIndex={0}><table className="pm-course-admin-table"><thead><tr><th scope="col">Member</th><th scope="col">Effective membership</th><th scope="col">Expires</th><th scope="col">Action</th></tr></thead><tbody>{memberMatches.map(candidate => <tr key={candidate.id}><td><strong>{candidate.name}</strong><small>{candidate.email}</small></td><td><span className="pm-course-admin-status">{planName(candidate.id === member?.id ? member.effective_plan : candidate.effective_plan, signupPlans)} · {sourceLabel(candidate.id === member?.id ? member.effective_source : candidate.effective_source)}</span></td><td>{dateLabel(candidate.id === member?.id ? member.effective_end : candidate.effective_end)}</td><td><button type="button" className="pm-admin-button" disabled={looking || candidate.id === member?.id} onClick={() => visitMember(candidate.id)} aria-label={`Manage validity for ${candidate.name}`}>{candidate.id === member?.id ? 'Selected' : 'Manage'}</button></td></tr>)}</tbody></table></div>}
                {hasSearch && memberMatches.length === 0 && <p className="pm-admin-hint">No eligible members found. Try another name or email.</p>}
                {(nextMemberId !== null || afterId > 0) && <div className="pm-admin-editor-actions"><button type="button" className="pm-admin-button" disabled={looking || afterId === 0} onClick={()=>visitMember(undefined,0)}>First page</button><button type="button" className="pm-admin-button" disabled={looking || nextMemberId === null} onClick={()=>visitMember(undefined,nextMemberId ?? undefined,nextMemberName ?? undefined)}>Next page</button></div>}
                {member ? <MemberTerm key={`${member.id}-${member.revision}`} member={member} prices={prices} plans={signupPlans} busy={looking || !adminGrantsEnabled || !canAssign}/> : memberId ? <p role="status">Member not found.</p> : null}
            </section>}
        </div>
    </AdminLayout>;
}
