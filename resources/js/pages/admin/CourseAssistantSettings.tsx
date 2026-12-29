import { GenerationProgress, GenerationUsage, type GenUsage } from '@/components/admin/ai/GenerationUsage';
import { RequestAllowanceShortcut } from '@/components/admin/ai/RequestAllowanceShortcut';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState, useCallback, useRef, type FormEvent } from 'react';
import { WorkspaceConnectionPicker } from '@/components/admin/ai/WorkspaceConnectionPicker';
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
import type { AcsCourseCoverSettings, AcsCourseGeneration } from '@/types/ai-courses';

const path = '/admin/ai/course-assistant-settings';
type Feature = {
    enabled: boolean;
    model: string;
    min_plan: string;
    max_output_tokens: number;
};
type Props = {
    lessonEligibility?: {published:boolean; restriction:string|null; revision:number|null; plans:{code:string;name:string;eligible:boolean}[]}|null;
    feature: Feature | null;
    connection: Connection;
    gatewayEnabled: boolean;
    courseGeneration?: AcsCourseGeneration | null;
};

/** Progress of a running connection test, then what the latest one used. */
function TestUsage({ kind, testing }: { kind: 'image' | 'text'; testing: boolean }) {
    const { testUsage } = usePage<{ testUsage?: Record<'image' | 'text', GenUsage | null> }>().props;
    if (testing) return <GenerationProgress title={kind === 'image' ? 'Generating test image' : 'Generating test sample'}/>;
    return testUsage?.[kind] ? <div><p className="pm-admin-hint">Latest test</p><GenerationUsage usage={testUsage[kind]}/></div> : null;
}

/** Course covers have an independent image route; the text and editorial connections are never reassigned. */
function CourseCoverConnection({ settings }: { settings: AcsCourseCoverSettings }) {
    const { can } = useAdminAccess();
    const form = useForm({
        scope: 'course_cover', cover_enabled: settings.enabled, cover_model: settings.model,
        cover_credential_id: settings.credential_id ? String(settings.credential_id) : '',
        cover_size: settings.size, cover_guidance: settings.guidance,
    });
    const [testing, setTesting] = useState(false);
    const inFlight = useRef(false);
    const signature = JSON.stringify([form.data.cover_model, form.data.cover_credential_id, form.data.cover_size]);
    const initialSignature = JSON.stringify([settings.model, String(settings.credential_id ?? ''), settings.size]);
    const [checked, setChecked] = useState<string | null>(settings.verified && settings.enabled ? initialSignature : null);
    const verified = checked === signature;
    const busy = testing || form.processing;
    const editingDisabled = busy || !form.data.cover_enabled;
    const model = settings.models.find(item => item.value === form.data.cover_model && !item.disabled);
    const canTest = !!model && settings.credentials.some(key => key.value === form.data.cover_credential_id) && !!form.data.cover_size;
    const edit = (field: 'cover_model' | 'cover_credential_id' | 'cover_size', value: string) => {
        form.clearErrors();
        form.setData(field, value);
        setChecked(null);
    };
    const test = () => {
        if (editingDisabled || !canTest || inFlight.current) return;
        inFlight.current = true;
        setTesting(true);
        setChecked(null);
        form.clearErrors();
        router.post(applicationUrl(`${path}/course-generation/test`), {
            scope: 'course_cover', cover_model: form.data.cover_model,
            cover_credential_id: form.data.cover_credential_id, cover_size: form.data.cover_size,
        }, { preserveScroll: true, preserveState: true,
            onSuccess: () => setChecked(signature),
            onError: errors => form.setError('cover_model', String(errors.cover_model ?? errors.cover_credential_id ?? errors.cover_size ?? 'The course-cover connection test did not complete.')),
            onFinish: () => { setTesting(false); inFlight.current = false; },
        });
    };
    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy || !form.isDirty || (form.data.cover_enabled && !verified)) return;
        form.put(applicationUrl(`${path}/course-generation`), {preserveScroll: true});
    };
    return <div id="course-cover"><Panel title="Course cover image connection" action={<span className={`pm-career-settings-status ${settings.configured ? 'is-configured' : 'is-disconnected'}`}>{settings.status}</span>}>
        <form onSubmit={save} id="course-cover-settings" className="pm-career-settings-column">
            <p className="pm-admin-hint">Turning this on does not generate anything by itself. In a course you can type your own cover description, or let AI choose with Auto generate. The image model can differ from the writing model. These choices apply only to course covers.</p>
            <Notices saved={form.recentlySuccessful} errors={form.errors}/>
            <CheckField checked={form.data.cover_enabled} onChange={busy ? undefined : v => form.setData('cover_enabled', v)}>Enable course cover generation</CheckField>
            {!form.data.cover_enabled && <p className="pm-admin-hint">Turn on to configure and test the image connection. Switching off preserves the last saved selection.</p>}
            <AdminChoice id="course-cover-model" label="Cover image model" value={form.data.cover_model} options={settings.models} onChange={v => edit('cover_model', v)} disabled={editingDisabled}/>
            <AdminChoice id="course-cover-key" label="Saved image API credential" value={form.data.cover_credential_id} options={settings.credentials} onChange={v => edit('cover_credential_id', v)} disabled={editingDisabled}/>
            {(!settings.credentials.length || !settings.models.some(item => !item.disabled)) && <p className="pm-admin-hint">Add a compatible API credential and an approved image model with pricing in {can('ai_workspace.view') ? <Link href={applicationUrl('/admin/ai/workspace/providers')}>AI Management</Link> : 'AI Management'}.</p>}
            {model?.custom_size ? <Field id="course-cover-size" label="Image dimensions (width × height)"><input id="course-cover-size" list="course-cover-sizes" maxLength={20} value={form.data.cover_size} disabled={editingDisabled} onChange={e => edit('cover_size', e.target.value)}/><datalist id="course-cover-sizes">{settings.sizes.map(size => <option key={size} value={size}/>)}</datalist></Field>
                : <AdminChoice id="course-cover-size" label="Image dimensions (width × height)" value={form.data.cover_size} options={settings.sizes.map(value => ({value, label: value.replace('x',' × ')}))} onChange={v => edit('cover_size', v)} disabled={editingDisabled}/>}
            <Field label="Visual style guidance (optional)" id="course-cover-guidance"><textarea id="course-cover-guidance" rows={2} maxLength={1000} value={form.data.cover_guidance} disabled={editingDisabled} onChange={e => form.setData('cover_guidance', e.target.value)} placeholder="For example: an editorial illustration with a restrained colour palette"/></Field>
            <p className="pm-admin-hint">Testing requests one sample image from the selected provider and uses the editorial AI budget. It does not change Daily Challenge, Newsroom, or course text connections.</p>
            <TestUsage kind="image" testing={testing}/>
            <div className="pm-career-settings-actions"><button type="button" className="pm-admin-button" onClick={test} disabled={editingDisabled || !canTest}>{testing ? 'Testing image connection…' : 'Test image connection'}</button>
                <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || !form.isDirty || (form.data.cover_enabled && !verified)}>{form.processing ? 'Saving…' : 'Save cover settings'}</button></div>
            <p className="pm-admin-hint" aria-live="polite">{verified ? 'The selected image connection has passed its test.' : form.data.cover_enabled ? 'Test the selected credential, model and dimensions before enabling this connection.' : ''}</p>
        </form>
    </Panel></div>;
}

/** Courses → AI settings: AI course generation (outline and lesson drafts), contract round 2. */
function CourseGenerationSettings({
    settings, canManageConnection,
}: {
    settings: AcsCourseGeneration;
    canManageConnection: boolean;
}) {
    const form = useForm({
        enabled: settings.enabled,
        model: settings.model,
        max_lessons: String(settings.maxLessons),
        max_tokens: String(settings.maxTokens),
        retries: String(settings.retries),
    });
    const [testing, setTesting] = useState(false);
    const testInFlight = useRef(false);
    const [diagnosticStage, setDiagnosticStage] = useState('course_outline');
    const [testError, setTestError] = useState('');
    const [routingBusy, setRoutingBusy] = useState(false);
    const [routeReady, setRouteReady] = useState(false);
    const onOperationState = useCallback((_operation: string, _status: unknown, canTest: boolean) => setRouteReady(canTest), []);
    const ready = settings.connection.status === 'Ready';
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (form.processing || routingBusy || testing || !form.isDirty) return;
        form.transform((data) => ({
            enabled: data.enabled,
            expected_model: data.model || null,
            max_lessons: Number(data.max_lessons),
            max_tokens: Number(data.max_tokens),
            retries: Number(data.retries),
        }));
        form.put(applicationUrl(`${path}/course-generation`), {
            preserveScroll: true,
        });
    };
    const test = () => {
        if (testInFlight.current || form.processing || form.isDirty || routingBusy || !settings.gatewayEnabled || !settings.providerConfigured || !settings.model || (canManageConnection && !routeReady)) return;
        testInFlight.current = true;
        setTesting(true);
        setTestError('');
        router.post(
            applicationUrl(`${path}/course-generation/test`),
            { stage: diagnosticStage },
            {
                preserveScroll: true,
                onError: errors => setTestError(String(errors.course_generation ?? errors.stage ?? 'The connection test could not complete.')),
                onFinish: () => { testInFlight.current = false; setTesting(false); },
            },
        );
    };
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
            {canManageConnection ? <Panel title="Course generation provider connection">
                <p className="pm-admin-hint">This connection is shared by course outlines and lesson drafts, independently of the member lesson assistant above. Choose a saved credential and model from central AI Management.</p>
                <WorkspaceConnectionPicker
                    idPrefix="course-generation-connection" inline refreshHealth={false}
                    operations={[{value:'course_outline',label:'Course outline and lesson drafting'}]}
                    portalContainer={null} disabled={testing || form.processing || form.isDirty}
                    onBusy={setRoutingBusy} onOperationState={onOperationState}
                    onSaved={() => router.reload({only:['courseGeneration']})}
                />
            </Panel> : <Panel title="Course generation provider connection"><p className="pm-admin-hint">Connection selection requires AI workspace access.</p></Panel>}
            {settings.cover && <CourseCoverConnection settings={settings.cover}/>}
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
                        FAQ) using the course generation connection above. Every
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
                                Enabling requires a configured model. Outline and lesson
                                drafting always use the same model.
                            </p>
                        </div>
                        <AdminChoice
                            id="course-generation-model"
                            label="Saved generation model"
                            value={form.data.model}
                            options={form.data.model ? [{value:form.data.model,label:form.data.model}] : []}
                            placeholder="Choose a model above"
                            disabled
                            error={form.errors.model}
                            onChange={() => {}}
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
                            label="Saved connection"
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
                    {testError && <p role="alert" className="pm-admin-error">{testError}</p>}
                    {settings.connection.message && (
                        <p className="pm-admin-hint" role="status">
                            {settings.connection.message}
                        </p>
                    )}
                    <AdminChoice
                        id="course-generation-test-stage"
                        label="Operation to test"
                        value={diagnosticStage}
                        options={[{ value: 'course_outline', label: 'Course outline' }, { value: 'course_lesson_draft', label: 'Lesson drafting' }]}
                        disabled={testing || routingBusy || form.processing}
                        onChange={stage => { setDiagnosticStage(stage); setTestError(''); }}
                    />
                    <p className="pm-admin-hint">Testing sends one budgeted sample for the selected operation, without changing a course. It does not enable generation.</p>
                    <TestUsage kind="text" testing={testing}/>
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
                            disabled={!form.isDirty || routingBusy || testing}
                        >
                            <button
                                type="button"
                                className="pm-admin-button"
                                disabled={
                                    testing || routingBusy ||
                                    (canManageConnection && !routeReady) ||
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
                                {testing ? 'Testing…' : 'Test saved generation connection'}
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
    lessonEligibility = null,
    courseGeneration = null,
}: Props) {
    const { can } = useAdminAccess();
    const canManageConnection =
        can('ai_workspace.view') &&
        can('ai_workspace.link') &&
        can('ai_workspace.manage');
    const form = useForm({
        enabled: Boolean(feature?.enabled),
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
            subtitle="Manage independent AI connections for lesson tutoring and course generation."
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
                            panelTitle="Lesson assistant provider connection"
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
                            {lessonEligibility && <section id="course-ai-membership" aria-labelledby="course-ai-membership-heading">
                                <strong id="course-ai-membership-heading">Eligible membership plans</strong>
                                <ul aria-label="Plan eligibility">
                                    {lessonEligibility.plans.map(plan => <li key={plan.code}>{plan.name}: {plan.eligible ? 'Included' : 'Not included'}</li>)}
                                </ul>
                                <p className="pm-admin-hint">{lessonEligibility.published ? 'Published plan access.' : 'No plan policy published yet. Current access is shown.'} Members still need access to the lesson and available AI usage.</p>
                                {can('member_access.view') && <Link className="pm-admin-button pm-admin-button-quiet" href={applicationUrl('/admin/module-access?feature=lesson_ai')}>
                                    {can('member_access.manage') ? 'Manage eligible plans' : 'View module access'}
                                </Link>}
                                {lessonEligibility.restriction && <p className="pm-admin-hint">An additional restriction is saved for <strong>{lessonEligibility.restriction}</strong>. It stays in place until explicitly removed.
                                    {lessonEligibility.published && can('member_access.view') && can('member_access.manage') && <button type="button" className="pm-admin-button" disabled={form.isDirty || disabled}
                                        onClick={() => {if (window.confirm('Remove the additional restriction? All plans included in the published AI lesson assistant row will be eligible.')) {
                                            router.put(applicationUrl(path), {adopt_published_policy:lessonEligibility.restriction, policy_revision:lessonEligibility.revision}, {preserveScroll:true});
                                        }}}>Use published plan access only</button>}
                                </p>}
                            </section>}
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
                        canManageConnection={canManageConnection}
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
