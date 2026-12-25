import { RequestAllowanceShortcut } from '@/components/admin/ai/RequestAllowanceShortcut';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import {
    ChevronRight,
    Clock,
    FileText,
    Gauge,
    KeyRound,
    PlugZap,
    Power,
    Route,
    Tags,
} from 'lucide-react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import {
    Actions,
    CheckField,
    ConnectionPanel,
    Field,
    Notices,
    Panel,
    Preview,
    PreviewRow,
    type Connection,
} from '@/components/admin/ai/SettingsShared';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import type { AcsCourseGeneration } from '@/types/ai-courses';

const path = '/admin/ai/course-assistant-settings';
type Feature = {
    enabled: boolean;
    model: string;
    min_plan: string;
    max_output_tokens: number;
};
type Props = {
    feature: Feature | null;
    connection: Connection;
    gatewayEnabled: boolean;
    courseGeneration?: AcsCourseGeneration | null;
};

/** Courses → AI settings: AI course generation (outline and lesson drafts), contract round 2. */
function CourseGenerationSettings({
    settings,
}: {
    settings: AcsCourseGeneration;
}) {
    const form = useForm({
        enabled: settings.enabled,
        model: settings.model,
        max_lessons: String(settings.maxLessons),
        max_tokens: String(settings.maxTokens),
        retries: String(settings.retries),
    });
    const [testing, setTesting] = useState(false);
    const ready = settings.connection.status === 'Ready';
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (form.processing || !form.isDirty) return;
        form.transform((data) => ({
            enabled: data.enabled,
            model: data.model,
            max_lessons: Number(data.max_lessons),
            max_tokens: Number(data.max_tokens),
            retries: Number(data.retries),
        }));
        form.put(applicationUrl(`${path}/course-generation`), {
            preserveScroll: true,
        });
    };
    const test = () =>
        router.post(
            applicationUrl(`${path}/course-generation/test`),
            {},
            {
                preserveScroll: true,
                onStart: () => setTesting(true),
                onFinish: () => setTesting(false),
            },
        );
    const number = (
        key: 'max_lessons' | 'max_tokens' | 'retries',
        label: string,
        min: number,
        max: number,
    ) => (
        <Field
            label={label}
            id={`course-generation-${key}`}
            error={form.errors[key]}
        >
            <input
                id={`course-generation-${key}`}
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                required
                value={form.data[key]}
                disabled={form.processing}
                onChange={(e) => form.setData(key, e.target.value)}
            />
        </Field>
    );
    return (
        <div id="course-generation">
            <Notices saved={form.recentlySuccessful} errors={form.errors} />
            <form
                id="course-generation-settings"
                className="pm-career-settings-column"
                onSubmit={submit}
            >
                <Panel
                    title="AI course generation"
                    action={
                        <span
                            className={`pm-career-settings-status ${settings.enabled ? 'is-configured' : 'is-disconnected'}`}
                        >
                            <i aria-hidden="true" />
                            {settings.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                    }
                >
                    <p className="pm-admin-hint">
                        Generates course outlines and lesson drafts (reading,
                        quiz, knowledge checks, glossary, practice scenario and
                        FAQ) using the provider and API key from AI Setup. Every
                        draft is reviewed before publishing.
                    </p>
                    <div className="pm-course-ai-access-grid">
                        <div className="pm-course-ai-enable">
                            <CheckField
                                checked={form.data.enabled}
                                onChange={
                                    form.processing
                                        ? undefined
                                        : (value) =>
                                              form.setData('enabled', value)
                                }
                            >
                                <strong>Enable AI course generation</strong>
                            </CheckField>
                            <p className="pm-admin-hint">
                                Enabling requires a model. Outline and lesson
                                drafting always use the same model.
                            </p>
                        </div>
                        <AdminChoice
                            id="course-generation-model"
                            label="Model"
                            value={form.data.model}
                            options={settings.models}
                            placeholder="Choose a model"
                            disabled={form.processing}
                            error={form.errors.model}
                            onChange={(value) => form.setData('model', value)}
                        />
                    </div>
                    <div className="pm-admin-field-grid">
                        {number(
                            'max_lessons',
                            'Maximum lessons per course',
                            2,
                            20,
                        )}
                        {number(
                            'max_tokens',
                            'Maximum tokens per job',
                            1000,
                            60000,
                        )}
                        {number('retries', 'Retries after a timeout', 0, 2)}
                    </div>
                    <Preview>
                        <PreviewRow
                            icon={<Power />}
                            label="AI gateway"
                            value={settings.gatewayEnabled ? 'On' : 'Off'}
                        />
                        <PreviewRow
                            icon={<KeyRound />}
                            label="Provider & API key"
                            value={
                                settings.providerConfigured
                                    ? 'Configured'
                                    : 'Not configured'
                            }
                        />
                        <PreviewRow
                            icon={<Clock />}
                            label="Request timeout"
                            value={`${settings.timeoutSeconds} seconds`}
                        />
                        <PreviewRow
                            icon={<PlugZap />}
                            label="Connection"
                            value={
                                <span
                                    className={
                                        ready ? 'pm-feature-ready' : undefined
                                    }
                                >
                                    {settings.connection.status}
                                    {settings.connection.testedAt
                                        ? ` · ${settings.connection.testedAt}`
                                        : ''}
                                </span>
                            }
                        />
                    </Preview>
                    {settings.connection.message && (
                        <p className="pm-admin-hint" role="status">
                            {settings.connection.message}
                        </p>
                    )}
                    <div className="pm-course-ai-connection-footer">
                        <div className="pm-ai-connection-links">
                            <Link href={applicationUrl(settings.aiSetupHref)}>
                                <KeyRound aria-hidden="true" />
                                AI Setup → Provider &amp; API
                            </Link>
                        </div>
                    </div>
                    <div className="pm-course-ai-actions">
                        <span className="pm-admin-hint" role="status">
                            {form.isDirty
                                ? 'Unsaved generation settings'
                                : 'No unsaved generation changes'}
                        </span>
                        <Actions
                            form="course-generation-settings"
                            processing={form.processing}
                            disabled={!form.isDirty}
                        >
                            <button
                                type="button"
                                className="pm-admin-button"
                                disabled={
                                    testing ||
                                    form.processing ||
                                    form.isDirty ||
                                    !settings.gatewayEnabled ||
                                    !settings.providerConfigured ||
                                    !settings.model
                                }
                                title={
                                    form.isDirty
                                        ? 'Save your changes before testing.'
                                        : undefined
                                }
                                onClick={test}
                            >
                                {testing ? 'Testing…' : 'Test connection'}
                            </button>
                            <button
                                type="button"
                                className="pm-admin-button pm-admin-button-quiet"
                                disabled={form.processing || !form.isDirty}
                                onClick={() => {
                                    form.reset();
                                    form.clearErrors();
                                }}
                            >
                                Cancel
                            </button>
                        </Actions>
                    </div>
                </Panel>
            </form>
        </div>
    );
}

export default function CourseAssistantSettings({
    feature,
    connection,
    gatewayEnabled,
    courseGeneration = null,
}: Props) {
    const { can } = useAdminAccess();
    const canManageConnection =
        can('ai_workspace.view') &&
        can('ai_workspace.link') &&
        can('ai_workspace.manage');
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
    return (
        <AdminLayout
            title="Course AI Assistant settings"
            subtitle="Manage the AI connection and access to lesson tutoring."
            active={path}
            breadcrumb={[
                'PMwaypoint',
                'Administration',
                'Courses',
                'AI settings',
            ]}
        >
            <Head title="Course AI Assistant settings | PMwaypoint" />
            <div className="pm-career-settings pm-feature-settings pm-course-ai-settings">
                <Notices saved={form.recentlySuccessful} errors={form.errors} />
                {!feature && (
                    <p
                        role="alert"
                        className="pm-admin-notice pm-admin-notice-error"
                    >
                        Course AI configuration is missing. Run the existing
                        course AI migration first.
                    </p>
                )}
                {!gatewayEnabled && (
                    <p
                        role="alert"
                        className="pm-admin-notice pm-admin-notice-error"
                    >
                        The AI gateway is disabled on the server. Enable
                        PM_AI_ENABLED before testing or member use.
                    </p>
                )}
                {feature &&
                    (canManageConnection ? (
                        <ConnectionPanel
                            key={`${feature.enabled}-${feature.max_output_tokens}`}
                            inline
                            feature="lesson_ai_assistant"
                            connection={connection}
                            allowTest={gatewayEnabled}
                            refreshHealth={false}
                        >
                            <div className="pm-course-ai-connection-footer">
                                <div className="pm-ai-connection-links">
                                    <Link
                                        href={applicationUrl(
                                            '/admin/ai/workspace/keys',
                                        )}
                                    >
                                        <KeyRound aria-hidden="true" />
                                        Manage API keys
                                    </Link>
                                    <Link
                                        href={applicationUrl(
                                            '/admin/ai/workspace/models',
                                        )}
                                    >
                                        <Tags aria-hidden="true" />
                                        Models &amp; prices
                                    </Link>
                                </div>
                            </div>
                        </ConnectionPanel>
                    ) : (
                        <Panel title="AI connection">
                            <p className="pm-admin-meta">
                                {connection.message ||
                                    (connection.connected
                                        ? 'Connected'
                                        : 'Not connected')}
                            </p>
                            <p className="pm-admin-hint">
                                Shared connection settings require AI workspace
                                access.
                            </p>
                        </Panel>
                    ))}
                <form
                    id="course-assistant-settings"
                    className="pm-career-settings-column"
                    onSubmit={submit}
                >
                    <Panel
                        title="Assistant configuration"
                        action={
                            feature && (
                                <span
                                    className={`pm-career-settings-status ${feature.enabled ? 'is-configured' : 'is-disconnected'}`}
                                >
                                    <i aria-hidden="true" />
                                    {feature.enabled ? 'Enabled' : 'Disabled'}
                                </span>
                            )
                        }
                    >
                        <div className="pm-course-ai-access-grid">
                            <div className="pm-course-ai-enable">
                                <CheckField
                                    checked={form.data.enabled}
                                    onChange={
                                        disabled
                                            ? undefined
                                            : (value) =>
                                                  form.setData('enabled', value)
                                    }
                                >
                                    <strong>Enable Course AI Assistant</strong>
                                </CheckField>
                                <p className="pm-admin-hint">
                                    Allow members to ask questions about lessons
                                    in English or Bangla.
                                </p>
                            </div>
                            <AdminChoice
                                id="course-ai-membership"
                                label="Minimum membership"
                                value={form.data.min_plan}
                                options={[
                                    { value: 'plus', label: 'Plus and Pro' },
                                    { value: 'pro', label: 'Pro only' },
                                ]}
                                disabled={disabled}
                                onChange={(value) =>
                                    form.setData('min_plan', value)
                                }
                            />
                        </div>
                        <div className="pm-course-ai-actions">
                            <span className="pm-admin-hint" role="status">
                                {form.isDirty
                                    ? 'Unsaved assistant settings'
                                    : 'No unsaved assistant changes'}
                            </span>
                            <Actions
                                form="course-assistant-settings"
                                processing={form.processing}
                                disabled={!feature || !form.isDirty}
                            >
                                <button
                                    type="button"
                                    className="pm-admin-button pm-admin-button-quiet"
                                    disabled={form.processing || !form.isDirty}
                                    onClick={() => {
                                        form.reset();
                                        form.clearErrors();
                                    }}
                                >
                                    Cancel
                                </button>
                            </Actions>
                        </div>
                    </Panel>
                </form>
                {courseGeneration && (
                    <CourseGenerationSettings
                        key={`${courseGeneration.enabled}-${courseGeneration.model}-${courseGeneration.maxLessons}-${courseGeneration.maxTokens}-${courseGeneration.retries}`}
                        settings={courseGeneration}
                    />
                )}
                {(can('ai_usage.view') || can('ai_workspace.view')) && (
                    <Panel title="Central AI controls">
                        <RequestAllowanceShortcut note="Set period limits for member requests." />
                        <p className="pm-admin-hint">
                            Manage advanced settings in AI Management.
                        </p>
                        <div className="pm-course-ai-central-grid">
                            {can('ai_usage.view') && (
                                <Link
                                    href={applicationUrl(
                                        '/admin/ai/usage-management?feature=lesson_ai_assistant#feature-limits',
                                    )}
                                >
                                    <Gauge aria-hidden="true" />
                                    <span>
                                        <strong>
                                            Response limits &amp; credits
                                        </strong>
                                        <small>
                                            Token limits and member allowances
                                        </small>
                                    </span>
                                    <ChevronRight aria-hidden="true" />
                                </Link>
                            )}
                            {can('ai_workspace.view') && (
                                <Link
                                    href={applicationUrl(
                                        '/admin/ai/workspace/features',
                                    )}
                                >
                                    <Route aria-hidden="true" />
                                    <span>
                                        <strong>Backup routing</strong>
                                        <small>
                                            Fallback models and connections
                                        </small>
                                    </span>
                                    <ChevronRight aria-hidden="true" />
                                </Link>
                            )}
                            {can('ai_workspace.view') && (
                                <Link
                                    href={applicationUrl(
                                        '/admin/ai/workspace/features?view=prompts#lesson-assistant-instructions',
                                    )}
                                >
                                    <FileText aria-hidden="true" />
                                    <span>
                                        <strong>Assistant instructions</strong>
                                        <small>Manage the lesson prompt</small>
                                    </span>
                                    <ChevronRight aria-hidden="true" />
                                </Link>
                            )}
                        </div>
                    </Panel>
                )}
            </div>
        </AdminLayout>
    );
}
