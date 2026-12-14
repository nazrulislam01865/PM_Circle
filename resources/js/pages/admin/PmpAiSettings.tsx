import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { PmpManagementTabs, pmpBankUrl } from '@/components/admin/PmpManagementTabs';
import { Actions, CheckField, ConnectionPanel, Notices, Panel, type Connection } from '@/components/admin/ai/SettingsShared';

type Code = 'pmp_explain' | 'pmp_followup';
type Feature = { enabled: boolean; model: string; min_plan: string };
type Props = { features: Partial<Record<Code, Feature>>; connection: Connection };

export default function PmpAiSettings({ features, connection }: Props) {
    const { can } = useAdminAccess();
    const canManageConnection = can('ai_workspace.view') && can('ai_workspace.link') && can('ai_workspace.manage');
    const form = useForm({features: {
        pmp_explain: {enabled: Boolean(features.pmp_explain?.enabled)},
        pmp_followup: {enabled: Boolean(features.pmp_followup?.enabled)},
    }});
    const ready = !!features.pmp_explain && !!features.pmp_followup;
    return <AdminLayout title="PMP exam management" subtitle="Manage the question bank, exam rules and AI tutoring." active={pmpBankUrl}>
        <Head title="PMP exam management | AI settings | PMwaypoint"/>
        <PmpManagementTabs active="ai"/>
        <div className="pm-career-settings pm-feature-settings pm-dc-main">
            <Notices saved={form.recentlySuccessful} errors={form.errors}/>
            {!ready && <p role="alert" className="pm-admin-notice pm-admin-notice-error">PMP AI feature records are missing. Initialize the existing AI feature catalog before editing.</p>}
            <div className="pm-career-settings-column pm-pmp-ai-stack">
                {canManageConnection ? <ConnectionPanel inline feature="pmp" connection={connection}/> : <Panel title="AI connection"><p className="pm-admin-meta">{connection.message || (connection.connected ? 'Connected' : 'Not connected')}</p><p className="pm-admin-hint">Shared connection settings require AI workspace access.</p></Panel>}
                <form id="pmp-ai-settings" className="pm-pmp-bank-form" onSubmit={e=>{e.preventDefault();form.put(applicationUrl('/admin/ai/pmp-settings'),{preserveScroll:true});}}>
                    <Panel title="AI tutor settings">
                        <CheckField checked={form.data.features.pmp_explain.enabled} onChange={ready?v=>form.setData(data=>({...data,features:{...data.features,pmp_explain:{...data.features.pmp_explain,enabled:v},pmp_followup:{...data.features.pmp_followup,enabled:v&&data.features.pmp_followup.enabled}}})):undefined}>Enable AI question explanations</CheckField>
                        <CheckField checked={form.data.features.pmp_followup.enabled} onChange={ready&&form.data.features.pmp_explain.enabled?v=>form.setData(data=>({...data,features:{...data.features,pmp_followup:{...data.features.pmp_followup,enabled:v}}})):undefined}>Enable follow-up tutoring</CheckField>
                        <p className="pm-admin-hint">AI tutoring is available for completed questions. Exam scoring remains unchanged.</p>
                    </Panel>
                    <div className="pm-pmp-settings-footer">{can('ai_usage.view') && <Link href={applicationUrl("/admin/ai/usage-management")} className="pm-admin-button pm-admin-button-quiet">AI usage policies</Link>}<Actions form="pmp-ai-settings" processing={form.processing} disabled={!ready}/></div>
                </form>
            </div>
        </div>
    </AdminLayout>;
}
