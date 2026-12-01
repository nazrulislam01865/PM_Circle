import { Head, Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { VersionedAiPrompt } from '@/components/admin/InterviewReviewPrompt';
import { Actions, CheckField, ConnectionPanel, Field, Notices, Panel, type Connection } from '@/components/admin/ai/SettingsShared';
import { AdminLayout } from '@/layouts/admin/AdminLayout';

const path = '/admin/ai/course-assistant-settings';
type Feature = { enabled: boolean; model: string; min_plan: string; daily_limit: number | null; max_output_tokens: number; credit_tariff: number; lesson_context_bytes: number | null; lesson_history_messages: number | null };
type Props = { feature: Feature | null; connection: Connection; gatewayEnabled: boolean; canBudget: boolean };

export default function CourseAssistantSettings({ feature, connection, gatewayEnabled, canBudget }: Props) {
    const form = useForm({
        enabled: Boolean(feature?.enabled),
        min_plan: feature?.min_plan ?? 'plus',
        output_token_limit: String(feature?.max_output_tokens ?? ''),
        request_daily_limit: feature?.daily_limit == null ? '' : String(feature.daily_limit),
        credit_tariff: String(feature?.credit_tariff ?? ''),
        lesson_context_bytes: String(feature?.lesson_context_bytes ?? 12000),
        lesson_history_messages: String(feature?.lesson_history_messages ?? 6),
    });
    const disabled = !feature || form.processing;
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (disabled) return;
        form.transform(({ request_daily_limit, credit_tariff, ...settings }) => ({
            ...settings,
            ...(canBudget ? { request_daily_limit: request_daily_limit === '' ? null : Number(request_daily_limit), credit_tariff: Number(credit_tariff) } : {}),
        }));
        form.put(path, { preserveScroll: true });
    };
    return <AdminLayout title="Course AI Assistant settings" subtitle="Configure lesson tutoring, member access and AI usage." active={path} breadcrumb={['PMWaypoint', 'Administration', 'AI settings', 'Course AI Assistant']} headingAction={<Actions form="course-assistant-settings" processing={form.processing} disabled={!feature || !form.isDirty}><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={form.processing || !form.isDirty} onClick={() => { form.reset(); form.clearErrors(); }}>Cancel</button></Actions>}>
        <Head title="Course AI Assistant settings | PMWaypoint"/>
        <div className="pm-career-settings pm-feature-settings">
            <Notices saved={form.recentlySuccessful} errors={form.errors}/>
            {!feature && <p role="alert" className="pm-admin-notice pm-admin-notice-error">Course AI configuration is missing. Run the existing course AI migration first.</p>}
            {!gatewayEnabled && <p role="alert" className="pm-admin-notice pm-admin-notice-error">The AI gateway is disabled on the server. Enable PM_AI_ENABLED before testing or member use.</p>}
            <div className="pm-career-settings-grid">
                <div className="pm-career-settings-column">
                    <form id="course-assistant-settings" className="pm-career-settings-column" onSubmit={submit}>
                        <Panel title="Assistant configuration">
                            <CheckField checked={form.data.enabled} onChange={disabled ? undefined : value => form.setData('enabled', value)}>Enable Course AI Assistant</CheckField>
                            <AdminChoice id="course-ai-membership" label="Minimum membership" value={form.data.min_plan} options={[{ value: 'plus', label: 'Plus and Pro' }, { value: 'pro', label: 'Pro only' }]} disabled={disabled} onChange={value => form.setData('min_plan', value)}/>
                            <CheckField checked={true}>Explain in simple terms (English)</CheckField>
                            <CheckField checked={true}>Explain in simple Bangla</CheckField>
                            <CheckField checked={true}>Use only the authorized lesson context</CheckField>
                            <p className="pm-admin-hint">The explanation shortcuts and lesson access checks are built in. Customize tutoring instructions below.</p>
                        </Panel>
                        <Panel title="Usage & credits" action={<Link href="/admin/ai/usage-management">Plan allocations</Link>}>
                            <Field id="course-ai-daily-limit" label="Daily requests per member"><input id="course-ai-daily-limit" type="number" min={0} max={10000} value={form.data.request_daily_limit} placeholder="No feature cap" disabled={disabled || !canBudget} onChange={e => form.setData('request_daily_limit', e.target.value)}/></Field>
                            <Field id="course-ai-credit-tariff" label="AI credits per request"><input id="course-ai-credit-tariff" type="number" min={0} max={100000} required value={form.data.credit_tariff} disabled={disabled || !canBudget} onChange={e => form.setData('credit_tariff', e.target.value)}/></Field>
                            <Field id="course-ai-output-limit" label="Maximum output tokens"><input id="course-ai-output-limit" type="number" min={50} max={5000} required value={form.data.output_token_limit} disabled={disabled} onChange={e => form.setData('output_token_limit', e.target.value)}/></Field>
                            <Field id="course-ai-context-limit" label="Maximum lesson context (UTF-8 bytes)"><input id="course-ai-context-limit" type="number" min={6000} max={18000} step={1000} required value={form.data.lesson_context_bytes} disabled={disabled} onChange={e => form.setData('lesson_context_bytes', e.target.value)}/></Field>
                            <AdminChoice id="course-ai-history-limit" label="Recent conversation messages" value={form.data.lesson_history_messages} options={[0,2,4,6,8,10,12].map(value=>({value:String(value),label:String(value)}))} disabled={disabled} onChange={value=>form.setData('lesson_history_messages',value)}/>
                            <p className="pm-admin-hint">Short lessons are included in full where they fit; longer lessons use relevant sections. The byte budget is a conservative size limit, not an exact token count.</p>
                            {!canBudget && <p className="pm-admin-hint">Editing credits and daily requests requires AI quota permission.</p>}
                            <p className="pm-admin-hint">Blank daily limit means no additional feature cap; zero blocks new requests. Shared Ask AI reply limits and credit balances still apply.</p>
                            <Link href="/admin/ai/workspace/budget" className="pm-admin-hint">Manage feature spending limits in AI Workspace</Link>
                        </Panel>
                    </form>
                </div>
                <div className="pm-career-settings-column">
                    <ConnectionPanel feature="lesson_ai_assistant" connection={connection} detail="Course AI uses gpt-5-nano for tutoring, practice feedback and both safety checks. Use a tested OpenAI Responses credential from AI Workspace."/>
                    <Panel title="AI Workspace" action={<Link href="/admin/ai/workspace/features">Feature configuration</Link>}>
                        <p className="pm-admin-hint">Connection changes are saved separately through Manage connection. Backup routing and spending limits remain centralized in AI Workspace.</p>
                        <Link href="/admin/ai/workspace/keys">API Key Management</Link>
                        <Link href="/admin/ai/workspace/models">AI models &amp; pricing</Link>
                    </Panel>
                </div>
            </div>
            {feature && <VersionedAiPrompt feature="lesson_ai_assistant"/>}
        </div>
    </AdminLayout>;
}
