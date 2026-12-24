import { RequestAllowanceShortcut } from '@/components/admin/ai/RequestAllowanceShortcut';
import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { WorkspaceConnectionPicker } from '@/components/admin/ai/WorkspaceConnectionPicker';
import { ConnectionNotice, ConnectionStatus } from '@/components/admin/ai/ConnectionControls';
import { Panel } from '@/components/admin/ai/SettingsShared';
import { EditorialImageConnectionPicker } from '@/components/admin/ai/EditorialImageConnectionPicker';
import { NewsletterStudio } from '@/components/admin/newsletter/NewsletterStudio';
import { ReadinessCard } from '@/components/admin/newsletter/ReadinessCard';
import { api, errorText } from '@/components/admin/newsletter/api';
import type { Readiness, StudioProps } from '@/components/admin/newsletter/types';
import { applicationUrl } from '@/lib/application-url';
import { useAdminAccess } from '@/lib/admin-access';

type Feature = { code: string; model: string | null; enabled: boolean };
type Props = StudioProps & { aiFeatures: Record<string, Feature>; readiness: Readiness };

export default function NewsletterAiSetup({ aiFeatures, readiness, ...studio }: Props) {
    const { can } = useAdminAccess();
    const [busy, setBusy] = useState(false);
    const [action, setAction] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const refresh = () => router.reload({ only: ['aiFeatures', 'automation', 'estimate', 'readiness'] });
    const stage = (code: string) => `${aiFeatures[code]?.enabled ? 'On' : 'Off'} (${aiFeatures[code]?.model || 'no model selected'})`;
    async function run(path: '/ai/test' | '/ai/activate', body: { enabled?: boolean } = {}) {
        setBusy(true);
        setAction(path);
        setError('');
        setNotice('');
        try {
            const result = await api<{ tokens?: number }>(path, 'POST', body);
            setNotice(path === '/ai/test' ? `The connection works. The test used ${result.tokens} tokens.` : `Newsletter AI is ${body.enabled ? 'on' : 'off'}.`);
        } catch (failure) {
            setError(errorText(failure));
        }
        setAction('');
        setBusy(false);
        refresh();
    }
    const operations = [{ value: 'newsletter_write', label: 'Newsletter generation' }];
    return <NewsletterStudio tab="ai" title="AI & fallback" subtitle="Manage the Newsletter generation connections." studio={studio}>
        <Panel title="Newsletter generation AI" action={<ConnectionStatus connection={readiness.connection} />}><div className="pm-dc-form">
            <ConnectionNotice connection={readiness.connection} />
            <small>One provider, model and credential runs both stages · News scan: {stage('newsletter_scan')} · Editorial writing: {stage('newsletter_write')}</small>
            {can('ai.manage_features') ? <WorkspaceConnectionPicker inline idPrefix="newsletter-ai" operations={operations} portalContainer={null} disabled={busy} onBusy={setBusy} onSaved={refresh} /> : <p className="nl-note">AI Management access is required to change provider connections.</p>}
            {can('ai_workspace.manage') ? <div className="nl-row">
                <div>
                    <div className="nl-connection-actions">
                    <button type="button" className="nl-button" disabled={busy} onClick={() => void run('/ai/test')}>{action === '/ai/test' ? 'Testing...' : 'Test connection'}</button>
                    <button type="button" className={`nl-button ${readiness.enabled ? '' : 'is-blue'}`} disabled={busy || (!readiness.enabled && !readiness.tested)} title={!readiness.enabled && !readiness.tested ? 'Run a successful connection test first.' : undefined} onClick={() => void run('/ai/activate', { enabled: !readiness.enabled })}>{readiness.enabled ? 'Switch newsletter AI off' : 'Switch newsletter AI on'}</button>
                    </div>
                    <p>The test sends one small paid request with sample headlines through the saved connection. It creates no article.</p>
                </div>
            </div> : <p className="nl-note">AI Workspace manage access is required to test or switch on newsletter AI.</p>}
            {error && <p className="nl-error" role="alert">{error}</p>}
            {notice && <p className="nl-note" role="status">{notice}</p>}
            {can('ai.view_workspace') && <div className="nl-connection-actions">
                <Link className="nl-button" href={applicationUrl('/admin/ai/workspace/keys')}>Manage API keys</Link>
                <Link className="nl-button" href={applicationUrl('/admin/ai/workspace/models')}>Models &amp; prices</Link>
                <Link className="nl-button" href={applicationUrl('/admin/ai/workspace/features')}>Central routing &amp; backup</Link>
            </div>}
        </div></Panel>
        {can('ai.manage_features') && <EditorialImageConnectionPicker sharedWith="the existing editorial image workflow" title="Newsletter hero image connection" onSaved={refresh} />}
        <RequestAllowanceShortcut note="For member requests only. Staff newsletter generation uses the editorial connection and budget, not a member’s allowance."/>
        <ReadinessCard readiness={readiness} />
    </NewsletterStudio>;
}
