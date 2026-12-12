import { applicationUrl } from '@/lib/application-url';
import { aiStatusMessage } from '@/lib/ai-failure-message';
import { Link } from '@inertiajs/react';
import { Bot, ExternalLink } from 'lucide-react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import type { ReactNode } from 'react';
import { connectionPresentation } from './connection-presentation';
import '../../../../css/pm-ai-connection-status.css';

export type ConnectionDisplay = {
    provider?: string; configured?: boolean; operation?: string; code?: string | null; credential_health_code?: string | null; credential_checked_at?: string | null; label?: string; credential_name?: string | null; routing_target?: string; model: string | null; connected: boolean; checked_at: string | null;
    message: string; retry_at?: string | null; remediation_required?: boolean; pending?: boolean; verification?: 'generation' | 'moderation' | 'model' | 'responses';
};
export function ConnectionStatus({ connection }: { connection: ConnectionDisplay }) {
    const { label, tone } = connectionPresentation(connection);
    return <span className={`pm-career-settings-status pm-ai-connection-status is-${tone}`}><i aria-hidden="true"/>{label}</span>;
}
/** Shared diagnostic summary, rendered before settings controls. No requests are made here. */
export function ConnectionNotice({ connection, label }: { connection: ConnectionDisplay; label?: string }) {
    const { tone, summary } = connectionPresentation(connection);
    const checked = [connection.checked_at, connection.credential_checked_at].filter((value): value is string => !!value).sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
    return <div className={`pm-ai-connection-notice is-${tone}`}>
        <p role="status">{label && <strong>{label}: </strong>}{summary}</p>
        {connection.retry_at && <p>Retry after {new Date(connection.retry_at).toLocaleString()}.</p>}
        {connection.remediation_required && <p>Correct the provider issue, then verify the API key in Connect AI.</p>}
        <details><summary>Connection details</summary><div className="pm-ai-connection-notice-details">
            <p>{connection.message}</p>
            {connection.credential_name && <p>API credential: {connection.credential_name}</p>}
            {connection.model && <p>Model: {connection.model}</p>}
            {connection.credential_health_code && <p>Credential health: {aiStatusMessage(connection.credential_health_code)}</p>}
            {checked && <p>Last recorded check: {new Date(checked).toLocaleString()}</p>}
        </div></details>
    </div>;
}
function CredentialHealth({ connection }: { connection: ConnectionDisplay }) {
    if (!connection.credential_name) return null;
    const code = connection.credential_health_code;
    return <small className="pm-admin-hint">Workspace credential: {connection.credential_name} · {code === 'OPERATION_VERIFIED' ? 'Operation verified' : code === 'RUNTIME_RECOVERED' ? 'Runtime recovered' : code ? aiStatusMessage(code) : 'Not tested'}{connection.credential_checked_at ? ` · ${new Date(connection.credential_checked_at).toLocaleString()}` : ''}</small>;
}
export function IntegrationCard({ connection, provider, onManage, detail, unsaved }: { connection: ConnectionDisplay; provider: string; onManage: () => void; detail?: string; unsaved?: boolean }) {
    return <div className="pm-career-settings-integration">
        <div className="pm-career-settings-provider-icon">{provider === 'openai' ? <img src="/images/admin/career-trends-openai.webp" alt="" width={44} height={44}/> : <Bot aria-hidden="true" size={32}/>}</div>
        <div className="pm-career-settings-provider"><strong>{connection.label ?? 'OpenAI'}</strong><ConnectionStatus connection={connection}/>
            <small className="pm-admin-hint">{connection.model ?? 'No model configured'}</small>
            <CredentialHealth connection={connection}/>{connection.checked_at && <small className="pm-admin-hint">Checked {new Date(connection.checked_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>}
            {!connection.connected && <small className={connection.pending ? 'pm-admin-hint' : 'pm-admin-error'}>{connection.message}</small>}
            {detail && <small className="pm-admin-hint">{detail}</small>}{unsaved && <small className="pm-admin-hint">Unsaved provider selection</small>}
        </div>
        <button type="button" className="pm-career-settings-connection" onClick={onManage}>Manage connection <ExternalLink size={18} aria-hidden="true"/></button>
    </div>;
}
export function ConnectionDialogContent({ id, provider, options, onChange, connection, portalContainer, testing, retrySeconds, error, onTest, onClose, hint, fixed = false, children, routingBusy = false, testDisabled = false, testLabel = 'Test connection', operationLabel }: {
    id: string; provider: string; options: {value: string; label: string}[]; onChange: (value: string) => void;
    connection: ConnectionDisplay; portalContainer: HTMLElement | null; testing: boolean; retrySeconds: number; error: string;
    onTest: () => void; onClose: () => void; hint: ReactNode; fixed?: boolean; children?: ReactNode; routingBusy?: boolean; testDisabled?: boolean; testLabel?: string; operationLabel?: string;
}) {
    return <>
        <section className="pm-ai-connection-summary" aria-label="Saved connection status">
            <div className="pm-ai-connection-summary-heading"><strong>{operationLabel ?? 'Saved connection'}</strong><ConnectionStatus connection={connection}/></div>
            <p>{connection.label ?? 'OpenAI'} · {connection.model ?? 'No model configured'}</p>
            <div className="pm-admin-hint">Credential: {connection.credential_name ?? 'Not configured'}</div>
            <CredentialHealth connection={connection}/>
            <p role="status" className="pm-admin-hint">{connection.message}</p>
            {connection.checked_at && <small className="pm-admin-hint">Last checked: {new Date(connection.checked_at).toLocaleString()}</small>}
        </section>
        {!fixed && <AdminChoice id={id} label="AI provider" portalContainer={portalContainer} disabled={testing || routingBusy} value={provider} options={options} onChange={onChange}/>}
        {children}
        <div className="pm-ai-connection-links"><Link href={applicationUrl(`/admin/ai/workspace/keys?${connection.routing_target ? `slot=${encodeURIComponent(connection.routing_target)}` : `provider=${provider}`}`)}>Manage API keys</Link><Link href={applicationUrl("/admin/ai/workspace/features")}>Feature routing</Link></div>
        {error && <p className="pm-admin-error" role="alert">{error}</p>}{retrySeconds > 0 && <p className="pm-admin-hint" role="status">Connection test limit reached. Retry in {retrySeconds}s.</p>}
        <details className="pm-admin-hint"><summary>About the connection test</summary><p>{hint}</p></details>
        <div className="pm-career-settings-dialog-actions pm-ai-connection-footer"><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={testing || retrySeconds > 0 || routingBusy || testDisabled || connection.configured === false} onClick={onTest}>{testing ? 'Testing…' : retrySeconds > 0 ? `Retry in ${retrySeconds}s` : testLabel}</button><button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={onClose}>{fixed ? 'Close' : 'Use selection'}</button></div>
    </>;
}
