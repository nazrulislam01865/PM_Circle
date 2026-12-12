import { AdminTabLabel } from '@/components/admin/AdminTabLabel';

type Option<T extends string> = { value: T; label: string; icon?: string };

/** Same flat underline navigation as the shared workspace tabs; local selection only. */
export function MembershipTabs<T extends string>({ options, value, onChange, label, disabled = false }: {
    options: readonly Option<T>[]; value: T; onChange: (value: T) => void; label: string; disabled?: boolean;
}) {
    return <nav className="pm-workspace-tabs" aria-label={label}>
        {options.map(option => <button key={option.value} type="button" className="pm-workspace-tab" aria-pressed={option.value === value} disabled={disabled} onClick={() => onChange(option.value)}>{option.icon ? <AdminTabLabel icon={option.icon}>{option.label}</AdminTabLabel> : option.label}</button>)}
    </nav>;
}
