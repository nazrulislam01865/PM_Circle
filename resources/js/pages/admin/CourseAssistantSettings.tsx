import { RequestAllowanceShortcut } from '@/components/admin/ai/RequestAllowanceShortcut';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import { ChevronRight, FileText, Gauge, KeyRound, Route, Tags } from 'lucide-react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Actions, CheckField, ConnectionPanel, Notices, Panel, type Connection } from '@/components/admin/ai/SettingsShared';
import { AdminLayout } from '@/layouts/admin/AdminLayout';

const path = '/admin/ai/course-assistant-settings';
type Feature = { enabled: boolean; model: string; min_plan: string; max_output_tokens: number };
type Props = { feature: Feature | null; connection: Connection; gatewayEnabled: boolean };

export default function CourseAssistantSettings({ feature, connection, gatewayEnabled }: Props) {
    const { can } = useAdminAccess();
    const canManageConnection = can('ai_workspace.view') && can('ai_workspace.link') && can('ai_workspace.manage');
    const form = useForm({
        enabled: Boolean(feature?.enabled),
        min_plan: feature?.min_plan ?? 'plus',
    });
    const disabled = !feature || form.processing;
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (disabled || !form.isDirty) return;
        form.put(applicationUrl(path), { preserveScroll: true });
    };
    return <AdminLayout title="Course AI Assistant settings" subtitle="Manage the AI connection and access to lesson tutoring." active={path} breadcrumb={['PMwaypoint', 'Administration', 'Courses', 'AI settings']}>
        <Head title="Course AI Assistant settings | PMwaypoint"/>
        <div className="pm-career-settings pm-feature-settings pm-course-ai-settings">
            <Notices saved={form.recentlySuccessful} errors={form.errors}/>
            {!feature && <p role="alert" className="pm-admin-notice pm-admin-notice-error">Course AI configuration is missing. Run the existing course AI migration first.</p>}
            {!gatewayEnabled && <p role="alert" className="pm-admin-notice pm-admin-notice-error">The AI gateway is disabled on the server. Enable PM_AI_ENABLED before testing or member use.</p>}
            {feature && (canManageConnection ? <ConnectionPanel key={`${feature.enabled}-${feature.max_output_tokens}`} inline feature="lesson_ai_assistant" connection={connection} allowTest={gatewayEnabled} refreshHealth={false}>
                <div className="pm-course-ai-connection-footer">
                    <div className="pm-ai-connection-links"><Link href={applicationUrl("/admin/ai/workspace/keys")}><KeyRound aria-hidden="true"/>Manage API keys</Link><Link href={applicationUrl("/admin/ai/workspace/models")}><Tags aria-hidden="true"/>Models &amp; prices</Link></div>
                </div>
            </ConnectionPanel> : <Panel title="AI connection"><p className="pm-admin-meta">{connection.message || (connection.connected ? 'Connected' : 'Not connected')}</p><p className="pm-admin-hint">Shared connection settings require AI workspace access.</p></Panel>)}
            <form id="course-assistant-settings" className="pm-career-settings-column" onSubmit={submit}>
                <Panel title="Assistant configuration" action={feature && <span className={`pm-career-settings-status ${feature.enabled ? 'is-configured' : 'is-disconnected'}`}><i aria-hidden="true"/>{feature.enabled ? 'Enabled' : 'Disabled'}</span>}>
                    <div className="pm-course-ai-access-grid">
                        <div className="pm-course-ai-enable">
                            <CheckField checked={form.data.enabled} onChange={disabled ? undefined : value => form.setData('enabled', value)}><strong>Enable Course AI Assistant</strong></CheckField>
                            <p className="pm-admin-hint">Allow members to ask questions about lessons in English or Bangla.</p>
                        </div>
                        <AdminChoice id="course-ai-membership" label="Minimum membership" value={form.data.min_plan} options={[{ value: 'plus', label: 'Plus and Pro' }, { value: 'pro', label: 'Pro only' }]} disabled={disabled} onChange={value => form.setData('min_plan', value)}/>
                    </div>
                    <div className="pm-course-ai-actions">
                        <span className="pm-admin-hint" role="status">{form.isDirty ? 'Unsaved assistant settings' : 'No unsaved assistant changes'}</span>
                        <Actions form="course-assistant-settings" processing={form.processing} disabled={!feature || !form.isDirty}><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={form.processing || !form.isDirty} onClick={() => { form.reset(); form.clearErrors(); }}>Cancel</button></Actions>
                    </div>
                </Panel>
            </form>
            {(can('ai_usage.view') || can('ai_workspace.view')) && <Panel title="Central AI controls">
                <RequestAllowanceShortcut note="Set period limits for member requests." />
                <p className="pm-admin-hint">Manage advanced settings in AI Management.</p>
                <div className="pm-course-ai-central-grid">
                    {can('ai_usage.view') && <Link href={applicationUrl("/admin/ai/usage-management?feature=lesson_ai_assistant#feature-limits")}><Gauge aria-hidden="true"/><span><strong>Response limits &amp; credits</strong><small>Token limits and member allowances</small></span><ChevronRight aria-hidden="true"/></Link>}
                    {can('ai_workspace.view') && <Link href={applicationUrl("/admin/ai/workspace/features")}><Route aria-hidden="true"/><span><strong>Backup routing</strong><small>Fallback models and connections</small></span><ChevronRight aria-hidden="true"/></Link>}
                    {can('ai_workspace.view') && <Link href={applicationUrl("/admin/ai/workspace/features?view=prompts#lesson-assistant-instructions")}><FileText aria-hidden="true"/><span><strong>Assistant instructions</strong><small>Manage the lesson prompt</small></span><ChevronRight aria-hidden="true"/></Link>}
                </div>
            </Panel>}
        </div>
    </AdminLayout>;
}
