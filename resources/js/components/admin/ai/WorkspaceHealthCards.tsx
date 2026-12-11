import type { ReactNode } from 'react';
import { aiStatusMessage } from '@/lib/ai-failure-message';
import { connectionPresentation } from './connection-presentation';
import { ProviderIcon, providerLabel } from './WorkspaceShared';

export type HealthCredential = { id: string; name: string; provider: string; provider_name: string; provider_status: string; enabled: boolean; status: string; health_code: string | null; checked_at: string | null; legacy_image_only?: boolean; primary_features?: string[]; backup_features?: string[]; slot_active: boolean; routing_target: string };

export function credentialPresentation(row: HealthCredential) {
    if (!row.enabled || row.provider_status === 'Disabled') return { label: 'Disabled', tone: 'neutral', summary: 'This connection is disabled.' };
    if (row.legacy_image_only) return { label: 'Test required', tone: 'neutral', summary: 'Verify the image route in Image setup.' };
    const code = row.health_code ?? 'NOT_TESTED';
    const status = connectionPresentation({ code, connected: code === 'OPERATION_VERIFIED' && !!row.checked_at, message: '', configured: true });
    return { ...status, label: status.label === 'Connected' ? 'Last test passed' : status.label };
}

export function HealthCards({ rows, date, action, assignments }: { rows: HealthCredential[]; date: (value: string | null) => string; action?: (row: HealthCredential) => ReactNode; assignments?: (row: HealthCredential) => string[] }) {
    if (!rows.length) return <p className="pm-admin-hint">No saved AI connections. Connect a provider to get started.</p>;
    return <div className="pm-ai-health-grid">{rows.map(row => {
        const status = credentialPresentation(row);
        const assigned = assignments?.(row) ?? row.primary_features ?? [];
        return <article className="pm-ai-health-card" key={row.id}>
            <div className="pm-ai-health-card-heading"><ProviderIcon provider={row.provider}/><div><h3>{row.name}</h3><small>{row.provider_name ?? providerLabel(row.provider)} · {row.status}</small></div></div>
            <div className={`pm-ai-health-notice ${status.tone}`}><strong><i aria-hidden="true"/>{status.label}</strong><p>{status.summary}</p>{row.health_code && !row.legacy_image_only && status.tone !== 'success' && <details><summary>Connection details</summary><p>{aiStatusMessage(row.health_code)}</p></details>}</div>
            <div className="pm-ai-health-assignment"><small>Assigned features</small><span>{assigned.length ? assigned.join(' · ') : row.slot_active ? row.routing_target : 'No primary assignment'}</span>{!!row.backup_features?.length && <small>Backup: {row.backup_features.join(' · ')}</small>}</div>
            <div className="pm-ai-health-footer"><small>Last checked: {row.legacy_image_only ? 'Image test required' : date(row.checked_at)}</small>{action?.(row)}</div>
        </article>;
    })}</div>;
}
