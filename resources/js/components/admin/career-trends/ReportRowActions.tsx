import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function ReportRowActions({ children }: { children: ReactNode }) {
    return <div className="pm-admin-icon-actions pm-insight-row-actions">{children}</div>;
}

type Props = { icon: LucideIcon; label: string; danger?: boolean } & (
    { href: string; onClick?: never; disabled?: never } |
    { href?: never; onClick: () => void; disabled?: boolean }
);

export function ReportRowAction({ icon: Icon, label, danger, ...action }: Props) {
    const className = `pm-insight-icon-action${danger ? ' pm-insight-delete' : ''}`;
    const icon = <Icon size={16} aria-hidden="true"/>;
    if (action.href !== undefined) {
        return <Link href={action.href} className={className} aria-label={label} title={label}>{icon}</Link>;
    }
    return <button type="button" className={className} aria-label={label} title={label} onClick={action.onClick} disabled={action.disabled}>{icon}</button>;
}
