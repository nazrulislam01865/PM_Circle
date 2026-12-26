import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { ConnectionNotice, ConnectionStatus, type ConnectionDisplay } from '@/components/admin/ai/ConnectionControls';
import { WorkspaceConnectionPicker } from '@/components/admin/ai/WorkspaceConnectionPicker';
import { ActionLink, Button, Notice, Panel } from '@/components/admin/ai/WorkspaceShared';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';

type Props = {
    connection: ConnectionDisplay & { enabled: boolean };
    coverage: { total: number; translated: number };
};
const operations = [{ value: 'content_translate', label: 'Website translation' }];
const base = '/admin/ai/translation';

export default function TranslationSettings({ connection, coverage }: Props) {
    const { can } = useAdminAccess();
    const [busy, setBusy] = useState(false);
    const [action, setAction] = useState('');
    const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
    const refresh = () => router.reload({ only: ['connection', 'coverage'] });

    async function send(path: 'test' | 'activate', body: { enabled?: boolean } = {}) {
        setBusy(true);
        setAction(path);
        setMessage(null);
        try {
            const response = await fetch(applicationUrl(`${base}/${path}`), {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '',
                },
                body: JSON.stringify(body),
            });
            const data = (await response.json().catch(() => ({}))) as { message?: string; errors?: Record<string, string[]> };
            const detail = Object.values(data.errors ?? {}).flat()[0] ?? data.message;
            setMessage({
                failed: !response.ok,
                text: response.status === 429 ? 'Too many tests. Wait a minute and try again.' : (detail ?? 'The request failed. Try again.'),
            });
        } catch {
            setMessage({ failed: true, text: 'The server could not be reached. Check your connection.' });
        }
        setAction('');
        setBusy(false);
        refresh();
    }

    return <AdminLayout title="Website translation" subtitle="Bangla translation of the website, through the central AI gateway." active={base}
        breadcrumb={['PMwaypoint', 'Administration', 'AI Management', 'Website translation']}
        headingAction={<ActionLink href="/admin/ai/workspace/assistants">All AI features</ActionLink>}>
        <Head title="Website translation | PMwaypoint"/>
        <div className="pm-ai-workspace">
            <Panel title="Translation connection" description="The provider, model and API key used for translation." action={<ConnectionStatus connection={connection}/>}>
                <ConnectionNotice connection={connection}/>
                {can('ai_workspace.manage')
                    ? <WorkspaceConnectionPicker inline idPrefix="translation-ai" operations={operations} portalContainer={null} disabled={busy} onBusy={setBusy} onSaved={refresh}/>
                    : <Notice>AI Management access is required to change the connection.</Notice>}
                {can('ai_workspace.manage') && <div className="pm-ai-workspace-between">
                    <Button disabled={busy} onClick={() => void send('test')}>{action === 'test' ? 'Testing...' : 'Test connection'}</Button>
                    <Button primary={!connection.enabled} disabled={busy || (!connection.enabled && !connection.connected)} onClick={() => void send('activate', { enabled: !connection.enabled })}>
                        {connection.enabled ? 'Switch translation off' : 'Switch translation on'}
                    </Button>
                </div>}
                <p className="pm-admin-hint">The test sends one short paid request. Run a successful test before switching translation on. Switching it off stops new translations; text that is already translated stays on the website.</p>
                {message && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'pm-admin-error' : 'pm-admin-hint'}>{message.text}</p>}
            </Panel>
            <Panel title="Fixed website text" description="Translated once and stored with the website, so visitors never wait for AI.">
                <p><strong>{coverage.translated.toLocaleString()}</strong> of {coverage.total.toLocaleString()} texts are available in Bangla. Text that is not translated yet is shown in English.</p>
            </Panel>
            <div className="pm-ai-workspace-between">
                <ActionLink href="/admin/ai/workspace/keys">API keys</ActionLink>
                <ActionLink href="/admin/ai/workspace/models">Models &amp; prices</ActionLink>
                <ActionLink href="/admin/ai/workspace/features">Backup connection &amp; limits</ActionLink>
                <ActionLink href="/admin/ai/workspace/budget">Spending limits</ActionLink>
            </div>
        </div>
    </AdminLayout>;
}
