import { useState } from 'react';
import { router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { PlanSummaryCards } from '@/components/admin/membership/PlanSummaryCards';
import { MembershipTabs } from '@/components/admin/membership/MembershipTabs';
import { planCodes, planName, type Duration, type SignupPlan } from '@/components/admin/membership/catalog';
import { AccessMatrix, type Feature, type Matrix, type Value } from '@/components/admin/module-access/AccessMatrix';

type Props = { definitions: Feature[]; baseline: Matrix; published: Matrix | null; draft: Matrix | null; revision: number; allowanceRevision: string; prices: Duration[]; signupPlans: SignupPlan[] };
const path = '/admin/module-access';

export default function ModuleAccess({ definitions, baseline, published, draft, revision, allowanceRevision, prices, signupPlans }: Props) {
    const [matrix, setMatrix] = useState<Matrix>(() => structuredClone(published ?? baseline));
    // Keep the revision attached to the snapshot being edited, even after a validation redirect.
    const [editRevision, setEditRevision] = useState(revision);
    const [editAllowanceRevision, setEditAllowanceRevision] = useState(allowanceRevision);
    const [group, setGroup] = useState('All modules');
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const reference = published ?? baseline;
    const changed = definitions.some(f => JSON.stringify(matrix[f.key]) !== JSON.stringify(reference[f.key]));
    const stale = editRevision !== revision || editAllowanceRevision !== allowanceRevision;
    const groupIcons: Record<string, string> = {'All modules': 'all', 'Community & profile': 'community', 'Courses & learning': 'learning', 'Exam practice & challenges': 'exams', 'Career & events': 'career', 'AI tokens & support': 'ai-support'};
    const groups = ['All modules', ...new Set(definitions.map(f => f.group))];
    const term = search.trim().toLowerCase();
    const filtered = definitions.filter(f => (group === 'All modules' || group === f.group) && `${f.name} ${f.detail}`.toLowerCase().includes(term));

    function change(key: string, index: number, value: Value) {
        setMatrix(old => ({ ...old, [key]: old[key].map((v, i) => i === index ? value : v) }));
        setNotice('');
    }

    function cancel() {
        setMatrix(structuredClone(reference));
        setEditRevision(revision);
        setEditAllowanceRevision(allowanceRevision);
        setNotice('');
        setError('');
    }

    function save() {
        if (busy || stale || (!changed && published && !draft)) return;
        setBusy(true);
        setError('');
        setNotice('');
        router.put(applicationUrl(path), { revision: editRevision, allowance_revision: editAllowanceRevision, action: 'publish', matrix }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: page => {
                const saved = page.props as unknown as Props;
                setMatrix(structuredClone(saved.published ?? matrix));
                setEditRevision(saved.revision);
                setEditAllowanceRevision(saved.allowanceRevision);
                setNotice('Membership access saved.');
            },
            onError: errors => setError(Object.values(errors)[0] || 'Unable to save settings. Try again.'),
            onFinish: () => setBusy(false),
        });
    }

    return <AdminLayout title="Module access" active={path} breadcrumb={['Membership & billing', 'Module access']}>
        <div className="pm-module-access">
            <PlanSummaryCards prices={prices} signupPlans={signupPlans} matrix={matrix}/>
            <section className="pm-admin-panel pm-module-panel">
                <div className="pm-module-toolbar">
                    <h2>Feature permissions</h2>
                    <div className="pm-admin-field pm-module-search">
                        <Input type="search" placeholder="Search features" aria-label="Search features" value={search} onChange={e => setSearch(e.target.value)}/>
                    </div>
                </div>
                <MembershipTabs options={groups.map(g => ({ value: g, label: g, icon: groupIcons[g] }))} value={group} onChange={setGroup} label="Filter modules" disabled={busy}/>
                <AccessMatrix planNames={planCodes.map(code => planName(code, signupPlans))} features={filtered} matrix={matrix} change={change} disabled={busy || stale}/>
            </section>
            <footer className="pm-admin-panel pm-course-admin-savebar pm-module-footer">
                <div aria-live="polite">
                    {notice && <small role="status">{notice}</small>}
                    {error && <small className="pm-admin-error" role="alert">{error}</small>}
                    {stale && <small className="pm-admin-error" role="alert">Settings changed in another session. Select Cancel to load the latest saved values.</small>}
                </div>
                <div className="pm-admin-editor-actions pm-module-actions">
                    <Button variant="outline" className="pm-admin-button" type="button" disabled={busy || (!changed && !draft && !stale && !error)} onClick={cancel}>Cancel</Button>
                    <Button className="pm-admin-button pm-admin-button-primary" type="button" disabled={busy || stale || (!changed && !!published && !draft)} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</Button>
                </div>
            </footer>
        </div>
    </AdminLayout>;
}
