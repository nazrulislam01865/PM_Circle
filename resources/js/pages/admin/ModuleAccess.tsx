import { useAdminAccess } from '@/lib/admin-access';
import { useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { PlanSummaryCards } from '@/components/admin/membership/PlanSummaryCards';
import { MembershipTabs } from '@/components/admin/membership/MembershipTabs';
import { planCodes as legacyCodes, planName, type Duration, type SignupPlan } from '@/components/admin/membership/catalog';
import { AccessMatrix, describe, type Feature, type Matrix, type Value } from '@/components/admin/module-access/AccessMatrix';
import { canSeeRequestAllowances, requestAllowanceDestination } from '@/components/admin/ai/workspace-navigation';

type Props = { initialFeature?: 'lesson_ai' | null; planCodes?: string[]; definitions: Feature[]; baseline: Matrix; published: Matrix | null; draft: Matrix | null; revision: number; allowanceRevision: string; prices: Duration[]; signupPlans: SignupPlan[]; history: {revision:number; actor_id:number | null; source:string; created_at:string; matrix:Matrix | null}[] };
const path = '/admin/module-access';

export default function ModuleAccess({ initialFeature = null, planCodes = [...legacyCodes], definitions, baseline, published, draft, revision, allowanceRevision, prices, signupPlans, history = [] }: Props) {
    const { can } = useAdminAccess();
    const canManage = can('member_access.manage');
    const [matrix, setMatrix] = useState<Matrix>(() => structuredClone(draft ?? published ?? baseline));
    // Keep the revision attached to the snapshot being edited, even after a validation redirect.
    const [editCodes, setEditCodes] = useState(planCodes);
    const [editRevision, setEditRevision] = useState(revision);
    const [editAllowanceRevision, setEditAllowanceRevision] = useState(allowanceRevision);
    const [group, setGroup] = useState('All modules');
    const [search, setSearch] = useState(() => definitions.find(feature => feature.key === initialFeature)?.name ?? '');
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(false);
    const reference = published ?? baseline;
    const changed = definitions.some(f => f.key !== 'tokens' && JSON.stringify(matrix[f.key]) !== JSON.stringify(reference[f.key]));
    const listChanged = JSON.stringify(editCodes) !== JSON.stringify(planCodes);
    const differences = listChanged ? [] : definitions.flatMap(f=>f.key === 'tokens' ? [] : planCodes.flatMap((code,i)=>JSON.stringify(matrix[f.key][i]) === JSON.stringify(reference[f.key][i]) ? [] : [{key:`${f.key}-${code}`,feature:f.name,plan:planName(code,signupPlans),before:describe(f,reference[f.key][i],i),after:describe(f,matrix[f.key][i],i)}]));
    const stale = listChanged || editRevision !== revision || editAllowanceRevision !== allowanceRevision;
    const groupIcons: Record<string, string> = {'All modules': 'all', 'Community & profile': 'community', 'Courses & learning': 'learning', 'Exam practice & challenges': 'exams', 'Career & events': 'career', 'AI tokens & support': 'ai-support', 'Release access': 'exams'};
    const groups = ['All modules', ...new Set(definitions.map(f => f.group))];
    const term = search.trim().toLowerCase();
    const filtered = definitions.filter(f => (group === 'All modules' || group === f.group) && `${f.name} ${f.detail}`.toLowerCase().includes(term));

    function change(key: string, index: number, value: Value) {
        setMatrix(old => ({ ...old, [key]: old[key].map((v, i) => i === index ? value : v) }));
        setNotice('');
    }

    function cancel() {
        setMatrix(structuredClone(draft ?? reference));
        setPreview(false);
        setEditCodes(planCodes);
        setEditRevision(revision);
        setEditAllowanceRevision(allowanceRevision);
        setNotice('');
        setError('');
    }

    function save(action: 'draft' | 'publish') {
        if (!canManage || busy || stale || (!changed && published && !draft)) return;
        if (action === 'publish' && !window.confirm('Publish this membership access policy? It affects member permissions immediately.')) return;
        setBusy(true);
        setError('');
        setNotice('');
        router.put(applicationUrl(path), { revision: editRevision, allowance_revision: editAllowanceRevision, action, matrix, plan_codes: editCodes }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: page => {
                const saved = page.props as unknown as Props;
                setMatrix(structuredClone(saved.draft ?? saved.published ?? matrix));
                setPreview(false);
                setEditCodes(saved.planCodes ?? [...legacyCodes]);
                setEditRevision(saved.revision);
                setEditAllowanceRevision(saved.allowanceRevision);
                setNotice(action === 'draft' ? 'Draft saved; live permissions are unchanged.' : 'Membership access published.');
            },
            onError: errors => setError(Object.values(errors)[0] || 'Unable to save settings. Try again.'),
            onFinish: () => setBusy(false),
        });
    }

    return <AdminLayout title="Module access" active={path} breadcrumb={['Membership & billing', 'Module access']}>
        <div className="pm-module-access">
            <PlanSummaryCards prices={prices} signupPlans={signupPlans} matrix={matrix} codes={editCodes}/>
            <section className="pm-admin-panel pm-module-panel">
                <div className="pm-module-toolbar">
                    <h2>Feature permissions</h2>
                    <div className="pm-admin-field pm-module-search">
                        <Input type="search" placeholder="Search features" aria-label="Search features" value={search} onChange={e => setSearch(e.target.value)}/>
                    </div>
                </div>
                <div className="pm-admin-hint">
                    <strong>Grant access by membership plan.</strong> Choose the permitted features for each catalog plan.
                    Features restricted during this release require their explicit release opt-in as well as the feature's existing permissions and enabled module.
                    Publishing updates access only; it does not enable checkout, change a member's subscription or grant AI credits.
                    {canSeeRequestAllowances(can) && <> Set daily, weekly or monthly AI requests and individual limits separately in <Link href={applicationUrl(requestAllowanceDestination.href)}>Request allowances</Link>.</>}
                </div>
                <MembershipTabs options={groups.map(g => ({ value: g, label: g, icon: groupIcons[g] }))} value={group} onChange={setGroup} label="Filter modules" disabled={busy}/>
                <AccessMatrix planNames={editCodes.map(code => planName(code, signupPlans))} features={filtered} matrix={matrix} change={change} disabled={!canManage || busy || stale}/>
            </section>
            <section className="pm-admin-panel pm-course-admin-section"><div className="pm-course-admin-heading"><div><h2>Publication preview</h2><p>{published ? 'Compare changes against the current published policy.' : 'No policy published yet. Baseline defaults are shown for comparison; legacy behavior stays live until first publication.'} {draft && 'A saved draft is available.'}</p></div><Button variant="outline" className="pm-admin-button" onClick={()=>setPreview(value=>!value)}>{preview ? 'Hide preview' : `Preview ${differences.length} changes`}</Button></div>
                {preview && <div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>Feature</th><th>Plan</th><th>Before</th><th>After</th></tr></thead><tbody>{differences.map(diff=><tr key={diff.key}><td>{diff.feature}</td><td>{diff.plan}</td><td>{diff.before}</td><td>{diff.after}</td></tr>)}{!differences.length && <tr><td colSpan={4}>No permission changes.</td></tr>}</tbody></table></div>}
            </section>
            <section className="pm-admin-panel pm-course-admin-section"><h2>Publication history</h2><p>Most recent 20 published snapshots. Loading a revision only prepares a new edit; nothing changes until you publish. AI allowances always use current central configuration.</p><div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>Revision</th><th>Recorded</th><th>Actor</th><th>Action</th></tr></thead><tbody>{history.map(row=><tr key={row.revision}><td>{row.revision}{row.source === 'baseline' && ' · Baseline'}</td><td>{row.created_at}</td><td>{row.actor_id ?? 'Not recorded'}</td><td><Button variant="outline" className="pm-admin-button" disabled={!canManage || busy || stale || !row.matrix} onClick={()=>{if(row.matrix){setMatrix(structuredClone(row.matrix));setPreview(true);setNotice(`Revision ${row.revision} loaded for review.`);}}}>Load for review</Button></td></tr>)}{!history.length && <tr><td colSpan={4}>No publication history yet.</td></tr>}</tbody></table></div></section>
            <footer className="pm-admin-panel pm-course-admin-savebar pm-module-footer">
                <div aria-live="polite">
                    {notice && <small role="status">{notice}</small>}
                    {error && <small className="pm-admin-error" role="alert">{error}</small>}
                    {stale && <small className="pm-admin-error" role="alert">Settings changed in another session. Select Cancel to load the latest saved values.</small>}
                </div>
                <div className="pm-admin-editor-actions pm-module-actions">
                    <Button variant="outline" className="pm-admin-button" type="button" disabled={busy || (!changed && !draft && !stale && !error)} onClick={cancel}>Cancel</Button>
                    <Button variant="outline" className="pm-admin-button" type="button" disabled={!canManage || busy || stale || (!changed && !!published && !draft)} onClick={()=>save('draft')}>Save draft</Button>
                    <Button className="pm-admin-button pm-admin-button-primary" type="button" disabled={!canManage || busy || stale || (!changed && !!published && !draft)} onClick={()=>save('publish')}>{busy ? 'Saving…' : 'Publish policy'}</Button>
                </div>
            </footer>
        </div>
    </AdminLayout>;
}
