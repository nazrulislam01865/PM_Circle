import { BarChart3, Layers, ShieldCheck, Wallet } from 'lucide-react';
import { ActionLink, Button, Meter, Metric, money, Panel, Table } from './WorkspaceShared';
import { RegistryTable } from './WorkspaceNavigation';

export type SpendingBudget = { label: string; limit: number | null; spent: number | null; reserved: number | null };
type SpendingFeature = { code: string; name: string; shared_credit_wallet: boolean };
type SpendingCredential = { id: string; name: string; source: 'registry' | 'environment'; spent?: number | null; daily_budget_usd: number | string | null };

export function AiSpendingLimits<T extends SpendingCredential>({ budgets, recordedToday, features, credentials, canEdit, busy, onEditBudget, onEditCredential }: {
    budgets: Record<string, SpendingBudget>; recordedToday: number; features: SpendingFeature[]; credentials: T[];
    canEdit: boolean; busy: boolean; onEditBudget: (scope: string, budget: SpendingBudget) => void; onEditCredential: (credential: T) => void;
}) {
    const daily = budgets.global_daily_budget_usd;
    const monthly = budgets.global_monthly_budget_usd;
    const editorial = budgets.editorial_budget_usd;
    const remaining = (row?: SpendingBudget) => row?.limit == null ? null : Math.max(0, row.limit - (row.spent ?? 0) - (row.reserved ?? 0));
    const cap = (value: number | string | null | undefined) => value == null ? 'No additional cap' : money(value);
    const featureRows = features.filter(feature => (!feature.shared_credit_wallet || feature.code === 'resume_extract') && budgets[`feature:${feature.code}`]);
    return <>
        <div className="pm-admin-stats">
            <Metric label="Daily spending limit" value={cap(daily?.limit)} description="All budgeted AI requests" icon={Wallet}/>
            <Metric label="Monthly spending limit" value={cap(monthly?.limit)} description="Current UTC calendar month" icon={Layers}/>
            <Metric label="Recorded spend today" value={money(recordedToday)} description="Recorded provider usage" icon={BarChart3}/>
            <Metric label="Daily budget remaining" value={remaining(daily) == null ? 'Not configured' : money(remaining(daily))} description="After pending reservations" icon={ShieldCheck}/>
        </div>
        <Panel title="Spending limits" description="Protect your API spending independently of member AI credits." action={daily && <Button primary disabled={!canEdit || busy} onClick={() => onEditBudget('global_daily_budget_usd', daily)}>Edit limits</Button>}>
            <div className="pm-ai-shared-allowance-grid pm-ai-spending-progress">
                {[{ label: 'Today', row: daily }, { label: 'This month', row: monthly }].map(({label, row}) => {
                    return <div className="pm-ai-admin-member-feature" key={label}>
                        <h3>{label}</h3>
                        <strong className="pm-admin-stat-number">{money(row?.spent)} <small className="pm-ai-admin-muted">/ {cap(row?.limit)}</small></strong>
                        {row?.limit != null && row.limit > 0 && <Meter label={`${label} budget utilization`} value={(row.spent ?? 0) + (row.reserved ?? 0)} limit={row.limit}/>}
                        <small className="pm-ai-admin-muted">Reserved: {money(row?.reserved)} · Remaining: {remaining(row) == null ? 'No cap' : money(remaining(row))}</small>
                        {row?.limit === 0 && <p className="pm-admin-error">New budgeted requests are paused.</p>}
                    </div>;
                })}
            </div>
            <p className="pm-admin-hint">These are application spending safeguards in USD, not the provider's billing balance. Daily and monthly windows use UTC.</p>
        </Panel>
        <details className="pm-admin-panel pm-ai-admin-section pm-ai-management-details">
            <summary>Advanced spending safeguards</summary>
            <div className="pm-ai-management-detail-body">
                {editorial && <div className="pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h3>Editorial generation</h3><p>Additional daily cap for background content generation.</p></div><Table columns={['Spent today','Reserved','Daily cap','Action']} rows={[[money(editorial.spent),money(editorial.reserved),cap(editorial.limit),<Button disabled={!canEdit || busy} onClick={() => onEditBudget('editorial_budget_usd', editorial)}>Edit</Button>]]}/></div>}
                {featureRows.length > 0 && <div className="pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h3>Additional feature budgets</h3><p>Shared-wallet features use the global limits instead of separate feature caps.</p></div><RegistryTable columns={['Feature','Daily cap','Action']} rows={featureRows.map(feature => [feature.name,cap(budgets[`feature:${feature.code}`]?.limit),canEdit ? <ActionLink href={`/admin/ai/usage-management?tab=pricing&feature=${encodeURIComponent(feature.code)}#feature-limits`}>Edit</ActionLink> : 'Read only'])}/></div>}
                <div className="pm-ai-admin-section"><div className="pm-ai-admin-section-heading"><h3>API credential budgets</h3><p>Optional caps for individual saved credentials.</p></div><RegistryTable columns={['Credential','Recorded spend','Daily cap','Action']} rows={credentials.map(key => [key.name,money(key.spent),cap(key.daily_budget_usd),key.source === 'registry' ? <Button disabled={!canEdit || busy} onClick={() => onEditCredential(key)}>Edit</Button> : 'Server configured'])}/></div>
            </div>
        </details>
    </>;
}
