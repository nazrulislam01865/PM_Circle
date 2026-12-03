/** A keyboard-accessible switch using the shared admin design tokens. */
export function AdminToggleSwitch({ checked, onChange, label, disabled = false }: {
    checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean;
}) {
    return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
        className="pm-admin-toggle-switch" onClick={() => onChange(!checked)}>
        <span className="pm-admin-toggle-track" aria-hidden="true"><span className="pm-admin-toggle-thumb"/></span>
    </button>;
}
